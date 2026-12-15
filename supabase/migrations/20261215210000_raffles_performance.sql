set local lock_timeout='3s';
create unique index raffle_visit_stage_once on raffles.analytics_events
 (raffle_id,event_type,(metadata->>'visitId'))
 where event_type in ('page_view','checkout_view') and metadata->>'visitId' is not null;

-- One measured visit per raffle and browser session. A payment comes only from the ledger of approved payments.
create function raffles.performance_v1(p_scope text,p_days integer) returns jsonb
language sql stable security invoker set search_path='' as $$
with bounds as (
 select case when p_days=0 then '-infinity'::timestamptz else
 ((now() at time zone 'America/Santiago')::date-(p_days-1))::timestamp at time zone 'America/Santiago' end since,
 timestamptz '2026-12-15 14:49:11+00' cutoff
), views as (
 select e.raffle_id rid,e.metadata->>'visitId' vid,min(e.created_at at time zone 'UTC') started,
 max(e.source) src,max(e.metadata->>'utm_medium') medium,max(e.metadata->>'utm_campaign') campaign,
 max(e.metadata->>'utm_content') ad,bool_or(e.event_type='page_view') detail,bool_or(e.event_type='checkout_view') checkout
 from raffles.analytics_events e
 where e.event_type in ('page_view','checkout_view') and e.metadata->>'visitId' is not null
 group by 1,2
), attempts as (
 select o.raffle_id rid,o.metadata#>>'{tracking,visitId}' vid,o.id oid,o.created_at started,
 coalesce(o.utm_source,o.source) src,o.utm_medium medium,o.utm_campaign campaign,o.utm_content ad,
 count(p.id) tries,count(p.id) filter(where p.status='approved') paid,
 coalesce(sum(p.amount_clp) filter(where p.status='approved'),0) revenue
 from raffles.orders o join raffles.payments p on p.order_id=o.id and p.raffle_id=o.raffle_id
 cross join bounds b
 where p_scope='all' or ((o.created_at<=b.cutoff)=(p_scope='tests'))
 group by o.id
), sessions as (
 select v.rid,v.vid,v.started,v.src,v.medium,v.campaign,v.ad,v.detail,v.checkout,
 coalesce(sum(a.tries),0) tries,coalesce(sum(a.paid),0) paid,coalesce(sum(a.revenue),0) revenue,true measured
 from views v left join attempts a on a.rid=v.rid and a.vid=v.vid cross join bounds b
 where p_scope='all' or ((v.started<=b.cutoff)=(p_scope='tests'))
 group by v.rid,v.vid,v.started,v.src,v.medium,v.campaign,v.ad,v.detail,v.checkout
 union all
 select a.rid,null,a.started,a.src,a.medium,a.campaign,a.ad,false,false,a.tries,a.paid,a.revenue,false
 from attempts a where not exists(select from views v cross join bounds b where v.rid=a.rid and v.vid=a.vid
 and (p_scope='all' or ((v.started<=b.cutoff)=(p_scope='tests'))))
), report as (
 select s.rid,r.title,r.slug,coalesce(nullif(s.src,''),'Sin origen') source,s.medium,s.campaign,s.ad,
 count(*) filter(where measured) visits,count(*) filter(where detail) details,count(*) filter(where checkout) checkouts,
 count(*) filter(where measured and paid>0) buyers,sum(tries) attempts,sum(paid) purchases,sum(revenue) revenue,
 sum(paid) filter(where not measured) untracked
 from sessions s join raffles.raffles r on r.id=s.rid cross join bounds b where s.started>=b.since
 group by 1,2,3,4,5,6,7
)
select coalesce(jsonb_agg(to_jsonb(report) order by revenue desc,visits desc,source),'[]'::jsonb) from report
$$;
revoke all on function raffles.performance_v1(text,integer) from public,anon,authenticated;
grant execute on function raffles.performance_v1(text,integer) to service_role;
notify pgrst,'reload schema';
