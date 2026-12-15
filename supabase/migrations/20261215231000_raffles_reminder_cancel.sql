create function raffles.cancel_reminder(k text) returns void language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(k,1));
 insert into raffles.reminder_blocks values('owner:'||k) on conflict do nothing;
 update raffles.reminder_carts set stopped=now() where owner_hash=k;
end $$;
create function raffles.check_reminder() returns trigger language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(new.owner_hash,1));
 if exists(select from raffles.reminder_blocks where email_hash='owner:'||new.owner_hash) then return null; end if;
 return new;
end $$;
create trigger check_reminder before insert on raffles.reminder_carts for each row execute function raffles.check_reminder();
revoke execute on function raffles.cancel_reminder(text),raffles.check_reminder() from public,anon,authenticated;
grant execute on function raffles.cancel_reminder(text),raffles.check_reminder() to service_role;
