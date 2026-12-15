set local lock_timeout='3s';
-- One entry per physical ticket, including bonuses and documented zero-cost grants.
create view raffles.draw_entries_v1 with (security_invoker=true) as
select t.id,t.raffle_id,t.ticket_code,t.ticket_number,t.order_id,t.payment_id,
 o.buyer_name,o.buyer_email,o.buyer_phone,o.student_debt_amount_clp,
 o.created_at as created_at,o.quantity,o.total_clp,o.source,
 coalesce((o.metadata#>>'{quote,finalQuantity}')::int,o.quantity) as expected,
 coalesce((o.metadata#>>'{quote,bonusQuantity}')::int,0) as bonus,
 o.metadata#>>'{quote,coupon,code}' as coupon,
 case when t.payment_id is null then 'complimentary' else 'paid' end as entry_type
from raffles.ticket_inventory t
join raffles.raffles r on r.id=t.raffle_id and r.status='ended'
join raffles.orders o on o.id=t.order_id and o.raffle_id=t.raffle_id and o.status='paid'
join raffles.order_tickets ot on ot.ticket_id=t.id and ot.order_id=o.id
left join raffles.payments p on p.id=t.payment_id and p.order_id=o.id and p.raffle_id=r.id
where o.created_at > timestamptz '2026-12-15 14:49:11+00'
and ((t.status in ('paid','winner') and p.status='approved' and p.amount_clp=o.total_clp and o.total_clp>0)
 or (t.status in ('complimentary','winner') and t.payment_id is null and o.total_clp=0 and o.source='admin_complimentary'));
revoke all on raffles.draw_entries_v1 from public,anon,authenticated,service_role;
grant select on raffles.draw_entries_v1 to service_role;

create table raffles.draw_exports_v1(
 raffle_id uuid primary key references raffles.raffles(id),
 list_hash text not null, entry_count bigint not null, exported_by uuid not null,
 exported_at timestamptz not null default now());
alter table raffles.draw_exports_v1 enable row level security;
revoke all on raffles.draw_exports_v1 from public,anon,authenticated,service_role;
grant select,insert,update on raffles.draw_exports_v1 to service_role;

create function raffles.draw_hash_v1(rid uuid) returns text
language plpgsql stable security invoker set search_path='' as $$
declare h text;
begin
 if not exists(select from raffles.raffles where id=rid and status='ended') then raise exception 'raffle_not_ended'; end if;
 if exists(select from raffles.orders o where o.raffle_id=rid and o.created_at>timestamptz '2026-12-15 14:49:11+00' and o.status='pending')
 then raise exception 'draw_pending_orders'; end if;
 if exists(
   select from raffles.orders o left join (
     select order_id,count(*) n from raffles.draw_entries_v1 where raffle_id=rid group by order_id
   ) d on d.order_id=o.id
   where o.raffle_id=rid and o.created_at>timestamptz '2026-12-15 14:49:11+00' and o.status='paid'
   and (d.n is null or d.n is distinct from coalesce((o.metadata#>>'{quote,finalQuantity}')::int,o.quantity))
 ) or exists (
   select from raffles.payments p join raffles.orders o on o.id=p.order_id
   where p.raffle_id=rid and p.status='approved' and o.created_at>timestamptz '2026-12-15 14:49:11+00'
   and not exists(select from raffles.draw_entries_v1 d where d.payment_id=p.id and d.raffle_id=rid)
 ) then raise exception 'draw_inconsistent'; end if;
 select encode(sha256(convert_to(string_agg(ticket_code,E'\n' order by ticket_number,id),'UTF8')),'hex')
 into h from raffles.draw_entries_v1 where raffle_id=rid;
 return h;
end $$;

create function raffles.record_draw_export_v1(rid uuid,digest_hex text,actor uuid) returns bigint
language plpgsql security invoker set search_path='' as $$
declare n bigint;
begin
 perform 1 from raffles.raffles where id=rid for update;
 if not exists(select from raffles.admin_users where user_id=actor and active and role='raffle_admin')
 then raise exception 'forbidden'; end if;
 if digest_hex is null or raffles.draw_hash_v1(rid) is distinct from digest_hex then raise exception 'draw_changed'; end if;
 select count(*) into n from raffles.draw_entries_v1 where raffle_id=rid;
 if n=0 then raise exception 'draw_empty'; end if;
 if exists(select from raffles.raffle_results where raffle_id=rid) and
 not exists(select from raffles.draw_exports_v1 where raffle_id=rid and list_hash=digest_hex)
 then raise exception 'draw_changed'; end if;
 insert into raffles.draw_exports_v1(raffle_id,list_hash,entry_count,exported_by)
 values(rid,digest_hex,n,actor) on conflict(raffle_id) do update
 set list_hash=excluded.list_hash,entry_count=excluded.entry_count,exported_by=actor,exported_at=now();
 return n;
end $$;

create unique index raffle_result_one_ticket_v1 on raffles.raffle_results(ticket_inventory_id);
create unique index raffle_result_one_position_v1 on raffles.raffle_results(raffle_id,prize_position);
create function raffles.check_external_result_v1() returns trigger
language plpgsql security invoker set search_path='' as $$
declare entry raffles.draw_entries_v1%rowtype; h text;
begin
 if tg_op='DELETE' then
  update raffles.ticket_inventory set status=case when payment_id is null then 'complimentary'::raffles.ticket_status else 'paid'::raffles.ticket_status end
   where id=old.ticket_inventory_id and raffle_id=old.raffle_id and status='winner';
  return old;
 end if;
 perform 1 from raffles.raffles where id=new.raffle_id for update;
 select list_hash into h from raffles.draw_exports_v1 where raffle_id=new.raffle_id;
 if h is null then raise exception 'draw_export_required'; end if;
 if h is distinct from raffles.draw_hash_v1(new.raffle_id) then raise exception 'draw_changed'; end if;
 select * into entry from raffles.draw_entries_v1 where raffle_id=new.raffle_id and id=new.ticket_inventory_id and ticket_code=new.ticket_code;
 if not found then raise exception 'draw_ineligible'; end if;
 update raffles.ticket_inventory set status='winner' where id=entry.id and order_id=entry.order_id
  and status in ('paid','complimentary');
 if not found then raise exception 'draw_ineligible'; end if;
 new.winner_name:=entry.buyer_name; new.winner_email:=entry.buyer_email; new.winner_phone:=entry.buyer_phone;
 new.ticket_number:=entry.ticket_number::text;
 return new;
end $$;
create trigger check_external_result_v1 before insert or delete on raffles.raffle_results
for each row execute function raffles.check_external_result_v1();
revoke all on function raffles.draw_hash_v1(uuid),raffles.record_draw_export_v1(uuid,text,uuid),raffles.check_external_result_v1() from public,anon,authenticated;
grant execute on function raffles.draw_hash_v1(uuid),raffles.record_draw_export_v1(uuid,text,uuid),raffles.check_external_result_v1() to service_role;
notify pgrst,'reload schema';
