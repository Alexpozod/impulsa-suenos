-- Read-only first approved commercial payment. Match the cutoff in admin_metrics_v1.
create function raffles.first_sale_review_v1() returns jsonb
language sql stable security invoker set search_path='' as $$
with first_sale as (
 select p.id pid,p.provider,p.provider_fee,p.amount_clp amount,p.processed_at,p.order_id,
        p.raffle_id rid,o.raffle_id,o.status,o.quantity,o.total_clp,o.metadata m,
        o.confirmation_email_sent sent,r.title
 from raffles.payments p join raffles.orders o on o.id=p.order_id
 join raffles.raffles r on r.id=o.raffle_id
 where p.status='approved' and o.created_at>timestamptz '2026-12-15 14:49:11+00'
 order by coalesce(p.processed_at,p.created_at),p.id limit 1
), detail as (
 select f.*,l.*,t.*,
  (select count(*) from raffles.payments p where p.order_id=f.order_id and p.status='approved') approvals,
  f.m#>>'{quote,affiliate,code}' affiliate,
  f.m#>>'{tracking,commercialCode}' code,
  f.m#>>'{quote,finalQuantity}' expected,
  case when f.m#>>'{quote,subtotal}' ~ '^[0-9]+([.][0-9]+)?$' then (f.m#>>'{quote,subtotal}')::numeric end subtotal,
  case when f.m#>>'{quote,discount}' ~ '^[0-9]+([.][0-9]+)?$' then (f.m#>>'{quote,discount}')::numeric end discount
 from first_sale f
 cross join lateral (
   select count(*) filter(where type='affiliate_commission') commissions,
     max(metadata->>'affiliateCode') filter(where type='affiliate_commission') attributed,
     sum(amount_clp) balance,sum(amount_clp) filter(where type='payment') gross,
     -sum(amount_clp) filter(where type='fee_provider') fee,
     -sum(amount_clp) filter(where type='creator_net') net,
     -coalesce(sum(amount_clp) filter(where type='affiliate_commission'),0) commission,
     count(distinct type) filter(where type in ('payment','fee_provider','platform_fee','platform_fee_iva','creator_net')) parts,
     count(*) filter(where type in ('payment','fee_provider','platform_fee','platform_fee_iva','creator_net')) entries
   from raffles.ledger where payment_id=f.pid and order_id=f.order_id and raffle_id=f.rid and status='confirmed'
 ) l
 cross join lateral (
   select count(*) issued,count(distinct ticket_code) unique_codes
   from raffles.ticket_inventory where order_id=f.order_id and payment_id=f.pid and raffle_id=f.rid and status in ('paid','winner')
 ) t
)
select coalesce((select jsonb_build_object(
 'order',order_id,'title',title,'provider',provider,'amount',amount,'issued',issued,'expected',expected,
 'fee',fee,'discount',discount,'commission',commission,'net',net,
 'checks',jsonb_build_object(
 'order',approvals=1 and rid=raffle_id and status='paid' and processed_at is not null and amount=total_clp,
 'price',subtotal-discount=amount and discount>=0 and discount<subtotal,
 'tickets',issued>0 and issued=unique_codes and issued::text=expected and issued>=quantity,
 'ledger',entries=5 and parts=5 and balance=0 and gross=amount,
 'fee',fee=provider_fee,
 'affiliate',case when nullif(trim(affiliate),'') is null then commissions=0
 else commissions=1 and commission>0 and upper(trim(code))=upper(trim(affiliate)) and upper(trim(attributed))=upper(trim(affiliate)) end,
 'mail',sent is true
 )) from detail),'{}'::jsonb);
$$;
revoke all on function raffles.first_sale_review_v1() from public,anon,authenticated;
grant execute on function raffles.first_sale_review_v1() to service_role;
notify pgrst,'reload schema';
