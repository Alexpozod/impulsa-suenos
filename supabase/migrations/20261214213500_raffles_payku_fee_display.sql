-- Mirror the confirmed Payku fee for the existing admin payment views.
set local lock_timeout = '4s';
create function raffles.copy_payku_fee() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  update raffles.payments p set provider_fee=abs(new.amount_clp)
    where p.id=new.payment_id and p.order_id=new.order_id
      and p.raffle_id=new.raffle_id and p.provider='payku'
      and coalesce(p.provider_fee,0)=0;
  return new;
end $$;
revoke all on function raffles.copy_payku_fee() from public, anon, authenticated;
grant execute on function raffles.copy_payku_fee() to service_role;
create trigger raffles_payku_fee_display after insert or update of status on raffles.ledger
for each row when (new.type='fee_provider' and new.status='confirmed' and new.amount_clp<0)
execute function raffles.copy_payku_fee();

update raffles.payments p set provider_fee=f.fee
from (select payment_id,order_id,raffle_id,abs(min(amount_clp)) fee
      from raffles.ledger where type='fee_provider' and status='confirmed'
      group by payment_id,order_id,raffle_id having count(*)=1 and min(amount_clp)<0) f
where p.id=f.payment_id and p.order_id=f.order_id and p.raffle_id=f.raffle_id
  and p.provider='payku' and p.status='approved' and coalesce(p.provider_fee,0)=0;
