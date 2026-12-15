-- Run after migration in a transaction. Only temporary rows, no actual payments.
create temporary table fixture_ledger (like raffles.ledger including defaults) on commit drop;
create unique index on fixture_ledger(payment_id,type);
do $test$
declare
  fn text;
begin
  fn:=pg_get_functiondef('raffles.apply_affiliate_creator_net_v1()'::regprocedure);
  execute replace(replace(fn,'raffles.apply_affiliate_creator_net_v1','pg_temp.apply_affiliate_creator_net_v1'),'raffles.ledger','pg_temp.fixture_ledger');
end $test$;
create trigger check_creator after insert or update of status on fixture_ledger
for each row when (new.type='affiliate_commission' and new.status='confirmed')
execute function pg_temp.apply_affiliate_creator_net_v1();
do $tests$
declare
 p uuid:=gen_random_uuid(); o uuid:=gen_random_uuid(); r uuid:=gen_random_uuid();
begin
 insert into fixture_ledger(payment_id,order_id,raffle_id,type,flow_type,amount_clp,status)
 select p,o,r,t,case when t='payment' then 'in' else 'out' end,a,'confirmed'
 from (values ('payment',1500),('platform_fee',-150),('platform_fee_iva',-28.50),
 ('creator_net',-1271.50),('fee_provider',-50)) v(t,a);
 if (select sum(amount_clp) from fixture_ledger)<>0 then raise exception 'base'; end if;
 begin
  insert into fixture_ledger(payment_id,order_id,raffle_id,type,flow_type,amount_clp,status)
  values(p,o,r,'affiliate_commission','out',-2000,'confirmed');
  raise exception 'excess accepted';
 exception when raise_exception then
  if sqlerrm<>'affiliate_allocation_unbalanced' then raise; end if;
 end;
 insert into fixture_ledger(payment_id,order_id,raffle_id,type,flow_type,amount_clp,status)
 values(p,o,r,'affiliate_commission','out',-120,'confirmed');
 insert into fixture_ledger(payment_id,order_id,raffle_id,type,flow_type,amount_clp,status)
 values(p,o,r,'affiliate_commission','out',-120,'confirmed') on conflict do nothing;
 update fixture_ledger set status='confirmed' where type='affiliate_commission';
 if (select sum(amount_clp) from fixture_ledger)<>0
    or (select count(*) from fixture_ledger)<>6
    or (select amount_clp from fixture_ledger where type='creator_net')<>-1151.50
    or (select amount_clp from fixture_ledger where type='platform_fee')<>-150
    or (select amount_clp from fixture_ledger where type='platform_fee_iva')<>-28.50
 then raise exception 'allocation regression'; end if;
end $tests$;
select 'passed' as allocation_test;
