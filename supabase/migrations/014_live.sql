create table tt_beta.locations(
 rid uuid references tt_beta.rooms on delete cascade, who uuid references tt_beta.people on delete cascade,
 lat double precision not null check(lat between -90 and 90),lon double precision not null check(lon between -180 and 180),
 accuracy integer not null check(accuracy between 0 and 1000000), updated timestamptz not null default now(),
 primary key(rid,who));
create index live_who on tt_beta.locations(who);
create index live_expiry on tt_beta.locations(updated);
create table tt_beta.meetings(
 rid uuid primary key references tt_beta.rooms on delete cascade, id uuid not null default gen_random_uuid(),
 title text not null check(length(trim(title)) between 1 and 80), local_time timestamp not null,
 lat double precision not null check(lat between -90 and 90),lon double precision not null check(lon between -180 and 180),
 arrived uuid[] not null default '{}');
alter table tt_beta.locations enable row level security;
alter table tt_beta.meetings enable row level security;
revoke all on tt_beta.locations,tt_beta.meetings from public,anon,authenticated;

create function tt_beta.live_departure() returns trigger language plpgsql security definer set search_path=pg_catalog,tt_beta as $$
begin
 delete from locations where rid=new.id and not who=any(new.members);
 update meetings set arrived=array(select v from unnest(arrived) v where v=any(new.members)) where rid=new.id;
 return null;
end $$;
create trigger live_departure after update of members on tt_beta.rooms for each row execute function tt_beta.live_departure();

create function public.tt_live(room uuid,op text default 'list',arg jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,tt_beta as $$
declare u uuid:=auth.uid(); r rooms; meet_time timestamp;
begin
 if u is null then raise exception 'denied';end if;
 select * into r from rooms where id=room and u=any(members) for share;
 if not found then raise exception 'denied';end if;
 if op='position' then
   insert into locations(rid,who,lat,lon,accuracy) values(room,u,(arg->>'lat')::float8,(arg->>'lon')::float8,(arg->>'accuracy')::int)
   on conflict(rid,who) do update set lat=excluded.lat,lon=excluded.lon,accuracy=excluded.accuracy,updated=now();
 elsif op='stop' then delete from locations where rid=room and who=u;
 elsif op in ('meet','cancel') then
   if r.owner_id<>u then raise exception 'denied';end if;
   if op='meet' then
     meet_time:=(arg->>'time')::timestamp;
     if not isfinite(meet_time) or meet_time::date < (r.doc->>'start')::date or meet_time::date >= (r.doc->>'start')::date+(r.doc->>'days')::int then raise exception 'outside trip';end if;
     insert into meetings(rid,title,local_time,lat,lon) values(room,trim(arg->>'title'),meet_time,(arg->>'lat')::float8,(arg->>'lon')::float8)
     on conflict(rid) do update set id=excluded.id,title=excluded.title,local_time=excluded.local_time,lat=excluded.lat,lon=excluded.lon,arrived='{}';
     perform announce(room,u,'집합 장소와 시간이 등록됐어요 · 동행자에서 확인하세요',6);
   else
     delete from meetings where rid=room and id=(arg->>'id')::uuid;
     if not found then raise exception 'changed';end if;
     perform announce(room,u,'집합이 취소됐어요',6);
   end if;
 elsif op in ('arrive','leave') then
   update meetings set arrived=case when op='leave' then array_remove(arrived,u) when u=any(arrived) then arrived else array_append(arrived,u) end
   where rid=room and id=(arg->>'id')::uuid;
   if not found then raise exception 'changed';end if;
 elsif op is distinct from 'list' then raise exception 'invalid action';end if;
 return jsonb_build_object('meeting',(select to_jsonb(m) from meetings m where rid=room),
 'positions',coalesce((select jsonb_agg(to_jsonb(l)) from locations l where rid=room and who=any(r.members) and updated>now()-interval '60 seconds'),'[]'::jsonb),'server',now());
end $$;
revoke all on function public.tt_live(uuid,text,jsonb) from public,anon;
grant execute on function public.tt_live(uuid,text,jsonb) to authenticated;
-- Physical cleanup. The RPC independently enforces visibility for at most 60 seconds.
create extension if not exists pg_cron;
select cron.schedule('tt-live-expire','* * * * *',$cleanup$delete from tt_beta.locations where updated<=now()-interval '60 seconds'$cleanup$);
