-- Only overrides and progress are stored. Outfit rows remain the source of truth.
create table tt_beta.packing (
 room_id uuid references tt_beta.rooms on delete cascade,
 wearer uuid references tt_beta.people on delete cascade,
 item_key text check(length(item_key) between 1 and 100),
 quantity int check(quantity between 1 and 365),
 packed int not null default 0 check(packed between 0 and 365),
 primary key(room_id,wearer,item_key)
);
create index packing_wearer on tt_beta.packing(wearer);
alter table tt_beta.packing enable row level security;
revoke all on tt_beta.packing from anon,authenticated,public;
create function public.tt_packing(rid uuid,op text,arg jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,tt_beta as $$
declare u uuid:=auth.uid(); k text:=arg->>'key';
begin
 perform 1 from rooms where id=rid and u=any(members) for share;
 if not found or u is null or arg ? 'wearer' then raise exception 'denied'; end if;
 if op='set' then
  insert into packing(room_id,wearer,item_key,quantity,packed) values(rid,u,k,(arg->>'quantity')::int,(arg->>'packed')::int)
  on conflict(room_id,wearer,item_key) do update set quantity=excluded.quantity,packed=excluded.packed;
 elsif op='reset' then delete from packing where room_id=rid and wearer=u;
 elsif op is distinct from 'list' then raise exception 'invalid action'; end if;
 return coalesce((select jsonb_object_agg(item_key,jsonb_build_object('quantity',quantity,'packed',packed)) from packing where room_id=rid and wearer=u),'{}'::jsonb);
end $$;
revoke all on function public.tt_packing(uuid,text,jsonb) from public,anon;
grant execute on function public.tt_packing(uuid,text,jsonb) to authenticated;
