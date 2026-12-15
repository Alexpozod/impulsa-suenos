set local lock_timeout='3s';
do $$
declare
 rid constant uuid:='19fa3c1f-0ca9-490a-9fcd-506009c88fec';
 n integer;
begin
 if not exists(select from raffles.raffles where id=rid) then return; end if;
 perform 1 from raffles.raffles where id=rid and status='active' for update;
 if not found or exists(select from raffles.raffle_results where raffle_id=rid) then raise exception 'unexpected_draw_state'; end if;
 update raffles.ticket_inventory t set status='cancelled',
 metadata=coalesce(t.metadata,'{}'::jsonb)||jsonb_build_object('retiredTest',true,'retiredAt',now(),'originalStatus','paid')
 from raffles.orders o where t.order_id=o.id and o.raffle_id=rid and t.raffle_id=rid and t.status='paid'
 and o.created_at <= timestamptz '2026-12-15 14:49:11+00' and o.status='paid'
 and (t.id,t.ticket_code) in (('295c6a32-b16d-400e-adc5-92b07649e3df'::uuid,'MAC/00100'),
 ('d666d222-fc92-48e0-8276-3cad9b9329c6'::uuid,'MAC/00101'),('f04082b9-621e-4c34-ae0e-568efe8878a9'::uuid,'MAC/00102'));
 get diagnostics n=row_count;
 if n<>3 then raise exception 'unexpected_test_count'; end if;
 if (raffles.generate_inventory_chunk_atomic(rid,3)->>'created')::integer is distinct from 3 then raise exception 'replacement_failed'; end if;
 perform raffles.recalculate_raffle_counters_atomic(rid);
end $$;
-- A retired test still counts as issued in the historical reconciliation.
do $$
declare src text:=pg_get_functiondef('raffles.admin_metrics_v1(uuid,text)'::regprocedure);
begin
 if strpos(src,'where t.status in (''paid'',''winner'') group by 1')=0 then raise exception 'metrics_definition_changed'; end if;
 execute replace(src,'where t.status in (''paid'',''winner'') group by 1',
 'where t.status in (''paid'',''winner'') or (p.test and t.status=''cancelled'' and t.metadata->>''retiredTest''=''true'') group by 1');
end $$;
