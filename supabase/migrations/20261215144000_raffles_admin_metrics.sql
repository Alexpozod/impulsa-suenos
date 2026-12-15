-- Reporting only. Never change tickets, wallet balances or historical entries.
create or replace function raffles.admin_metrics_v1(p_raffle uuid default null,p_scope text default 'all')
returns jsonb language sql stable security invoker set search_path='' as $$
with scope as (
 select r.id,r.title,r.status,r.id='95555957-6622-42aa-8a72-3a5e26c988b0'::uuid as test
 from raffles.raffles r where p_raffle is null or r.id=p_raffle
), ord as (
 select o.id,o.raffle_id,o.status,o.quantity,o.total_clp,o.source,o.utm_campaign,
 coalesce((o.metadata#>>'{quote,finalQuantity}')::int,o.quantity) expected,
 coalesce((o.metadata#>>'{quote,discount}')::numeric,0) discount,
 s.title,s.test or o.id in ('6ad1e090-74df-463b-951d-617ab07c530b','b68f7981-de99-4995-92b6-b924b6f6eb39') as test
 from raffles.orders o join scope s on s.id=o.raffle_id
), chosen as (
 select * from ord where p_scope='all' or (p_scope='tests' and test) or (p_scope='sales' and not test)
), attempts as (
 select p.*,o.title,o.source,o.utm_campaign,o.status order_state,o.total_clp,o.quantity,o.expected,o.discount,o.test,
 (coalesce(p.processed_at,p.created_at) at time zone 'America/Santiago')::date as day
 from raffles.payments p join chosen o on o.id=p.order_id and p.raffle_id=o.raffle_id
), paid as (
 select *,count(*) over(partition by order_id) multiplicity from attempts where status='approved'
), entries as (
 select l.payment_id,sum(l.amount_clp) balance,count(distinct l.type) filter(where l.type in
 ('payment','fee_provider','platform_fee','platform_fee_iva','creator_net')) parts,
 sum(l.amount_clp) filter(where l.type='payment') gross,
 -sum(l.amount_clp) filter(where l.type='fee_provider') fees,
 -sum(l.amount_clp) filter(where l.type='platform_fee') platform,
 -sum(l.amount_clp) filter(where l.type='platform_fee_iva') iva,
 -sum(l.amount_clp) filter(where l.type='creator_net') creator,
 -sum(l.amount_clp) filter(where l.type='affiliate_commission') commission
 from raffles.ledger l join paid p on p.id=l.payment_id where l.status='confirmed' group by 1
), issued as (
 select t.payment_id,count(*) n from raffles.ticket_inventory t join paid p on t.payment_id=p.id and t.order_id=p.order_id and t.raffle_id=p.raffle_id
 where t.status in ('paid','winner') group by 1
), totals as (
 select count(*) payments,coalesce(sum(amount_clp),0) revenue,coalesce(sum(quantity),0) tickets,
 coalesce(sum(discount),0) discounts,coalesce(sum(n),0) issued,coalesce(sum(expected-quantity),0) bonus,
 coalesce(sum(amount_clp) filter(where day=(now() at time zone 'America/Santiago')::date),0) today,
 coalesce(sum(gross),0) gross,coalesce(sum(fees),0) fees,coalesce(sum(platform),0) platform,
 coalesce(sum(iva),0) iva,coalesce(sum(creator),0) creator,coalesce(sum(commission),0) commission,
 coalesce(sum(balance),0) balance,count(*) filter(where balance is distinct from 0 or parts is distinct from 5 or gross is distinct from amount_clp) ledger_errors,
 count(*) filter(where n is distinct from expected) ticket_errors,
 count(*) filter(where multiplicity>1 or order_state<>'paid' or total_clp is distinct from amount_clp) order_errors,
 count(*) filter(where fees is distinct from provider_fee) fee_errors
 from paid p left join entries e on e.payment_id=p.id left join issued i on i.payment_id=p.id
), funnel as (
 select count(*) starts,count(*) filter(where status='failed') failed,count(*) filter(where status='pending' and order_state='expired') stale from attempts
), views as (
 select count(*) filter(where e.raffle_id is not null and (p_scope='all' or s.test=(p_scope='tests'))) visits,
 count(*) filter(where e.raffle_id is null) unattributed
 from raffles.analytics_events e left join scope s on e.raffle_id=s.id
 where e.event_type='page_view' and (s.id is not null or e.raffle_id is null)
), wallet as (
 select metadata->>'affiliateId' partner,
 coalesce(sum(-amount_clp) filter(where type='affiliate_payout'),0) withdrawals,
 coalesce(sum(-amount_clp) filter(where type='affiliate_commission'),0) earned
 from raffles.ledger where status='confirmed' and type in ('affiliate_payout','affiliate_commission') group by 1
)
select jsonb_build_object(
 'revenue',revenue,'revenueToday',today,'payments',payments,'tickets',tickets,'issued',issued,'bonus',bonus,'discounts',discounts,
 'gifts',(select count(*) from raffles.ticket_inventory t join chosen o on o.id=t.order_id where t.status='complimentary'),
 'orders',(select count(*) from chosen),'beginCheckout',starts,'paymentSuccess',payments,'paymentFailed',failed,'stale',stale,
 'conversionRate',coalesce(100.0*payments/nullif(starts,0),0),'visits',visits,'unattributed',unattributed,
 'avgOrderValue',coalesce(revenue/nullif(payments,0),0),'revenuePerVisit',revenue/nullif(visits,0),
 'grossRevenue',gross,'providerFees',fees,'platformFees',platform,'ivaFees',iva,'creatorNet',creator,
 'platformNet',platform,'affiliateFees',commission,'balance',balance,'ledgerErrors',ledger_errors,'ticketErrors',ticket_errors,
 'orderErrors',order_errors+(select count(*) from chosen c where c.status='paid' and c.total_clp>0 and not exists(select from paid where order_id=c.id)),
 'feeErrors',fee_errors,'walletGap',(select coalesce(sum(greatest(withdrawals-earned,0)),0) from wallet),
 'topRaffles',(select jsonb_object_agg(raffle_id,v) from (select raffle_id,jsonb_build_object('title',max(title),'revenue',sum(amount_clp),'conversions',count(*)) v from paid group by 1) a),
 'dailyRevenue',(select jsonb_object_agg(day,v) from (select day,sum(amount_clp) v from paid group by 1) a),
 'sources',(select jsonb_object_agg(k,v) from (select coalesce(nullif(source,''),'Sin atribución') k,jsonb_build_object('revenue',sum(amount_clp),'conversions',count(*)) v from paid group by 1) a),
 'campaigns',(select jsonb_object_agg(k,v) from (select coalesce(nullif(utm_campaign,''),'Sin campaña registrada') k,jsonb_build_object('revenue',sum(amount_clp),'conversions',count(*)) v from paid group by 1) a)
) from totals cross join funnel cross join views
$$;
revoke all on function raffles.admin_metrics_v1(uuid,text) from public,anon,authenticated;
grant execute on function raffles.admin_metrics_v1(uuid,text) to service_role;

create or replace function raffles.admin_list_metrics_v1(ids uuid[])
returns jsonb language sql stable security invoker set search_path='' as $$
select coalesce(jsonb_object_agg(r.id,jsonb_build_object(
 'revenue',(select coalesce(sum(amount_clp),0) from raffles.payments p where p.raffle_id=r.id and p.status='approved'),
 'sold_ticket_count',(select count(*) from raffles.ticket_inventory t where t.raffle_id=r.id and t.status in ('paid','winner')),
 'total_orders',(select count(*) from raffles.orders o where o.raffle_id=r.id)
)),'{}'::jsonb) from raffles.raffles r where r.id=any(ids)
$$;
revoke all on function raffles.admin_list_metrics_v1(uuid[]) from public,anon,authenticated;
grant execute on function raffles.admin_list_metrics_v1(uuid[]) to service_role;
