-- Exercise on temporary copies only.
do $fixture$
declare r uuid:=gen_random_uuid();o uuid:=gen_random_uuid();v uuid:=gen_random_uuid();j jsonb;
begin
 insert into pg_temp.raffles(id,title,slug) values(r,'Prueba','test');
 insert into pg_temp.analytics_events(raffle_id,created_at,source,metadata,event_type)
 select r,now() at time zone 'UTC','instagram',jsonb_build_object('visitId',v,'utm_campaign','A','utm_content','video'),e
 from unnest(array['page_view','checkout_view','page_view'])e on conflict do nothing;
 if (select count(*) from pg_temp.analytics_events)<>2 then raise exception 'duplicate views'; end if;
 insert into pg_temp.orders(id,raffle_id,created_at,metadata) values(o,r,now(),jsonb_build_object('tracking',jsonb_build_object('visitId',v)));
 insert into pg_temp.payments(id,order_id,raffle_id,status,amount_clp) values
 (gen_random_uuid(),o,r,'failed',5000),(gen_random_uuid(),o,r,'approved',3500);
 j:=pg_temp.performance_v1('sales',7);
 if jsonb_array_length(j)<>1 or not (j->0 @> '{"visits":1,"checkouts":1,"attempts":2,"buyers":1,"purchases":1,"revenue":3500,"campaign":"A","ad":"video"}') then raise exception 'attribution %',j;end if;
 if pg_temp.performance_v1('tests',0)<>'[]' then raise exception 'scope';end if;
 update pg_temp.orders set metadata='{}';
 j:=pg_temp.performance_v1('sales',7);
 if not (j @> '[{"untracked":1,"buyers":0,"visits":0,"revenue":3500}]') then raise exception 'untracked';end if;
end $fixture$;
select 'passed' as performance;
