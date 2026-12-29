-- Admin roles are assigned separately by the database owner only.
create table tt_beta.admins(id uuid primary key references tt_beta.people on delete cascade);
create table tt_beta.restricted(id uuid primary key references tt_beta.people on delete cascade);
create table tt_beta.hidden(id uuid primary key references tt_beta.plans on delete cascade);
create table tt_beta.audit(seq bigint generated always as identity primary key, actor uuid not null, action text not null, subject uuid not null, happened timestamptz not null default now());
create table tt_beta.activity(day date, person uuid references tt_beta.people on delete cascade,primary key(day,person));
create index activity_person on tt_beta.activity(person);
create table tt_beta.errors(day date,person uuid references tt_beta.people on delete cascade, category text, last_seen timestamptz not null default now(), hits int not null default 1,primary key(day,person,category));
create index errors_person on tt_beta.errors(person);
create table tt_beta.delivery(day date primary key, accepted bigint not null, failed bigint not null, expired bigint not null);
do $$
declare t text;
begin
 foreach t in array array['admins','restricted','hidden','audit','activity','errors','delivery'] loop
 execute format('alter table tt_beta.%I enable row level security',t);
 execute format('revoke all on tt_beta.%I from public, anon, authenticated',t);
 end loop;
end $$;

create function public.tt_delivery(ok int,fail int,gone int) returns void
language sql security definer set search_path=pg_catalog,tt_beta as $$
 insert into delivery as d values ((now() at time zone 'Asia/Seoul')::date,ok,fail,gone)
 on conflict(day) do update set accepted=d.accepted+excluded.accepted, failed=d.failed+excluded.failed,expired=d.expired+excluded.expired
$$;
revoke all on function public.tt_delivery(int,int,int) from public,anon,authenticated;
grant execute on function public.tt_delivery(int,int,int) to service_role;

create function public.tt_fault(kind text) returns void language plpgsql security definer set search_path=pg_catalog,tt_beta as $$
begin
 if kind in ('sync','save','runtime','promise') and exists(select from people where id=auth.uid()) then
 insert into errors as e(day,person,category) values ((now() at time zone 'Asia/Seoul')::date,auth.uid(),kind)
 on conflict(day,person,category) do update set hits=e.hits+1,last_seen=now() where e.last_seen<now()-interval '1 minute';
 end if;
end $$;
revoke all on function public.tt_fault(text) from public,anon;
grant execute on function public.tt_fault(text) to authenticated;

create function public.tt_admin(op text default 'overview', target uuid default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog,tt_beta as $$
declare u uuid:=auth.uid(); today date:=(now() at time zone 'Asia/Seoul')::date;
begin
 if u is null or not exists(select from admins where id=u) then raise exception 'denied' using errcode='42501';end if;
 if op in ('restrict','restore') then
  if not exists(select from people where id=target) or exists(select from admins where id=target) then raise exception 'denied';end if;
  if op='restrict' then insert into restricted values(target);else delete from restricted where id=target;if not found then raise exception 'changed';end if;end if;
 elsif op in ('hide','show') then
  if op='hide' then insert into hidden values(target);else delete from hidden where id=target;if not found then raise exception 'changed';end if;end if;
 elsif op is distinct from 'overview' then raise exception 'invalid action';end if;
 if op<>'overview' then insert into audit(actor,action,subject) values(u,op,target);end if;
 return jsonb_build_object(
 'stamp',now(),'size',pg_database_size(current_database()),
 'members',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'joined',(a.created_at at time zone 'Asia/Seoul')::date,'admin',m.id is not null,'blocked',b.id is not null) order by a.created_at desc),'[]') from people p join auth.users a using(id) left join admins m using(id) left join restricted b using(id)),
 'rooms',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',doc->>'name','city',doc->>'city','count',cardinality(members),'days',doc->>'days') order by doc->>'name'),'[]') from rooms),
 'cities',(select coalesce(jsonb_agg(x),'[]') from (select trim(doc->>'city') city,count(*) n from rooms group by 1 order by 2 desc,1 limit 8)x),
 'plans',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.doc->>'name','author',x.name,'hidden',h.id is not null) order by p.created desc),'[]') from plans p join people x on p.author_id=x.id left join hidden h on p.id=h.id),
 'daily',(select jsonb_agg(jsonb_build_object('day',d,'active',(select count(*) from activity where day=d),'joined',(select count(*) from people join auth.users using(id) where (created_at at time zone 'Asia/Seoul')::date=d),'ok',coalesce(accepted,0),'fail',coalesce(failed,0),'gone',coalesce(expired,0)) order by d) from (select today-i d from generate_series(0,13)i)s left join delivery on day=d),
 'features',jsonb_build_object('방문 일정',(select count(*) from rooms,jsonb_array_elements(doc->'lists'->0) x where not x?'scope'),'후보 투표',(select count(*) from ballots),'지출',(select coalesce(sum(jsonb_array_length(doc->'lists'->5)),0) from rooms),'입금 확인',(select count(*) from receipts),'코디',(select count(*) from outfits),'짐싸기',(select count(*) from packing),'스크랩',(select count(*) from scraps),'댓글',(select count(*) from replies),'앱 알림',(select count(*) from inbox)),
 'devices',(select count(*) from devices),
 'errors',(select coalesce(jsonb_agg(e),'[]') from (select day,category,sum(hits) hits,max(last_seen) latest from errors where day>=today-13 group by day,category order by latest desc)e),
 'history',(select coalesce(jsonb_agg(h),'[]') from (select action,subject,happened,actor from audit order by seq desc limit 50)h));
