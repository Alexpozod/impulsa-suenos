-- Run against temporary empty copies of the Raffles tables and functions.
do $test$
declare r uuid:=gen_random_uuid(); o uuid:=gen_random_uuid(); a uuid:=gen_random_uuid();
p uuid:=gen_random_uuid(); g uuid:=gen_random_uuid(); t uuid:=gen_random_uuid();
b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); h text;
begin
 insert into pg_temp.admin_users(user_id,active,role) values(a,true,'raffle_admin');
 insert into pg_temp.raffles(id,status) values(r,'active');
 insert into pg_temp.orders(id,raffle_id,quantity,total_clp,status,source,created_at,metadata)
 values(o,r,1,5000,'paid','web',now(),'{"quote":{"finalQuantity":2,"bonusQuantity":1}}'),
 (g,r,1,0,'paid','admin_complimentary',now(),'{}');
 insert into pg_temp.payments(id,order_id,raffle_id,status,amount_clp) values(p,o,r,'approved',5000);
 insert into pg_temp.ticket_inventory(id,raffle_id,ticket_number,ticket_code,order_id,payment_id,status)
 values(t,r,1,'MAC/00001',o,p,'paid'),(b,r,2,'MAC/00002',o,p,'paid'),(c,r,3,'MAC/00003',g,null,'complimentary');
 insert into pg_temp.order_tickets(order_id,ticket_id) values(o,t),(o,b),(g,c);
 update pg_temp.raffles set status='ended' where id=r;
 h:=pg_temp.draw_hash_v1(r);
 if h is distinct from encode(sha256(convert_to(E'MAC/00001\nMAC/00002\nMAC/00003','UTF8')),'hex') then raise exception 'hash'; end if;
 perform pg_temp.record_draw_export_v1(r,h,a);
 insert into pg_temp.raffle_results(raffle_id,ticket_inventory_id,ticket_code,prize_position) values(r,c,'MAC/00003',1);
 begin
  insert into pg_temp.raffle_results(raffle_id,ticket_inventory_id,ticket_code,prize_position) values(r,b,'MAC/00002',1);
  raise exception 'duplicate accepted';
 exception when unique_violation then null; end;
 if (select status from pg_temp.ticket_inventory where id=b)<>'paid' then raise exception 'rollback'; end if;
 delete from pg_temp.raffle_results where raffle_id=r;
 if (select status from pg_temp.ticket_inventory where id=c)<>'complimentary' then raise exception 'gift lost'; end if;
 update pg_temp.ticket_inventory set status='cancelled' where id=b;
 begin
  perform pg_temp.draw_hash_v1(r); raise exception 'missing ticket accepted';
 exception when raise_exception then if sqlerrm<>'draw_inconsistent' then raise; end if; end;
end $test$;
select 'passed' draw_test;
