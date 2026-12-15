-- Run on a test database with the Raffles migration installed. No persisted data.
begin;
do $$
declare r uuid:=gen_random_uuid(); oid uuid; tag text:='QA'||left(replace(r::text,'-',''),10);
m jsonb:=jsonb_build_object('quote',jsonb_build_object('coupon',jsonb_build_object('id',r,'code',tag)));
rid uuid:=(select id from raffles.raffles where status='active' limit 1);
begin
insert into raffles.business_rules(id,type,code,name,active,raffle_id,value_type,value,max_uses) values(r,'coupon',tag,'Transaction test',true,rid,'fixed',100,1);
insert into raffles.orders(raffle_id,buyer_email,buyer_name,quantity,status,metadata,total_clp,subtotal_clp) values(rid,'qa@example.org','QA',1,'pending',m,4900,5000) returning id into oid;
begin
 insert into raffles.orders(raffle_id,buyer_email,buyer_name,quantity,status,metadata,total_clp,subtotal_clp) values(rid,'qa@example.org','QA',1,'pending',m,4900,5000);
 raise exception 'second order allowed';
exception when raise_exception then if sqlerrm<>'coupon_unavailable' then raise;end if; end;
update raffles.orders set status='cancelled' where id=oid;
if (select used_count from raffles.business_rules where id=r)<>0 then raise exception 'cancelled counted';end if;
insert into raffles.orders(raffle_id,buyer_email,buyer_name,quantity,status,metadata,total_clp,subtotal_clp) values(rid,'qa@example.org','QA',1,'pending',m,4900,5000) returning id into oid;
update raffles.orders set status='paid' where id=oid;
update raffles.orders set status='paid' where id=oid;
if (select used_count from raffles.business_rules where id=r)<>1 then raise exception 'count incorrect';end if;
begin
 insert into raffles.orders(raffle_id,buyer_email,buyer_name,quantity,status,metadata,total_clp,subtotal_clp) values(rid,'qa@example.org','QA',1,'pending',m,4900,5000);
 raise exception 'max uses not enforced';
exception when raise_exception then if sqlerrm<>'coupon_unavailable' then raise;end if; end;
end $$;
rollback;
