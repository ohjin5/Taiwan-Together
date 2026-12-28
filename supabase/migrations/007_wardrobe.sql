-- Store outfits by trip-relative day. Personal saved looks never go into shared templates.
create table tt_beta.outfits (
 room_id uuid references tt_beta.rooms on delete cascade,
 wearer uuid references tt_beta.people on delete cascade,
 day_no int check(day_no between 0 and 364),
 items jsonb not null,
 confirmed boolean not null,
 memo text not null check(length(memo)<=160),
 revision uuid not null default gen_random_uuid(),
 primary key(room_id,wearer,day_no)
);
create index outfits_wearer on tt_beta.outfits(wearer);
create table tt_beta.closet (
 id uuid primary key default gen_random_uuid(),
 wearer uuid not null references tt_beta.people on delete cascade,
 label text not null check(length(trim(label)) between 1 and 32),
 items jsonb not null,
 created timestamptz not null default now()
);
create index closet_wearer on tt_beta.closet(wearer,created desc);
alter table tt_beta.outfits enable row level security;
alter table tt_beta.closet enable row level security;
revoke all on tt_beta.outfits,tt_beta.closet from public,anon,authenticated;

create function public.tt_wardrobe(rid uuid,op text,arg jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,tt_beta as $$
declare
 u uuid:=auth.uid(); m uuid[]; days int; d int; part jsonb; clothes jsonb:=arg->'items';
 limits int[]:=array[6,4,5,3,4,5,4,4]; old_rev uuid;
begin
 select members,(doc->>'days')::int into m,days from rooms where id=rid and u=any(members) for share;
 if not found or u is null or arg ? 'wearer' then raise exception 'denied'; end if;
 if op in ('save','keep') then
  if jsonb_typeof(clothes) is distinct from 'array' or jsonb_array_length(clothes)<>8 or octet_length(clothes::text)>1200 then raise exception 'invalid outfit'; end if;
  for i in 1..8 loop
   part:=clothes->(i-1);
   if (jsonb_typeof(part->'type')='number' and part->>'type' ~ '^[0-9]$'
     and (part->>'type')::int<limits[i] and part->>'color' ~ '^#[A-Fa-f0-9]{6}$'
     and part-'type'-'color'='{}'::jsonb) is not true then raise exception 'invalid part'; end if;
  end loop;
 end if;
 if op in ('save','clear') then
  d:=(arg->>'day')::int;
  if d is null or d<0 or d>=days then raise exception 'invalid day'; end if;
  select revision into old_rev from outfits where room_id=rid and wearer=u and day_no=d for update;
  if old_rev is distinct from (arg->>'revision')::uuid then raise exception 'conflict'; end if;
  if op='clear' then delete from outfits where room_id=rid and wearer=u and day_no=d;
  elsif old_rev is null then
   insert into outfits(room_id,wearer,day_no,items,confirmed,memo) values(rid,u,d,clothes,(arg->>'confirmed')::boolean,coalesce(arg->>'memo',''));
  else
   update outfits set items=clothes,confirmed=(arg->>'confirmed')::boolean,memo=coalesce(arg->>'memo',''),revision=gen_random_uuid()
   where room_id=rid and wearer=u and day_no=d;
  end if;
 elsif op='keep' then
  if (select count(*) from closet where wearer=u)>=50 then raise exception 'closet full'; end if;
  insert into closet(wearer,label,items) values(u,arg->>'label',clothes);
 elsif op='forget' then delete from closet where wearer=u and id=(arg->>'id')::uuid;
 elsif op is distinct from 'list' then raise exception 'invalid operation'; end if;
 return jsonb_build_object(
 'outfits',coalesce((select jsonb_agg(to_jsonb(o)-'room_id') from outfits o where room_id=rid and wearer=any(m) and day_no<days),'[]'::jsonb),
 'closet',coalesce((select jsonb_agg(to_jsonb(c)-'wearer' order by created desc) from closet c where wearer=u),'[]'::jsonb));
end $$;
revoke all on function public.tt_wardrobe(uuid,text,jsonb) from public,anon;
grant execute on function public.tt_wardrobe(uuid,text,jsonb) to authenticated;
