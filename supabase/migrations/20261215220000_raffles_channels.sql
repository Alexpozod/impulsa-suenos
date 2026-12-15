set local lock_timeout='3s';
create unique index raffle_home_visit_once on raffles.analytics_events ((metadata->>'visitId'))
 where event_type='site_view' and metadata->>'visitId' is not null;

create function raffles.acquisition_v1(p_scope text,p_days integer,p_raffle uuid,p_source text,p_campaign text)
returns jsonb language sql stable security invoker set search_path='' as $$
with bounds as (
 select (now() at time zone 'America/Santiago')::date today,
 timestamptz '2026-12-15 14:49:11+00' cutoff
), visits as (
 select e.metadata->>'visitId' vid,min(e.created_at at time zone 'UTC') started,
 max(e.metadata->>'browser') browser,max(e.source) src,max(e.metadata->>'utm_campaign') campaign,
 bool_or(e.event_type='checkout_view') checkout
 from raffles.analytics_events e cross join bounds b
 where e.event_type in ('site_view','page_view','checkout_view') and e.metadata->>'visitId' is not null
 and (p_raffle is null or e.raffle_id=p_raffle)
 and (p_scope='all' or ((e.created_at at time zone 'UTC'<=b.cutoff)=(p_scope='tests')))
 group by 1
), attempts as (
 select o.metadata#>>'{tracking,visitId}' vid,o.created_at started,
 coalesce(o.source,o.utm_source) src,o.utm_campaign campaign,p.status='approved' paid,p.amount_clp amount,
 (select -sum(l.amount_clp) from raffles.ledger l where l.payment_id=p.id and l.type='creator_net' and l.status='confirmed') net
 from raffles.orders o join raffles.payments p on p.order_id=o.id and p.raffle_id=o.raffle_id cross join bounds b
 where (p_raffle is null or o.raffle_id=p_raffle)
 and (p_scope='all' or ((o.created_at<=b.cutoff)=(p_scope='tests')))
), facts as (
 select v.vid,v.browser,v.checkout,coalesce(v.src,a.src,'Sin origen') source,
 coalesce(v.campaign,a.campaign) campaign,
 (coalesce(v.started,a.started) at time zone 'America/Santiago')::date as day,
 a.paid,a.amount,a.net
 from visits v full join attempts a on v.vid=a.vid
), period as (
 select * from facts cross join bounds
 where day between case when p_days=0 then date '-infinity' else today-p_days+1 end and today
), chosen as (
 select * from period where (p_source is null or source=p_source) and (p_campaign is null or campaign=p_campaign)
), metrics as (
 select grouping(source) gs,grouping(day) gd,source,day,
 count(distinct browser) visitors,count(distinct vid) visits,
 count(distinct vid) filter(where checkout) checkouts,
 count(distinct vid) filter(where paid) buyers,count(paid) attempts,
 count(*) filter(where paid) purchases,count(*) filter(where paid and vid is null) untracked,
 coalesce(sum(amount) filter(where paid),0) revenue,
 case when count(*) filter(where paid and net is null)=0 then coalesce(sum(net) filter(where paid),0) end net
 from chosen group by grouping sets ((),(source),(day))
), calendar as (
 select today-i as day from bounds cross join lateral generate_series(0,
 case when p_days=0 then today-coalesce((select min(day) from chosen),today) else p_days-1 end) i
)
select jsonb_build_object(
 'totals',(select to_jsonb(m) from metrics m where gs=1 and gd=1),
 'sources',coalesce((select jsonb_agg(distinct source order by source) from period),'[]'::jsonb),
 'campaigns',coalesce((select jsonb_agg(distinct campaign order by campaign) from period where campaign is not null and (p_source is null or source=p_source)),'[]'::jsonb),
 'channels',coalesce((select jsonb_agg(to_jsonb(m) order by net desc nulls last,revenue desc,visits desc,source) from metrics m where gs=0),'[]'::jsonb),
 'daily',(select jsonb_agg(jsonb_build_object('date',c.day,'visits',coalesce(m.visits,0),'visitors',coalesce(m.visitors,0),'purchases',coalesce(m.purchases,0),'revenue',coalesce(m.revenue,0)) order by c.day) from calendar c left join metrics m on m.day=c.day and m.gd=0)
)
$$;
revoke all on function raffles.acquisition_v1(text,integer,uuid,text,text) from public,anon,authenticated;
grant execute on function raffles.acquisition_v1(text,integer,uuid,text,text) to service_role;
notify pgrst,'reload schema';
