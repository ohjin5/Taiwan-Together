create table tt_beta.reg_limits(bucket text primary key, started timestamptz not null, attempts int not null);
alter table tt_beta.reg_limits enable row level security;
create function public.tt_signup_limit(bucket_id text) returns boolean
language plpgsql security definer set search_path=pg_catalog,tt_beta as $$
declare n int;
begin
 delete from reg_limits where started<now()-interval '1 hour';
 insert into reg_limits values(bucket_id,now(),1)
 on conflict(bucket) do update set attempts=reg_limits.attempts+1 returning attempts into n;
 return n<=10;
end $$;
revoke all on function public.tt_signup_limit(text) from public,anon,authenticated;
grant execute on function public.tt_signup_limit(text) to service_role;
