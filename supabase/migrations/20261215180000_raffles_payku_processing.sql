create table raffles.payku_processing_leases (
  payment_id uuid primary key references raffles.payments(id) on delete cascade,
  owner uuid not null,
  until_at timestamptz not null
);
alter table raffles.payku_processing_leases enable row level security;
revoke all on raffles.payku_processing_leases from public,anon,authenticated;
grant select,insert,update,delete on raffles.payku_processing_leases to service_role;

create function raffles.claim_payku_processing(p_id uuid,p_owner uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  insert into raffles.payku_processing_leases as lease(payment_id,owner,until_at)
  select p_id,p_owner,now()+interval '5 minutes'
  where exists(select 1 from raffles.payments where id=p_id and provider='payku'
               and processed_at is null and status in ('pending','processing','approved'))
  on conflict(payment_id) do update set owner=excluded.owner,until_at=excluded.until_at
    where lease.until_at < now();
  return found;
end $$;
revoke all on function raffles.claim_payku_processing(uuid,uuid) from public,anon,authenticated;
grant execute on function raffles.claim_payku_processing(uuid,uuid) to service_role;

create unique index raffles_single_success_per_payment on raffles.analytics_events(payment_id)
where event_type='payment_success' and payment_id is not null;
