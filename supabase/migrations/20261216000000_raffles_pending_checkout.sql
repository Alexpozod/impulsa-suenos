set local lock_timeout='3s';
CREATE FUNCTION raffles.guard_pending_checkout_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  normalized text:=lower(btrim(new.buyer_email));
begin
  if nullif(normalized,'') is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.raffle_id::text||'/'||normalized, 91215));
  if exists (
    select from raffles.orders o where o.raffle_id=new.raffle_id
    and lower(btrim(o.buyer_email))=normalized
    and o.status='pending' and o.created_at>=statement_timestamp()-interval '15 minutes'
  ) then raise exception 'pending_order_exists'; end if;
  return new;
end $function$
;
revoke execute on function raffles.guard_pending_checkout_v1() from public,anon,authenticated;
grant execute on function raffles.guard_pending_checkout_v1() to service_role;
create trigger guard_pending_checkout_v1 before insert on raffles.orders
for each row when (new.status='pending') execute function raffles.guard_pending_checkout_v1();
