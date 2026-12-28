create schema if not exists private;
revoke all on schema private from public,anon,authenticated;
create table private.template(id boolean primary key check(id), body jsonb not null);
create table public.profiles(id uuid primary key references auth.users, nickname text not null check(length(trim(nickname)) between 1 and 16), animal int not null check(animal between 0 and 7));
create table public.trips(id uuid primary key default gen_random_uuid(), revision bigint not null default 0, destination text not null default '타이베이', start_date date default '2026-12-30', end_date date default '2027-01-02', timezone text default 'Asia/Taipei',check(start_date<=end_date));
create table public.trip_members(trip_id uuid references public.trips on delete cascade,user_id uuid references public.profiles,slot text not null check(slot in ('a','b')),primary key(trip_id,user_id),unique(trip_id,slot),unique(user_id));
create table public.trip_invites(trip_id uuid primary key references public.trips on delete cascade,code uuid unique not null default gen_random_uuid(),expires timestamptz not null default now()+interval '24 hours',used_at timestamptz);
create table private.limits(uid uuid primary key references auth.users, since timestamptz not null, n int not null);
create function public.in_room(t uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.trip_members where trip_id=t and user_id=auth.uid())
$$;
alter table public.profiles enable row level security;
alter table public.trip_members enable row level security;
alter table public.trips enable row level security;
alter table public.trip_invites enable row level security;
revoke all on public.profiles,public.trip_members,public.trips,public.trip_invites from anon,authenticated,public;
grant select on public.trips,public.profiles,public.trip_members to authenticated;
create policy room on public.trips for select to authenticated using(public.in_room(id));
create policy room on public.trip_members for select to authenticated using(public.in_room(trip_id));
create policy room on public.profiles for select to authenticated using(id=auth.uid() or exists(select from public.trip_members m where m.user_id=id and public.in_room(m.trip_id)));

create function private.kinds() returns text[] language sql immutable as $$
select array['trip_settings','bookings','itinerary_items','itinerary_visits','daily_dress_codes','daily_outfits','checklist_items','foods','restaurants','food_restaurants','food_logs','favorites','expenses','settlements']
$$;
do $$
declare k text;
begin
foreach k in array private.kinds() loop
 execute format('create table public.%I(
 trip_id uuid references public.trips on delete cascade,
 id text check(length(id) between 1 and 100),
 user_id uuid, data jsonb not null check(jsonb_typeof(data)=''object'' and data->>''id'' is not distinct from id and octet_length(data::text)<32000),
 primary key(trip_id,id),
 foreign key(trip_id,user_id) references public.trip_members(trip_id,user_id))',k);
 execute format('create index on public.%I(trip_id,user_id)',k);
 execute format('alter table public.%I enable row level security',k);
 execute format('revoke all on public.%I from anon,authenticated,public',k);
 execute format('grant select on public.%I to authenticated',k);
 execute format('create policy room on public.%I for select to authenticated using (public.in_room(trip_id))',k);
end loop;
end $$;
alter table public.daily_outfits add column outfit_date date generated always as (date '2026-12-30'+(data->>'day')::integer) stored, add unique(trip_id,user_id,outfit_date),alter column user_id set not null,add check(outfit_date between '2026-12-30' and '2027-01-02');
alter table public.food_logs add column food text generated always as(data->>'food') stored not null, add foreign key(trip_id,food) references public.foods,add unique(trip_id,user_id,food);
alter table public.food_restaurants add column food text generated always as(data->>'food') stored,add column restaurant text generated always as(data->>'restaurant') stored,add foreign key(trip_id,food) references public.foods,add foreign key(trip_id,restaurant) references public.restaurants;
alter table public.itinerary_visits add column item text generated always as(data->>'item') stored not null,add foreign key(trip_id,item) references public.itinerary_items on delete cascade;
alter table public.expenses add check(data->>'currency' in ('KRW','TWD') and (data->>'amount')::numeric between 0.01 and 1e10 and (data->>'rate')::numeric between 0.001 and 10000);
-- Children that share their parent's write transaction and access policy.
create view public.booking_attachments with(security_invoker=true) as select trip_id,id,user_id,data->>'file' path from public.bookings where data->>'file' is not null;
create view public.outfit_photos with(security_invoker=true) as select trip_id,id,user_id,data->>'file' path from public.daily_outfits where data->>'file' is not null;
create view public.outfit_items with(security_invoker=true) as select trip_id,id,user_id,idx,part from public.daily_outfits cross join lateral jsonb_array_elements(data->'items') with ordinality item(part,idx);
create view public.color_palettes with(security_invoker=true) as select distinct trip_id,user_id,part->>'color' color from public.outfit_items;
create view public.checklist_categories with(security_invoker=true) as select distinct trip_id,data->>'category' category from public.checklist_items;
create view public.expense_splits with(security_invoker=true) as select trip_id,id,data->>'mode' unit,(data->>'share')::numeric share_a from public.expenses;
create function public.enter_trip(nickname text, animal int, invite text default null) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t uuid; k text; n int;
begin
if u is null or nickname is null or animal is null then raise exception '로그인이 필요해요'; end if;
insert into private.limits as l values(u,now(),1) on conflict(uid) do update set n=case when l.since<now()-interval '10 minutes' then 1 else l.n+1 end,since=case when l.since<now()-interval '10 minutes' then now() else l.since end returning l.n into n;
if n>10 then return null; end if;
if invite is not null then
 select trip_id into t from public.trip_invites where code::text=lower(trim(invite)) and expires>now() and used_at is null for update;
 if t is null or exists(select from public.trip_members where trip_id=t and slot='b') then return null; end if;
 update public.trip_invites set used_at=now() where trip_id=t;
