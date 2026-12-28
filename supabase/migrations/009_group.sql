create table tt_beta.ballots(
 rid uuid references tt_beta.rooms on delete cascade,
 sid text, voter uuid references tt_beta.people on delete cascade,
 primary key(rid,sid,voter)
);
create index ballot_voter on tt_beta.ballots(voter);
create table tt_beta.receipts(
 id uuid primary key default gen_random_uuid(),rid uuid not null references tt_beta.rooms on delete cascade,
 sender uuid not null, recipient uuid not null, amount bigint not null check(amount between 1 and 1000000000000000),
 created timestamptz not null default now(),check(sender<>recipient)
);
create index receipts_room on tt_beta.receipts(rid);
create table tt_beta.inbox(
 id uuid primary key default gen_random_uuid(),rid uuid not null references tt_beta.rooms on delete cascade,
 target uuid not null references tt_beta.people on delete cascade, body text not null,tab int not null,
 seen boolean not null default false,created timestamptz not null default now()
);
create index inbox_recipient on tt_beta.inbox(target,created desc);
create index inbox_room on tt_beta.inbox(rid);
alter table tt_beta.ballots enable row level security;
alter table tt_beta.receipts enable row level security;
alter table tt_beta.inbox enable row level security;
revoke all on tt_beta.ballots,tt_beta.receipts,tt_beta.inbox from public,anon,authenticated;

create function tt_beta.announce(room uuid,who uuid,detail text,page int) returns void
language sql set search_path=pg_catalog,tt_beta as $$
 insert into inbox(rid,target,body,tab)
 select r.id,m,left(p.name,30)||' · '||left(detail,140),page from rooms r cross join lateral unnest(r.members) m
 join people p on p.id=who where r.id=room and m<>who
$$;

create function tt_beta.room_activity() returns trigger language plpgsql
security definer set search_path=pg_catalog,tt_beta as $$
declare e jsonb; ids text[]; before_list jsonb:='[]'; u uuid:=auth.uid();
begin
 if tg_op='UPDATE' then
  before_list:=old.doc->'lists'->5;
  if old.members<>new.members then
   delete from ballots where rid=new.id and not voter=any(new.members);
   delete from inbox where rid=new.id and not target=any(new.members);
   perform announce(new.id,u,case when cardinality(new.members)>cardinality(old.members) then '여행에 참여했어요' else '동행자 목록이 바뀌었어요' end,6);
  end if;
  if old.doc->'lists'->0<>new.doc->'lists'->0 then
   delete from ballots b where b.rid=new.id and not exists(
    select 1 from jsonb_array_elements(new.doc->'lists'->0) a join jsonb_array_elements(old.doc->'lists'->0) z
     on a->>'sid'=z->>'sid' where a ? 'scope' and z ? 'scope' and a->>'sid'=b.sid
     and a->>'name'=z->>'name' and a->>'place' is not distinct from z->>'place');
   perform announce(new.id,u,'일정 또는 후보 장소를 변경했어요',0);
  end if;
 end if;
 if before_list<>new.doc->'lists'->5 then
  for e in select value from jsonb_array_elements(new.doc->'lists'->5) loop
   if before_list @> jsonb_build_array(e) and exists(select from jsonb_array_elements(before_list) x where x=e) then continue; end if;
   if not e ? 'payer' then continue; end if;
   ids:=array(select jsonb_array_elements_text(e->'split'));
   if (e->>'payer'=any(new.members::text[]) and jsonb_typeof(e->'payer')='string'
     and cardinality(ids) between 1 and 10 and ids <@ new.members::text[]
     and cardinality(ids)=(select count(distinct v) from unnest(ids) v)
     and e->>'currency' ~ '^[A-Z]{3}$' and jsonb_typeof(e->'currency')='string'
     and (e->>'amount')::numeric>0 and (e->>'rate')::numeric>0
     and round((e->>'amount')::numeric*(e->>'rate')::numeric) between 1 and 1000000000000
     and (e->>'currency'<>'KRW' or (e->>'rate')::numeric=1)) is not true then raise exception 'invalid expense'; end if;
   if e ? 'shares' then
    if jsonb_typeof(e->'shares')<>'array' or jsonb_array_length(e->'shares')<>cardinality(ids)
      or exists(select from jsonb_array_elements(e->'shares') x where jsonb_typeof(x)<>'number' or x::text !~ '^[0-9]+$')
      or (select sum(x::numeric) from jsonb_array_elements_text(e->'shares') x)<>round((e->>'amount')::numeric*(e->>'rate')::numeric)
     then raise exception 'invalid shares'; end if;
   end if;
  end loop;
  perform announce(new.id,u,'가계부 지출을 변경했어요',5);
 end if;
 return new;
end $$;
create trigger tt_activity after insert or update on tt_beta.rooms for each row execute function tt_beta.room_activity();

create function public.tt_group(op text,arg jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,tt_beta as $$
declare u uuid:=auth.uid(); room uuid:=(arg->>'room')::uuid; r rooms; candidate text; other uuid;
begin
 if u is null then raise exception 'denied';end if;
 if op='read' then
  update inbox set seen=true where target=u and id in (select value::uuid from jsonb_array_elements_text(arg->'ids'));
 elsif op in ('vote','unvote','receive','undo') then
  select * into r from rooms where id=room and u=any(members) for update;
  if not found then raise exception 'denied';end if;
  if (arg->>'rev')::int is distinct from r.rev then raise exception 'conflict';end if;
  if op in ('vote','unvote') then
   select x->>'name' into candidate from jsonb_array_elements(r.doc->'lists'->0) x where x ? 'scope' and x->>'sid'=arg->>'sid';
   if not found then raise exception 'invalid candidate';end if;
   if op='vote' then
    insert into ballots values(room,arg->>'sid',u) on conflict do nothing;
    if found then perform announce(room,u,'후보에 투표했어요 · '||candidate,9);end if;
   else delete from ballots where rid=room and sid=arg->>'sid' and voter=u;end if;
  else
   if op='receive' then
    other:=(arg->>'sender')::uuid;
    if not other=any(r.members) then raise exception 'denied';end if;
    insert into receipts(rid,sender,recipient,amount) values(room,other,u,(arg->>'amount')::bigint);
    perform announce(room,u,'입금을 확인했어요 · '||(arg->>'amount')||'원',5);
   else
    delete from receipts where rid=room and id=(arg->>'id')::uuid and recipient=u;
    if not found then raise exception 'denied';end if;
    perform announce(room,u,'입금 확인을 취소했어요',5);
   end if;
   update rooms set rev=rev+1 where id=room;
  end if;
 elsif op is distinct from 'list' then raise exception 'invalid operation'; end if;
 return jsonb_build_object(
 'votes',coalesce((select jsonb_agg(to_jsonb(b)) from ballots b join rooms r1 on r1.id=b.rid where u=any(r1.members)),'[]'::jsonb),
 'receipts',coalesce((select jsonb_agg(to_jsonb(t) order by t.created desc) from receipts t join rooms r1 on r1.id=t.rid where u=any(r1.members)),'[]'::jsonb),
 'notes',coalesce((select jsonb_agg(to_jsonb(n) order by n.created desc) from (select i.* from inbox i join rooms r1 on r1.id=i.rid where i.target=u and u=any(r1.members) order by i.created desc limit 100)n),'[]'::jsonb));
end $$;
revoke all on function public.tt_group(text,jsonb) from public,anon;
grant execute on function public.tt_group(text,jsonb) to authenticated;