end $$;
revoke all on function public.tt_admin(text,uuid) from public,anon;
grant execute on function public.tt_admin(text,uuid) to authenticated;
create or replace function public.tt_beta_api(op text, arg jsonb default '{}') returns jsonb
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
   if not exists(select from activity where person=u and day=(now() at time zone 'Asia/Seoul')::date) then
    insert into activity values((now() at time zone 'Asia/Seoul')::date,u) on conflict do nothing;
   end if;
  return jsonb_build_object('active',u,'admin',exists(select from admins where id=u),
   'users',coalesce((select jsonb_agg(to_jsonb(p)) from people p where p.id=u or exists(select from rooms where u=any(members) and p.id=any(members))),'[]'),
   'trips',coalesce((select jsonb_agg(doc||jsonb_build_object('id',id,'members',members,'rev',rev,
    'code',case when owner_id=u and expires>now() then code end,'until',extract(epoch from expires)*1000)) from rooms where u=any(members)),'[]'),
   'plans',coalesce((select jsonb_agg(p.doc||jsonb_build_object('pid',p.id,'publisher',p.author_id,'author',x.name) order by created desc) from plans p join people x on x.id=p.author_id where not exists(select from hidden h where h.id=p.id)),'[]'));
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
   if op='edit' and not d ? 'tags' then d:=d||jsonb_build_object('tags',coalesce(r.doc->'tags','[]')); end if;
   if d ? 'tags' then
    if jsonb_typeof(d->'tags')<>'array' or jsonb_array_length(d->'tags')>20
      or exists(select from jsonb_array_elements(d->'tags') t where jsonb_typeof(t)<>'string' or length(t::text)>42)
      then raise exception 'invalid tags'; end if;
   end if;
   for i in 0..5 loop
    a:=d->'lists'->i;
    if jsonb_typeof(a)<>'array' or jsonb_array_length(a)>1000 then raise exception 'invalid list'; end if;
    for item in select value from jsonb_array_elements(a) loop
     if (jsonb_typeof(item->'name')='string' and jsonb_typeof(item->'day')='number'
      and (item->>'day')::int between 0 and (d->>'days')::int-1) is not true
      or exists(select from jsonb_each(item) k where k.key in ('note','img','time','place','sid','anchor','scope','kind','gid') and jsonb_typeof(k.value)<>'string')
      or (item ? 'scope' and item->>'scope' not in ('trip','day','stop'))
      or length(item->>'gid')>512 or (item ? 'gid' and item->>'gid' !~ '^[a-zA-Z0-9_-]+$')
      or (item ? 'sid' and item->>'sid' !~ '^[a-zA-Z0-9_-]{1,80}$')
      or (item ? 'anchor' and item->>'anchor' !~ '^[a-zA-Z0-9_-]{1,80}$')
      or (item ? 'img' and item->>'img' !~ '^[a-z0-9]{1,24}$')
      or (i=5 and (jsonb_typeof(item->'amount')='number' and jsonb_typeof(item->'rate')='number') is not true)
      then raise exception 'invalid row'; end if;
    end loop;
   end loop;
   if exists(select 1 from jsonb_array_elements(d->'lists'->0) x where x ? 'sid' group by x->>'sid' having count(*)>1)
     or exists(select 1 from jsonb_array_elements(d->'lists'->0) x where x->>'scope'='stop'
       and not exists(select 1 from jsonb_array_elements(d->'lists'->0) y where not y ? 'scope' and y->>'sid'=x->>'anchor' and y->>'day'=x->>'day'))
     then raise exception 'invalid candidate'; end if;
   select jsonb_object_agg(key,value) into d from jsonb_each(d) where key in ('name','city','cover','currency','start','days','budget','rate','lists','tags');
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
   if exists(select from restricted where id=u) then raise exception 'restricted';end if;
   if jsonb_typeof(arg->'name') is distinct from 'string' or length(arg->>'name') not between 1 and 100 then raise exception 'invalid title'; end if;
   for i in 0..3 loop
    clean:='[]';
    for item in select value from jsonb_array_elements(r.doc->'lists'->i) loop
     clean:=clean||jsonb_build_array((select jsonb_object_agg(key,value) from jsonb_each(item) where key in ('name','day','note','time','img','place','sid','anchor','scope','kind','gid')));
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

