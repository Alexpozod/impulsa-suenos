create table raffles.ticket_lookup_challenges (
 id uuid primary key default gen_random_uuid(),
 email_hash text not null, ip_hash text not null, code_hash text,
 created_at timestamptz not null default now(),
 attempts smallint not null default 0
);
alter table raffles.ticket_lookup_challenges enable row level security;
revoke all on raffles.ticket_lookup_challenges from public,anon,authenticated;
grant select,insert,update,delete on raffles.ticket_lookup_challenges to service_role;
create index ticket_lookup_email_time on raffles.ticket_lookup_challenges(email_hash,created_at desc);
create index ticket_lookup_ip_time on raffles.ticket_lookup_challenges(ip_hash,created_at desc);
create index ticket_lookup_time on raffles.ticket_lookup_challenges(created_at);

create function raffles.ticket_lookup_challenge(p_email text,p_ip text,p_digest text,p_send boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
 c raffles.ticket_lookup_challenges%rowtype;
 accepted boolean;
begin
 if p_email is null or p_ip is null or p_digest is null or p_send is null or
    p_email !~ '^[a-f0-9]{64}$' or p_ip !~ '^[a-f0-9]{64}$' or p_digest !~ '^[a-f0-9]{64}$' then return false; end if;
 if p_send then perform pg_advisory_xact_lock(91001,hashtext(p_ip)); end if;
 perform pg_advisory_xact_lock(91002,hashtext(p_email));
 if p_send then
   delete from raffles.ticket_lookup_challenges where created_at < now()-interval '1 hour';
   if exists(select from raffles.ticket_lookup_challenges where email_hash=p_email and created_at>now()-interval '60 seconds')
      or (select count(*) from raffles.ticket_lookup_challenges where email_hash=p_email)>=5
      or (select count(*) from raffles.ticket_lookup_challenges where ip_hash=p_ip)>=20 then return false; end if;
   update raffles.ticket_lookup_challenges set code_hash=null where email_hash=p_email and code_hash is not null;
   insert into raffles.ticket_lookup_challenges(email_hash,ip_hash,code_hash) values(p_email,p_ip,p_digest);
   return true;
 end if;
 select * into c from raffles.ticket_lookup_challenges where email_hash=p_email and code_hash is not null
   and created_at>now()-interval '5 minutes' and attempts<5 order by created_at desc limit 1 for update;
 if not found then return false; end if;
 accepted := c.code_hash=p_digest;
 update raffles.ticket_lookup_challenges set attempts=attempts+1,
 code_hash=case when accepted or attempts>=4 then null else code_hash end where id=c.id;
 return accepted;
end $$;
revoke all on function raffles.ticket_lookup_challenge(text,text,text,boolean) from public,anon,authenticated;
grant execute on function raffles.ticket_lookup_challenge(text,text,text,boolean) to service_role;
notify pgrst, 'reload schema';