else
 insert into public.trips default values returning id into t;
end if;
insert into public.profiles values(u,nickname,animal);
insert into public.trip_members values(t,u,case when invite is null then 'a' else 'b' end);
if invite is null then
 if not exists(select from private.template) then raise exception 'seed.sql을 먼저 적용하세요';end if;
 foreach k in array private.kinds() loop
 execute format('insert into public.%I(trip_id,id,user_id,data) select $1,v->>''id'',$2,v from private.template cross join lateral jsonb_array_elements(body->$3) v',k) using t,u,k;
 end loop;
else update public.trips set revision=revision+1 where id=t;
end if;
return t;
end $$;
create function public.issue_invite(t uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare token uuid; n int;
begin
if not exists(select from public.trip_members where trip_id=t and user_id=auth.uid() and slot='a') then raise exception '방장만 초대할 수 있어요'; end if;
perform 1 from public.trips where id=t for update;
insert into private.limits as l values(auth.uid(),now(),1) on conflict(uid) do update set n=case when l.since<now()-interval '10 minutes' then 1 else l.n+1 end,since=case when l.since<now()-interval '10 minutes' then now() else l.since end returning l.n into n;
if n>10 or exists(select from public.trip_members where trip_id=t and slot='b') then return null;end if;
insert into public.trip_invites(trip_id) values(t) on conflict(trip_id) do update set code=gen_random_uuid(),expires=now()+interval '24 hours',used_at=null returning code into token;
return token;
end $$;
create function public.read_trip(t uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare k text; result jsonb:='{}'; rows_json jsonb;
begin
if not public.in_room(t) then raise exception '여행방 접근 권한이 없어요'; end if;
foreach k in array private.kinds() loop
 execute format('select coalesce(jsonb_agg(data order by id),''[]'') from public.%I where trip_id=$1',k) into rows_json using t;
 result:=result||jsonb_build_object(k,rows_json);
end loop;
return jsonb_build_object('db',result,'rev',(select revision from public.trips where id=t),'people',(select jsonb_agg(jsonb_build_object('name',p.nickname,'animal',p.animal,'id',m.slot) order by m.slot) from public.trip_members m join public.profiles p on p.id=m.user_id where trip_id=t));
end $$;
create function public.save_trip(t uuid, expected bigint, changes jsonb) returns bigint language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); s text; rev bigint; op jsonb; k text; d jsonb; key text; prev jsonb; amt numeric; val numeric;
begin
select slot into s from public.trip_members where trip_id=t and user_id=u;
if s is null then raise exception '접근 불가';end if;
select revision into rev from public.trips where id=t for update;
if rev is distinct from expected then raise exception '다른 변경 사항이 있어요. 새 내용을 확인하고 다시 저장해 주세요.'; end if;
if jsonb_typeof(changes) is distinct from 'array' or jsonb_array_length(changes) not between 1 and 100 then raise exception '잘못된 요청';end if;
for op in select jsonb_array_elements(changes) loop
 k:=op->>'kind';d:=op->'row';key:=d->>'id';
 if k is null or not k=any(private.kinds()) or k in ('foods','restaurants','food_restaurants') or key is null or key !~ '^[a-z0-9_-]{1,100}$' then raise exception '잘못된 항목';end if;
 execute format('select data from public.%I where trip_id=$1 and id=$2',k) into prev using t,key;
 if k in ('daily_outfits','food_logs','favorites') and (d->>'user' is distinct from s or left(key,2)<>s||'_' or (prev is not null and prev->>'user' is distinct from s)) then raise exception '본인만 수정 가능';end if;
 if k='checklist_items' and (coalesce(prev->>'owner','') not in ('',s) or coalesce(d->>'owner','') not in ('',s)) then raise exception '개인 준비물은 본인만 변경 가능';end if;
 if jsonb_typeof(d->'id') is distinct from 'string' or exists(select from jsonb_each(d) e where e.key<>'items' and jsonb_typeof(e.value) in ('object','array')) then raise exception '입력 형식 오류';end if;
 if k='daily_dress_codes' and (key not in ('0','1','2','3') or coalesce(length(trim(d->>'code')),0) not between 1 and 150) then raise exception '공통 드레스코드를 확인하세요';end if;
 if k in ('food_logs','favorites') and (d->>'food' is null or key<>s||'_'||(d->>'food') or not exists(select from public.foods where trip_id=t and id=d->>'food')) then raise exception '음식 ID 오류';end if;
 if op->>'del'='true' then
 if k in ('trip_settings','daily_dress_codes') or (k in ('expenses','bookings') and key in ('b0','b1','b2')) then raise exception '기본 데이터 삭제 불가';end if;
 execute format('delete from public.%I where trip_id=$1 and id=$2',k) using t,key;
 else
 if k in ('expenses','itinerary_items','checklist_items','bookings','daily_dress_codes') and coalesce(length(trim(d->>'name')),0) not between 1 and 150 then raise exception '이름을 확인해 주세요';end if;
 if k in ('daily_outfits','itinerary_items') and (d->>'day' is null or d->>'day' not in ('0','1','2','3')) then raise exception '날짜 오류';end if;
 if k='daily_outfits' and exists(select from jsonb_array_elements(d->'items') with ordinality a(part,i) where jsonb_typeof(part->'type') is distinct from 'number' or (part->>'type')::int >= (array[5,4,5,3,4,5])[i]) then raise exception '스타일 오류';end if;
 if k='daily_outfits' and (key<>s||'_'||(d->>'day') or jsonb_array_length(d->'items') is distinct from 6 or exists(select from jsonb_array_elements(d->'items') part where coalesce(part->>'color','') !~ '^#[0-9a-fA-F]{6}$' or coalesce((part->>'type')::int,-1) not between 0 and 4)) then raise exception '코디 오류';end if;
 if k='trip_settings' and (key<>'settings' or coalesce((d->>'budget')::numeric,-1) not between 0 and 1e12 or coalesce((d->>'rate')::numeric,0) not between 0.001 and 10000) then raise exception '예산 또는 환율 오류';end if;
 if k='expenses' then
 amt:=round((d->>'amount')::numeric*(d->>'rate')::numeric);
 val:=(d->>'share')::numeric;
 if coalesce(d->>'currency','') not in ('KRW','TWD') or jsonb_typeof(d->'amount') is distinct from 'number' or jsonb_typeof(d->'share') is distinct from 'number' or jsonb_typeof(d->'rate') is distinct from 'number' or (coalesce((d->>'personal')::boolean,false) and coalesce(d->>'payer','')='') then raise exception '지출 입력 오류';end if;
 if amt is null or amt<1 or val is null or val<0 or val>(case when d->>'mode'='원' then amt else 100 end) or coalesce(d->>'payer','?') not in ('a','b','') or coalesce(d->>'mode','') not in ('원','%') or (d->>'currency'='KRW' and (d->>'rate')::numeric<>1) then raise exception '금액과 부담 비율을 확인해 주세요';end if;
 end if;
 if k='itinerary_items' and (coalesce((d->>'duration')::int,-1) not between 0 and 1440 or coalesce(d->>'img','') !~ '^[a-z0-9-]{1,50}$') then raise exception '일정 정보 오류';end if;
 if k='itinerary_items' and coalesce(d->>'time','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception '시간 오류';end if;
 if k='checklist_items' and coalesce((d->>'qty')::int,0) not between 1 and 9999 then raise exception '수량 오류';end if;
 if d->>'file' is not null and split_part(d->>'file','/',1)<>t::text then raise exception '파일 경로 오류';end if;
 execute format('insert into public.%I(trip_id,id,user_id,data) values($1,$2,$3,$4) on conflict(trip_id,id) do update set data=excluded.data,user_id=excluded.user_id',k) using t,key,u,d;
 end if;
 if k='expenses' then delete from public.settlements where trip_id=t;end if;
end loop;
update public.trips set revision=revision+1 where id=t returning revision into rev;
return rev;
end $$;
revoke execute on function public.enter_trip(text,int,text),public.issue_invite(uuid),public.read_trip(uuid),public.save_trip(uuid,bigint,jsonb),public.in_room(uuid) from public,anon;
grant execute on function public.enter_trip(text,int,text),public.issue_invite(uuid),public.read_trip(uuid),public.save_trip(uuid,bigint,jsonb),public.in_room(uuid) to authenticated;
alter publication supabase_realtime add table public.trips;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('trip-private','trip-private',false,8388608,array['image/jpeg','image/png','image/webp','application/pdf']);
create policy trip_files_read on storage.objects for select to authenticated using(bucket_id='trip-private' and public.in_room(split_part(name,'/',1)::uuid));
create policy trip_files_add on storage.objects for insert to authenticated with check(bucket_id='trip-private' and public.in_room(split_part(name,'/',1)::uuid) and split_part(name,'/',2)=auth.uid()::text);
create policy trip_files_remove on storage.objects for delete to authenticated using(bucket_id='trip-private' and owner_id=auth.uid()::text);
