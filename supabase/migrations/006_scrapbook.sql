-- Private room data; only the RPC below can read or write it.
create table tt_beta.scraps(
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references tt_beta.rooms on delete cascade,
 writer uuid not null references tt_beta.people on delete cascade,
 title text not null check(length(trim(title)) between 1 and 100),
 kind text not null check(length(kind) between 1 and 30),
 place text not null check(length(place)<=400),
 memo text not null check(length(memo)<=2000),
 links text[] not null check(cardinality(links)<=10),
 created timestamptz not null default now()
);
create table tt_beta.hearts(
 scrap_id uuid references tt_beta.scraps on delete cascade,
 writer uuid references tt_beta.people on delete cascade,
 primary key(scrap_id,writer)
);
create table tt_beta.replies(
 id uuid primary key default gen_random_uuid(),
 scrap_id uuid not null references tt_beta.scraps on delete cascade,
 writer uuid not null references tt_beta.people on delete cascade,
 body text not null check(length(trim(body)) between 1 and 500),
 created timestamptz not null default now()
);
create index scraps_room on tt_beta.scraps(room_id,created desc);
create index scraps_writer on tt_beta.scraps(writer);
create index hearts_writer on tt_beta.hearts(writer);
create index replies_scrap on tt_beta.replies(scrap_id,created);
create index replies_writer on tt_beta.replies(writer);
alter table tt_beta.scraps enable row level security;
alter table tt_beta.hearts enable row level security;
alter table tt_beta.replies enable row level security;
revoke all on tt_beta.scraps,tt_beta.hearts,tt_beta.replies from public,anon,authenticated;
create function public.tt_scrapbook(rid uuid,op text,arg jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,tt_beta as $$
declare u uuid:=auth.uid(); owner_uid uuid; sid uuid:=(arg->>'id')::uuid; author uuid; urls text[];
begin
 select owner_id into owner_uid from rooms where id=rid and u=any(members) for share;
 if not found or u is null then raise exception 'denied'; end if;
 if op not in ('list','add') then
   select writer into author from scraps where room_id=rid and id=sid for update;
   if not found then raise exception 'missing'; end if;
 end if;
 if op in ('add','edit') then
   urls:=array(select jsonb_array_elements_text(arg->'links'));
   if exists(select from unnest(urls) url where url is null or url !~ '^https://[^[:space:]]+$' or length(url)>3000) then raise exception 'invalid link'; end if;
   if op='add' then
    insert into scraps(room_id,writer,title,kind,place,memo,links) values(rid,u,arg->>'title',arg->>'kind',arg->>'place',arg->>'memo',urls);
   elsif author=u then
    update scraps set title=arg->>'title',kind=arg->>'kind',place=arg->>'place',memo=arg->>'memo',links=urls where id=sid;
   else raise exception 'denied'; end if;
 elsif op='delete' and u in (author,owner_uid) then delete from scraps where id=sid;
 elsif op='like' then insert into hearts values(sid,u) on conflict do nothing;
 elsif op='unlike' then delete from hearts where scrap_id=sid and writer=u;
 elsif op='reply' then insert into replies(scrap_id,writer,body) values(sid,u,arg->>'body');
 elsif op='erase' then delete from replies where id=(arg->>'reply')::uuid and scrap_id=sid and u in (writer,owner_uid);
 elsif op<>'list' then raise exception 'denied'; end if;
 return coalesce((select jsonb_agg(to_jsonb(s)||jsonb_build_object(
 'name',p.name,'animal',p.animal,'likes',(select count(*) from hearts where scrap_id=s.id),
 'liked',exists(select from hearts where scrap_id=s.id and writer=u),
 'comments',coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object('name',a.name) order by c.created)
 from replies c join people a on a.id=c.writer where c.scrap_id=s.id),'[]'::jsonb))
 order by s.created desc) from scraps s join people p on p.id=s.writer where s.room_id=rid),'[]'::jsonb);
end $$;
revoke all on function public.tt_scrapbook(uuid,text,jsonb) from public,anon;
grant execute on function public.tt_scrapbook(uuid,text,jsonb) to authenticated;
