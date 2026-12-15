-- Only Raffles. Serialize limited coupon claims and count each paid order once.
set local lock_timeout = '4s';
create table raffles.coupon_redemptions (
  order_id uuid primary key,
  rule_id uuid not null,
  redeemed_at timestamptz not null default now()
);
alter table raffles.coupon_redemptions enable row level security;
revoke all on raffles.coupon_redemptions from public, anon, authenticated;
grant select,insert on raffles.coupon_redemptions to service_role;
create index coupon_redemptions_rule_idx on raffles.coupon_redemptions(rule_id);
create index orders_pending_coupon_idx on raffles.orders ((metadata #>> '{quote,coupon,id}')) where status='pending';

create function raffles.track_order_coupon() returns trigger
language plpgsql security invoker set search_path='' as $$
declare
  rule raffles.business_rules%rowtype;
  coupon_id text := new.metadata #>> '{quote,coupon,id}';
  held integer;
begin
  if coupon_id is null or new.status not in ('pending','paid') then return new; end if;
  if tg_op='UPDATE' and old.status=new.status then return new; end if;
  if new.status='pending' then
    select * into rule from raffles.business_rules
      where id=coupon_id::uuid and type in ('coupon','bonus') for update;
    if not found or not coalesce(rule.active,false)
       or (rule.raffle_id is not null and rule.raffle_id<>new.raffle_id)
       or rule.starts_at>now() or rule.ends_at<now()
       or new.quantity<rule.min_quantity or new.quantity>rule.max_quantity
       or rule.code is distinct from (new.metadata #>> '{quote,coupon,code}')
    then raise exception 'coupon_unavailable'; end if;
    if rule.max_uses is not null then
      select count(*) into held from raffles.orders o
       where o.status='pending' and o.metadata #>> '{quote,coupon,id}'=coupon_id and o.id<>new.id;
      if rule.used_count + held >= rule.max_uses then raise exception 'coupon_unavailable'; end if;
    end if;
  elsif new.status='paid' then
    insert into raffles.coupon_redemptions(order_id,rule_id)
      values(new.id,coupon_id::uuid) on conflict (order_id) do nothing;
    if found then
      update raffles.business_rules set used_count=used_count+1, updated_at=now()
        where id=coupon_id::uuid and type in ('coupon','bonus');
    end if;
  end if;
  return new;
end $$;
revoke all on function raffles.track_order_coupon() from public,anon,authenticated;
grant execute on function raffles.track_order_coupon() to service_role;
create trigger raffles_track_order_coupon after insert or update of status on raffles.orders
for each row when (new.metadata #>> '{quote,coupon,id}' is not null)
execute function raffles.track_order_coupon();

insert into raffles.coupon_redemptions(order_id,rule_id,redeemed_at)
select o.id,b.id,coalesce(o.updated_at,o.created_at,now()) from raffles.orders o
join raffles.business_rules b on o.metadata #>> '{quote,coupon,id}'=b.id::text
where o.status='paid' and b.type in ('coupon','bonus')
and exists(select from raffles.payments p where p.order_id=o.id and p.status='approved')
on conflict do nothing;
update raffles.business_rules b set used_count=s.n,updated_at=now()
from (select rule_id,count(*)::int n from raffles.coupon_redemptions group by rule_id) s
where b.id=s.rule_id and b.used_count<s.n;
