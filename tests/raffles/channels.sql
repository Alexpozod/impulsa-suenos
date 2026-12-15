do $test$
declare r uuid:=gen_random_uuid();o uuid:=gen_random_uuid();v uuid:=gen_random_uuid();p uuid:=gen_random_uuid();j jsonb;
begin
 insert into pg_temp.analytics_events(raffle_id,created_at,source,metadata,event_type)
 select case when e='site_view' then null else r end,now() at time zone 'UTC','Google orgánico',jsonb_build_object('visitId',v,'browser','A'),e
 from unnest(array['site_view','page_view','checkout_view','site_view'])e on conflict do nothing;
 insert into pg_temp.analytics_events(created_at,source,metadata,event_type)
 values(now() at time zone 'UTC','Directo o sin referencia',jsonb_build_object('visitId',gen_random_uuid(),'browser','A'),'site_view');
 insert into pg_temp.orders(id,raffle_id,created_at,metadata) values(o,r,now(),jsonb_build_object('tracking',jsonb_build_object('visitId',v)));
 insert into pg_temp.payments(id,order_id,raffle_id,status,amount_clp) values
 (gen_random_uuid(),o,r,'failed',5000),(p,o,r,'approved',3500);
 insert into pg_temp.ledger(payment_id,status,type,amount_clp) values(p,'confirmed','creator_net',-2900);
 j:=pg_temp.acquisition_v1('sales',7,null,null,null);
 if not (j->'totals' @> '{"visits":2,"visitors":1,"checkouts":1,"attempts":2,"buyers":1,"purchases":1,"revenue":3500,"net":2900}') or jsonb_array_length(j->'daily')<>7 or j#>>'{channels,0,source}'<>'Google orgánico' then raise exception 'incorrect totals %',j; end if;
 if pg_temp.acquisition_v1('sales',1,r,null,null)#>>'{totals,visits}'<>'1' then raise exception 'raffle';end if;
 if pg_temp.acquisition_v1('sales',30,null,'Directo o sin referencia',null)#>>'{totals,purchases}'<>'0' then raise exception 'channel';end if;
 if pg_temp.acquisition_v1('tests',0,null,null,null)#>>'{totals,visits}'<>'0' then raise exception 'scope';end if;
end $test$;
select 'passed' result;
