set local lock_timeout='3s';
create table raffles.journey (
 id uuid primary key, visit uuid not null, page text not null, area text not null,
 seconds jsonb not null, depth int not null, flags jsonb not null, seq int not null,
 touched timestamptz not null default now()
);
create index journey_recent on raffles.journey(touched);
create table raffles.reminder_carts (
 id uuid primary key default gen_random_uuid(), owner_hash text unique not null,
 raffle_id uuid not null references raffles.raffles(id), email text not null,
 qty int not null check(qty in (1,3,5)), code text not null, total int not null check(total>0),
 consent_at timestamptz not null default now(), consent_version text not null default 'checkout-v1',
 activity timestamptz not null default now(), stopped timestamptz, reopened timestamptz,
 sent int not null default 0 check(sent between 0 and 3), last_sent timestamptz,
 lease uuid, retry_at timestamptz, failures int not null default 0
);
create index reminder_customer on raffles.reminder_carts(email,raffle_id);
create table raffles.reminder_blocks(email_hash text primary key);
create table raffles.reminder_jobs(id uuid primary key default gen_random_uuid(),expires timestamptz default now()+interval '2 minutes');
do $$ declare t text; begin
 foreach t in array array['journey','reminder_carts','reminder_blocks','reminder_jobs'] loop
 execute format('alter table raffles.%I enable row level security',t);
 execute format('revoke all on raffles.%I from public,anon,authenticated',t);
 execute format('grant select,insert,update,delete on raffles.%I to service_role',t);
 end loop;
end $$;
create function raffles.sample_journey(x jsonb) returns void language sql set search_path='' as $$
 insert into raffles.journey(id,visit,page,area,seconds,depth,flags,seq)
 values((x->>'id')::uuid,(x->>'visit')::uuid,x->>'page',x->>'area',x->'seconds',(x->>'depth')::int,x->'flags',(x->>'seq')::int)
 on conflict(id) do update set touched=now(),area=excluded.area,seconds=excluded.seconds,depth=excluded.depth,flags=excluded.flags,seq=excluded.seq
 where journey.visit=excluded.visit and journey.seq<excluded.seq;
$$;
create function raffles.save_reminder(k text,r uuid,e text,q int,c text,a int) returns boolean language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(e,0));
 if exists(select from raffles.reminder_blocks where email_hash=encode(sha256(convert_to(e,'UTF8')),'hex'))
 or exists(select from raffles.reminder_carts where email=e and owner_hash<>k and consent_at>now()-interval '7 days' and (sent>0 or stopped is null))
 then return false; end if;
 insert into raffles.reminder_carts(owner_hash,raffle_id,email,qty,code,total) values(k,r,e,q,c,a)
 on conflict(owner_hash) do update set activity=now(),qty=q,code=c,total=a
 where reminder_carts.stopped is null and reminder_carts.email=e and reminder_carts.raffle_id=r and reminder_carts.consent_at>now()-interval '7 days';
 return found;
end $$;
create view raffles.reminder_state with(security_invoker=true) as
 select c.*,r.slug,r.title,
 case when sale.amount is not null then case when c.reopened is not null and sale.created_at>=c.reopened then 'Recuperado' else 'Comprado' end
 when c.stopped is not null or exists(select from raffles.reminder_blocks b where b.email_hash=encode(sha256(convert_to(c.email,'UTF8')),'hex')) then 'Baja'
 when exists(select from raffles.orders o left join raffles.payments p on p.order_id=o.id
 where o.raffle_id=c.raffle_id and lower(trim(o.buyer_email))=c.email and o.created_at>=c.consent_at-interval '24 hours'
 and (o.status::text in ('paid','pending','processing','refunded') or p.status::text in ('pending','approved','processing','refunded'))) then 'Revisar pago'
 when r.status<>'active' or r.end_date<=now() or r.start_date>now() or c.consent_at<now()-interval '7 days' then 'Cerrado'
 when c.activity>now()-interval '30 min' then 'Activo'
 when c.failures>=3 then 'Error'
 when c.sent>=3 then 'Secuencia completa'
 else 'Abandonado' end as state,
 sale.amount,
 greatest(c.activity+case c.sent when 0 then interval '30 minutes' when 1 then interval '6 hours' else interval '24 hours' end,
 c.last_sent+interval '5 hours',c.retry_at) due
 from raffles.reminder_carts c join raffles.raffles r on r.id=c.raffle_id
 left join lateral (select p.amount_clp amount,o.created_at from raffles.orders o join raffles.payments p on p.order_id=o.id
 where o.raffle_id=c.raffle_id and lower(trim(o.buyer_email))=c.email and p.status='approved'
 and o.created_at between c.consent_at and c.consent_at+interval '7 days' order by o.created_at limit 1) sale on true;
revoke all on raffles.reminder_state from public,anon,authenticated;
grant select on raffles.reminder_state to service_role;
create function raffles.journey_report() returns jsonb language sql stable set search_path='' as $$
with j as (select * from raffles.journey where touched>now()-interval '30 days'),
v as (select visit,max(touched) last_seen,(array_agg(area order by touched desc))[1] last_area,
 bool_or(page='Portada') home,bool_or(page='Detalle') detail,bool_or(flags ? 'pack') pack,
 bool_or(page='Checkout') checkout,bool_or(flags ? 'form') form,bool_or(flags ? 'pay') pay
 from j group by visit),
p as (select o.metadata#>>'{tracking,visitId}' vid,bool_or(p.status='approved') paid,bool_or(p.status='pending') pending
 from raffles.orders o join raffles.payments p on p.order_id=o.id where o.created_at>now()-interval '31 days' group by 1),
f as (select * from v left join p on vid=visit::text),
s as (select visit,k,sum(value::int) seconds from j cross join lateral jsonb_each_text(seconds) a(k,value) group by visit,k),
areas as (select k,round(avg(seconds),1) seconds,count(*) visits,count(*) filter(where k=last_area and not coalesce(paid,false) and not coalesce(pending,false) and last_seen<now()-interval '30 minutes') exits from s join f using(visit) group by k)
select jsonb_build_object('areas',(select jsonb_agg(areas order by seconds desc) from areas),
'depth',(select jsonb_object_agg(page,d) from (select page,round(avg(depth)) d from j group by page) a),
'funnel',jsonb_build_array(count(*),count(*) filter(where home),count(*) filter(where detail),count(*) filter(where pack),count(*) filter(where checkout),count(*) filter(where form),count(*) filter(where pay),count(*) filter(where paid))) from f;
$$;
revoke execute on function raffles.sample_journey(jsonb),raffles.save_reminder(text,uuid,text,int,text,int),raffles.journey_report() from public,anon,authenticated;
grant execute on function raffles.sample_journey(jsonb),raffles.save_reminder(text,uuid,text,int,text,int),raffles.journey_report() to service_role;
