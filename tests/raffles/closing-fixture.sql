-- Run in an isolated pg_temp copy with the metrics, draw and closing functions.
do $test$
declare r uuid:=gen_random_uuid(); o uuid:=gen_random_uuid(); a uuid:=gen_random_uuid();
p uuid:=gen_random_uuid(); t uuid:=gen_random_uuid(); h text;
begin
 insert into pg_temp.admin_users(user_id,active,role) values(a,true,'raffle_admin');
 insert into pg_temp.raffles(id,status) values(r,'active');
 insert into pg_temp.orders(id,raffle_id,quantity,total_clp,status,source,created_at,metadata)
 values(o,r,1,5000,'pending','web',now(),'{}');
 begin perform pg_temp.close_sales_v1(r,a); raise exception 'pending allowed';
 exception when others then if sqlerrm<>'sales_pending' then raise;end if;end;
 update pg_temp.orders set status='paid' where id=o;
 insert into pg_temp.payments(id,order_id,raffle_id,status,amount_clp,processed_at,provider_fee) values(p,o,r,'approved',5000,now(),100);
 insert into pg_temp.ticket_inventory(id,raffle_id,ticket_number,ticket_code,order_id,payment_id,status)
 values(t,r,1,'MAC/00001',o,p,'paid');
 insert into pg_temp.order_tickets(order_id,ticket_id) values(o,t);
 begin perform pg_temp.close_sales_v1(r,a); raise exception 'missing ledger allowed';
 exception when others then if sqlerrm<>'sales_unbalanced' then raise;end if;end;
 insert into pg_temp.ledger(payment_id,type,amount_clp,status) values
 (p,'payment',5000,'confirmed'),(p,'fee_provider',-100,'confirmed'),(p,'platform_fee',-500,'confirmed'),
 (p,'platform_fee_iva',-95,'confirmed'),(p,'creator_net',-4305,'confirmed');
 perform pg_temp.close_sales_v1(r,a);
 if not exists(select from pg_temp.sales_closings_v1 where raffle_id=r and totals @> '{"revenue":5000,"balance":0,"issued":1}') then raise exception 'totals';end if;
 begin insert into pg_temp.orders(raffle_id) values(r); raise exception 'late order';
 exception when others then if sqlerrm<>'raffle_ended' then raise;end if;end;
 h:=pg_temp.draw_hash_v1(r);
 perform pg_temp.record_draw_export_v1(r,h,a);
 insert into pg_temp.raffle_results(raffle_id,ticket_inventory_id,ticket_code,prize_position,delivery_status) values(r,t,'MAC/00001',1,'pending');
 update pg_temp.raffle_results set delivery_status='delivered',delivered_by=a where raffle_id=r;
 if not exists(select from pg_temp.raffle_results where raffle_id=r and delivered_at is not null) then raise exception 'missing delivery';end if;
 begin delete from pg_temp.raffle_results where raffle_id=r;raise exception 'lost winner';
 exception when others then if sqlerrm<>'already_delivered' then raise;end if;end;
end $test$;
select 'passed' closing_test;
