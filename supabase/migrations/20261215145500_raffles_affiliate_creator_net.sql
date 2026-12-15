-- Raffles only. Payment processing writes the five base rows before the affiliate row.
set local lock_timeout = '3s';
create function raffles.apply_affiliate_creator_net_v1() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  net raffles.ledger%rowtype;
  balance numeric;
  base_count integer;
begin
  if tg_op='UPDATE' and old.status is not distinct from new.status then return new; end if;
  if new.payment_id is null or new.order_id is null or new.raffle_id is null
     or new.amount_clp is null or new.amount_clp >= 0 or new.flow_type is distinct from 'out'
  then raise exception 'invalid_affiliate_commission'; end if;

  select * into strict net from raffles.ledger
    where payment_id=new.payment_id and order_id=new.order_id and raffle_id=new.raffle_id
      and type='creator_net' and status='confirmed' and flow_type='out' for update;
  if net.metadata ? 'affiliateAllocationV1' then
    if net.metadata #>> '{affiliateAllocationV1,entryId}' = new.id::text
       and (net.metadata #>> '{affiliateAllocationV1,commissionClp}')::numeric = -new.amount_clp
    then return new; end if;
    raise exception 'affiliate_allocation_conflict';
  end if;
  select sum(amount_clp), count(distinct type) filter(where type in
    ('payment','fee_provider','platform_fee','platform_fee_iva','creator_net'))
    into balance,base_count from raffles.ledger
    where payment_id=new.payment_id and order_id=new.order_id and raffle_id=new.raffle_id
      and status='confirmed';
  if base_count<>5 or balance is distinct from new.amount_clp or net.amount_clp is null
     or net.amount_clp > new.amount_clp
  then raise exception 'affiliate_allocation_unbalanced'; end if;

  update raffles.ledger set amount_clp=net.amount_clp-new.amount_clp,
    metadata=coalesce(net.metadata,'{}'::jsonb) || jsonb_build_object('affiliateAllocationV1',
      jsonb_build_object('entryId',new.id,'beforeClp',-net.amount_clp,
        'commissionClp',-new.amount_clp,'appliedAt',now()))
    where id=net.id;
  if not found then raise exception 'affiliate_allocation_missing_net'; end if;
  return new;
end $$;
revoke all on function raffles.apply_affiliate_creator_net_v1() from public,anon,authenticated;
grant execute on function raffles.apply_affiliate_creator_net_v1() to service_role;
create trigger raffles_affiliate_creator_net_v1 after insert or update of status on raffles.ledger
for each row when (new.type='affiliate_commission' and new.status='confirmed')
execute function raffles.apply_affiliate_creator_net_v1();

-- Backfill only the verified TEST FLOW sale with the exact outstanding imbalance.
do $$
declare
  pid constant uuid := '5a4e7ae4-80e0-42fc-9ac7-735231098111';
begin
  update raffles.ledger n set amount_clp=-381.52,
    metadata=coalesce(n.metadata,'{}'::jsonb) || jsonb_build_object('affiliateAllocationV1',
      jsonb_build_object('entryId',c.id,'beforeClp',421.52,'commissionClp',40,
        'appliedAt',now(),'historical',true))
  from raffles.ledger c where n.payment_id=pid and n.raffle_id='95555957-6622-42aa-8a72-3a5e26c988b0'
    and n.type='creator_net' and n.amount_clp=-421.52 and n.status='confirmed'
    and not (coalesce(n.metadata,'{}'::jsonb) ? 'affiliateAllocationV1')
    and c.payment_id=pid and c.order_id=n.order_id and c.raffle_id=n.raffle_id
    and c.type='affiliate_commission' and c.status='confirmed' and c.amount_clp=-40
    and (select sum(amount_clp) from raffles.ledger where payment_id=pid and status='confirmed')=-40;
  if exists(select from raffles.ledger where payment_id=pid) and
    (select sum(amount_clp) from raffles.ledger where payment_id=pid and status='confirmed') is distinct from 0
  then raise exception 'historical_allocation_mismatch'; end if;
end $$;
