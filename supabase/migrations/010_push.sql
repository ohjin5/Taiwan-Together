-- Replace the project reference below when installing in another project.
create extension if not exists pg_net with schema extensions;
create table tt_beta.devices(
 endpoint text primary key, owner_id uuid not null references tt_beta.people on delete cascade,
 keys jsonb not null, registered timestamptz not null default now());
create index devices_owner on tt_beta.devices(owner_id);
create table tt_beta.push_jobs(
 ticket uuid primary key default gen_random_uuid(),target uuid references tt_beta.people on delete cascade,
 note uuid references tt_beta.inbox on delete cascade, created timestamptz not null default now());
create index jobs_target on tt_beta.push_jobs(target);
create index jobs_note on tt_beta.push_jobs(note);
alter table tt_beta.devices enable row level security;
alter table tt_beta.push_jobs enable row level security;
revoke all on tt_beta.devices,tt_beta.push_jobs from public,anon,authenticated;

create function public.tt_device(op text,arg jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,tt_beta as $$
declare u uuid:=auth.uid(); ep text:=arg->>'endpoint'; k jsonb:=arg->'keys';
begin
 if u is null or not exists(select from people where id=u) then raise exception 'denied'; end if;
 if op='key' then return (select (decrypted_secret::jsonb)->'publicKey' from vault.decrypted_secrets where name='tt_push_v1');end if;
 if op='remove' then delete from devices where owner_id=u and endpoint=ep;
 elsif op='save' then
 if (length(ep) between 20 and 2048 and ep ~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|([a-z0-9-]+[.])*push[.]apple[.]com|([a-z0-9-]+[.])*notify[.]windows[.]com)/[A-Za-z0-9_~.:/?=&%+-]+$'
 and k->>'p256dh' ~ '^B[A-Za-z0-9_-]{86}$' and k->>'auth' ~ '^[A-Za-z0-9_-]{22}$') is not true then raise exception 'invalid subscription';end if;
 perform 1 from people where id=u for update;
 if (select count(*) from devices where owner_id=u and endpoint<>ep)>=8 then raise exception 'device limit';end if;
 insert into devices(endpoint,owner_id,keys) values(ep,u,jsonb_build_object('auth',k->>'auth','p256dh',k->>'p256dh'))
 on conflict(endpoint) do update set registered=now(),keys=excluded.keys where devices.owner_id=u;
 if not found then raise exception 'different owner';end if;
 elsif op is distinct from 'status' then raise exception 'invalid action';end if;
 return to_jsonb(exists(select from devices where owner_id=u and endpoint=ep));
end $$;
revoke all on function public.tt_device(text,jsonb) from public,anon;
grant execute on function public.tt_device(text,jsonb) to authenticated;

-- Only the service identity can redeem a single-use webhook ticket.
create function public.tt_dispatch(token uuid, seed jsonb default null, expired text default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog,tt_beta as $$
declare j push_jobs; config jsonb;
begin
 if expired is not null then delete from devices where endpoint=expired;return null;end if;
 delete from push_jobs where ticket=token and created>now()-interval '5 minutes' returning * into j;
 if not found then raise exception 'invalid ticket';end if;
 select decrypted_secret::jsonb into config from vault.decrypted_secrets where name='tt_push_v1';
 if config is null and j.target is null and seed ? 'privateKey' then
 perform vault.create_secret(seed::text,'tt_push_v1');return '{}'::jsonb;end if;
 if j.target is null then return '{}'::jsonb;end if;
 return jsonb_build_object('config',config,'devices',coalesce((select jsonb_agg(jsonb_build_object('endpoint',endpoint,'keys',keys)) from devices where owner_id=j.target and registered<=j.created),'[]'::jsonb));
end $$;
revoke all on function public.tt_dispatch(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.tt_dispatch(uuid,jsonb,text) to service_role;

create function tt_beta.enqueue_push(who uuid,item uuid) returns void language plpgsql security definer set search_path=pg_catalog,tt_beta as $$
declare t uuid;
begin
 if who is not null and not exists(select from devices where owner_id=who) then return;end if;
 delete from push_jobs where created<now()-interval '5 minutes';
 insert into push_jobs(target,note) values(who,item) returning ticket into t;
 perform net.http_post(url:='https://wjwdrbgblgosalexesyh.supabase.co/functions/v1/tt-push',body:=jsonb_build_object('token',t,'init',who is null),timeout_milliseconds:=15000);
exception when others then raise warning 'push enqueue failed';
end $$;
revoke all on function tt_beta.enqueue_push(uuid,uuid) from public,anon,authenticated;
create function tt_beta.push_inbox() returns trigger language plpgsql security definer set search_path=pg_catalog,tt_beta as $$
begin perform enqueue_push(new.target,new.id);return new;end $$;
create trigger dispatch_inbox after insert on tt_beta.inbox for each row execute function tt_beta.push_inbox();
select tt_beta.enqueue_push(null,null);
