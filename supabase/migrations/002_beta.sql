begin;
create schema if not exists tt_beta;
revoke all on schema tt_beta from public, anon, authenticated;
create table tt_beta.people(
 id uuid primary key references auth.users on delete cascade,
 name text not null check(length(trim(name)) between 1 and 100),
 animal int not null check(animal between 0 and 7)
);
create table tt_beta.rooms(
 id uuid primary key, owner_id uuid not null references tt_beta.people on delete cascade,
 members uuid[] not null check(cardinality(members) between 1 and 10 and members[1]=owner_id),
 doc jsonb not null, rev int not null default 1,
 code text unique, expires timestamptz
);
create table tt_beta.plans(
 id uuid primary key default gen_random_uuid(), author_id uuid not null references tt_beta.people on delete cascade,
 doc jsonb not null, created timestamptz default now()
);
alter table tt_beta.rooms enable row level security;
alter table tt_beta.people enable row level security;
alter table tt_beta.plans enable row level security;

-- One authenticated entry point. Caller identity and ownership never come from the payload.
create function public.tt_beta_api(op text, arg jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,tt_beta as $$
declare
 u uuid:=auth.uid(); rid uuid:=(arg->>'id')::uuid; r rooms; target uuid;
 d jsonb; a jsonb; item jsonb; i int; j int; public_lists jsonb:='[]'; clean jsonb;
begin
 if u is null then raise exception 'login required'; end if;
 if op='profile' then
  insert into people values(u,arg->>'name',(arg->>'animal')::int)
  on conflict(id) do update set name=excluded.name,animal=excluded.animal;
  return '{}';
 end if;
 if not exists(select from people where id=u) then raise exception 'profile required'; end if;
 if op='load' then
  return jsonb_build_object('active',u,
   'users',coalesce((select jsonb_agg(to_jsonb(p)) from people p where p.id=u or exists(select from rooms where u=any(members) and p.id=any(members))),'[]'),
   'trips',coalesce((select jsonb_agg(doc||jsonb_build_object('id',id,'members',members,'rev',rev,
    'code',case when owner_id=u and expires>now() then code end,'until',extract(epoch from expires)*1000)) from rooms where u=any(members)),'[]'),
   'plans',coalesce((select jsonb_agg(p.doc||jsonb_build_object('pid',p.id,'publisher',p.author_id,'author',x.name) order by created desc) from plans p join people x on x.id=p.author_id),'[]'));
 elsif op='unpublish' then
  delete from plans where id=rid and author_id=u;
  if not found then raise exception 'denied'; end if;
 elsif op='join' then
  select * into r from rooms where code=upper(trim(arg->>'code')) and expires>now() for update;
  if not found then raise exception 'invalid code'; end if;
  if not u=any(r.members) then
   if cardinality(r.members)>=10 then raise exception 'room full'; end if;
   update rooms set members=array_append(members,u),rev=rev+1 where id=r.id;
  end if;
  return to_jsonb(r.id);
 else
  if op<>'create' then
   select * into r from rooms where id=rid and u=any(members) for update;
   if not found then raise exception 'denied'; end if;
   if r.rev is distinct from (arg->>'rev')::int then raise exception 'conflict'; end if;
   if r.owner_id<>u and op not in ('edit','remove') then raise exception 'denied'; end if;
  end if;
  if op in ('create','edit') then
   d:=arg->'doc';
   if op='edit' and r.owner_id<>u then d:=r.doc||jsonb_build_object('lists',d->'lists'); end if;
   if (jsonb_typeof(d)='object' and octet_length(d::text)<480000 and jsonb_typeof(d->'lists')='array'
    and jsonb_array_length(d->'lists')=6 and jsonb_typeof(d->'days')='number'
    and (d->>'days')::int between 1 and 365 and jsonb_typeof(d->'name')='string'
    and jsonb_typeof(d->'city')='string' and jsonb_typeof(d->'start')='string'
    and (d->>'start')::date between date '0001-01-01' and date '9998-12-31'
    and d->>'currency' ~ '^[A-Z]{3}$' and d->>'cover' in ('food','sea','flight','jiufen')
    and jsonb_typeof(d->'rate')='number' and (d->>'rate')::numeric>0 and jsonb_typeof(d->'budget')='number') is not true then raise exception 'invalid trip'; end if;
   for i in 0..5 loop
    a:=d->'lists'->i;
    if jsonb_typeof(a)<>'array' or jsonb_array_length(a)>1000 then raise exception 'invalid list'; end if;
    for item in select value from jsonb_array_elements(a) loop
     if (jsonb_typeof(item->'name')='string' and jsonb_typeof(item->'day')='number'
      and (item->>'day')::int between 0 and (d->>'days')::int-1) is not true
      or exists(select from jsonb_each(item) k where k.key in ('note','img','time','place') and jsonb_typeof(k.value)<>'string')
      or (item ? 'img' and item->>'img' !~ '^[a-z0-9]{1,24}$')
      or (i=5 and (jsonb_typeof(item->'amount')='number' and jsonb_typeof(item->'rate')='number') is not true)
      then raise exception 'invalid row'; end if;
    end loop;
   end loop;
   select jsonb_object_agg(key,value) into d from jsonb_each(d) where key in ('name','city','cover','currency','start','days','budget','rate','lists');
   if op='create' then insert into rooms(id,owner_id,members,doc) values(rid,u,array[u],d);
   else update rooms set doc=d,rev=rev+1 where id=rid; end if;
  elsif op='invite' then
   update rooms set code=upper(left(replace(gen_random_uuid()::text,'-',''),12)),expires=now()+interval '24 hours',rev=rev+1 where id=rid;
  elsif op='remove' then
   target:=(arg->>'target')::uuid;
   if target=r.owner_id or (target<>u and u<>r.owner_id) or target is null then raise exception 'denied'; end if;
   update rooms set members=array_remove(members,target),code=null,expires=null,rev=rev+1 where id=rid;
  elsif op='delete' then delete from rooms where id=rid;
  elsif op='publish' then
   if jsonb_typeof(arg->'name') is distinct from 'string' or length(arg->>'name') not between 1 and 100 then raise exception 'invalid title'; end if;
   for i in 0..3 loop
    clean:='[]';
    for item in select value from jsonb_array_elements(r.doc->'lists'->i) loop
     clean:=clean||jsonb_build_array((select jsonb_object_agg(key,value) from jsonb_each(item) where key in ('name','day','note','time','img','place')));
    end loop;
    public_lists:=public_lists||jsonb_build_array(clean);
   end loop;
   insert into plans(author_id,doc) values(u,(r.doc-'start'-'budget'-'rate')||jsonb_build_object('name',arg->>'name','lists',public_lists));
  else raise exception 'invalid action'; end if;
 end if;
 return '{}';
end $$;
revoke all on function public.tt_beta_api(text,jsonb) from public,anon;
grant execute on function public.tt_beta_api(text,jsonb) to authenticated;
commit;
