set local lock_timeout='3s';
create table raffles.sales_closings_v1(
 raffle_id uuid primary key references raffles.raffles(id),
 closed_by uuid not null, closed_at timestamptz not null default now(), totals jsonb not null
);
alter table raffles.sales_closings_v1 enable row level security;
revoke all on raffles.sales_closings_v1 from public,anon,authenticated,service_role;
grant select,insert on raffles.sales_closings_v1 to service_role;

-- Serialize new orders against the closing transaction without serializing buyers.
create function raffles.check_order_before_close_v1() returns trigger
language plpgsql security invoker set search_path='' as $$
declare state text;
begin
 select status into state from raffles.raffles where id=new.raffle_id for share;
 if state in ('ended','completed') then raise exception 'raffle_ended'; end if;
 return new;
end $$;
create trigger check_order_before_close_v1 before insert on raffles.orders
for each row execute function raffles.check_order_before_close_v1();

create function raffles.close_sales_v1(rid uuid,actor uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare m jsonb; cutoff constant timestamptz:='2026-12-15 14:49:11+00';
begin
 if not exists(select from raffles.admin_users where user_id=actor and active and role='raffle_admin')
 then raise exception 'forbidden'; end if;
 perform 1 from raffles.raffles where id=rid and status in ('active','paused') for update;
 if not found then raise exception 'invalid_raffle_state'; end if;
 if exists(select from raffles.orders where raffle_id=rid and created_at>cutoff and status='pending')
 or exists(select from raffles.ticket_inventory where raffle_id=rid and status='reserved')
 or exists(select from raffles.payments p join raffles.orders o on o.id=p.order_id
   where p.raffle_id=rid and o.created_at>cutoff and
   (p.status='processing' or (p.status='approved' and p.processed_at is null)))
 then raise exception 'sales_pending'; end if;
 m:=raffles.admin_metrics_v1(rid,'sales');
 if m is null or not (m @> '{"ledgerErrors":0,"orderErrors":0,"ticketErrors":0,"feeErrors":0,"balance":0}')
 then raise exception 'sales_unbalanced'; end if;
 update raffles.raffles set status='ended',updated_at=now() where id=rid;
 -- Validate complimentary tickets and the order-ticket links before committing.
 perform raffles.draw_hash_v1(rid);
 insert into raffles.sales_closings_v1(raffle_id,closed_by,totals) values(rid,actor,
  m-array['walletGap','sources','campaigns','topRaffles','dailyRevenue','unattributed']);
 return jsonb_build_object('ok',true,'raffle_id',rid,'status','ended');
end $$;

alter table raffles.raffle_results add column delivered_at timestamptz, add column delivered_by uuid;
create function raffles.protect_delivery_v1() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='DELETE' then
  if old.delivery_status='delivered' then raise exception 'already_delivered'; end if;
  return old;
 end if;
 if old.delivery_status='delivered' then
  if (new.delivery_status,new.delivered_at,new.delivered_by) is distinct from
     (old.delivery_status,old.delivered_at,old.delivered_by) then raise exception 'already_delivered'; end if;
 elsif new.delivery_status='delivered' then
  if not exists(select from raffles.admin_users where user_id=new.delivered_by and active and role='raffle_admin')
  then raise exception 'forbidden'; end if;
  new.delivered_at:=now();
 end if;
 return new;
end $$;
create trigger protect_delivery_v1 before update or delete on raffles.raffle_results
for each row execute function raffles.protect_delivery_v1();
revoke all on function raffles.close_sales_v1(uuid,uuid),raffles.protect_delivery_v1(),raffles.check_order_before_close_v1() from public,anon,authenticated;
grant execute on function raffles.close_sales_v1(uuid,uuid),raffles.protect_delivery_v1(),raffles.check_order_before_close_v1() to service_role;
notify pgrst,'reload schema';
