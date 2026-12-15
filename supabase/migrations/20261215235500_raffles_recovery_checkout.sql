set local lock_timeout='3s';
create function raffles.check_recovery_order() returns trigger language plpgsql security invoker set search_path='' as $$
declare
 target uuid := (new.metadata->>'recoveryCart')::uuid;
 pack numeric := (new.metadata#>>'{quote,metadata,packTotal}')::numeric;
begin
 perform 1 from raffles.reminder_carts where id=target for update;
 if not found or new.raffle_id<>'19fa3c1f-0ca9-490a-9fcd-506009c88fec' or
 pack is null or pack<=0 or new.total_clp is distinct from pack-round(pack/10) or
 not exists(select from raffles.reminder_state c where c.id=target and c.sent>0 and c.reopened is not null
  and c.raffle_id=new.raffle_id and c.qty=new.quantity and lower(trim(new.buyer_email))=c.email
  and c.state in ('Abandonado','Activo','Secuencia completa','Error'))
 then raise exception 'recovery_unavailable'; end if;
 return new;
end $$;
revoke execute on function raffles.check_recovery_order() from public,anon,authenticated;
grant execute on function raffles.check_recovery_order() to service_role;
create trigger check_recovery_order before insert on raffles.orders
for each row when(new.metadata->>'recoveryCart' is not null) execute function raffles.check_recovery_order();

alter table raffles.reminder_carts add column pack_revision integer not null default 0;
create function raffles.save_reminder_pack(k text,r uuid,e text,q int,a int,rev int) returns boolean language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(e,0));
 if exists(select from raffles.reminder_carts where owner_hash=k and pack_revision>0 and pack_revision>=rev) then return false; end if;
 if not raffles.save_reminder(k,r,e,q,'',a) then return false; end if;
 update raffles.reminder_carts set pack_revision=rev where owner_hash=k;
 return found;
end $$;
revoke execute on function raffles.save_reminder_pack(text,uuid,text,int,int,int) from public,anon,authenticated;
grant execute on function raffles.save_reminder_pack(text,uuid,text,int,int,int) to service_role;
notify pgrst,'reload schema';
