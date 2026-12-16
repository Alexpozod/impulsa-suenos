-- Keep the existing fixed windows and cleanup schedule. Restrict execution to the backend.
create function raffles.claim_rate_limit_v1(p_key text, p_route text, p_limit integer, p_minutes integer)
returns integer language plpgsql volatile security invoker set search_path = '' as $$
declare
  t timestamptz;
  first_id uuid;
  used bigint;
begin
  if coalesce(length(p_key),0) not between 1 and 256 or
     coalesce(length(p_route),0) not between 1 and 256 or
     coalesce(p_limit,0) not between 1 and 100000 or
     coalesce(p_minutes,0) not between 1 and 1440 then
    raise exception 'invalid_limit_parameters';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('raffles.rate_limits:' || p_route || ':' || p_key,0));
  t := clock_timestamp();
  -- Include duplicate windows left by the previous non-atomic writer.
  select (array_agg(id order by window_start desc,id))[1], coalesce(sum(hits),0)
    into first_id,used
    from raffles.rate_limits
    where key=p_key and route=p_route and window_start >= t - make_interval(mins => p_minutes);
  if used >= p_limit then return -1; end if;
  if first_id is null then
    insert into raffles.rate_limits(key,route,hits,window_start) values(p_key,p_route,1,t);
  else
    update raffles.rate_limits set hits=hits+1,updated_at=t where id=first_id;
    if not found then raise exception 'counter_unavailable'; end if;
  end if;
  return (p_limit-used-1)::integer;
end;
$$;
revoke all on function raffles.claim_rate_limit_v1(text,text,integer,integer) from public,anon,authenticated;
grant execute on function raffles.claim_rate_limit_v1(text,text,integer,integer) to service_role;
notify pgrst, 'reload schema';
