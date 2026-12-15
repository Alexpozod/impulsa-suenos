set local lock_timeout='3s';
alter table raffles.raffle_financial_plans
 add column marketing_spent numeric(14,2) check (marketing_spent >= 0),
 add column reserve_percent numeric(5,2) not null default 0 check (reserve_percent >= 0 and reserve_percent < 100);
revoke all on raffles.raffle_financial_plans,raffles.financial_extra_prizes from public,anon,authenticated;
grant select,insert,update on raffles.raffle_financial_plans to service_role;
grant select,insert,delete on raffles.financial_extra_prizes to service_role;
notify pgrst,'reload schema';
