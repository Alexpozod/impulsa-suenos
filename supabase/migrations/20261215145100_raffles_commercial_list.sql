create or replace function raffles.commercial_list_metrics_v1(ids uuid[])
returns jsonb language sql stable security invoker set search_path='' as $$
select coalesce(jsonb_object_agg(r.id,jsonb_build_object(
 'revenue',(select coalesce(sum(p.amount_clp),0) from raffles.payments p join raffles.orders o on o.id=p.order_id
 where p.raffle_id=r.id and p.status='approved' and o.created_at > timestamptz '2026-12-15 14:49:11+00'),
 'sold_ticket_count',(select count(*) from raffles.ticket_inventory t join raffles.orders o on o.id=t.order_id
 where t.raffle_id=r.id and t.status in ('paid','winner') and o.created_at > timestamptz '2026-12-15 14:49:11+00'),
 'total_orders',(select count(*) from raffles.orders o where o.raffle_id=r.id and o.created_at > timestamptz '2026-12-15 14:49:11+00')
)),'{}'::jsonb) from raffles.raffles r where r.id=any(ids)
$$;
revoke all on function raffles.commercial_list_metrics_v1(uuid[]) from public,anon,authenticated;
grant execute on function raffles.commercial_list_metrics_v1(uuid[]) to service_role;
notify pgrst,'reload schema';
