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
      or (item ? 'stay' and (jsonb_typeof(item->'stay')<>'number' or item->>'stay' !~ '^[0-9]{1,3}$' or (item->>'stay')::int>720))
      or (item ? 'fixed' and jsonb_typeof(item->'fixed')<>'boolean')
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
   if jsonb_typeof(arg->'selected') is distinct from 'array' then raise exception 'select places';end if;
   select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('name',x->'name','day',x->'day','time',x->'time','place',x->'place','kind',x->'kind','img',x->'img','stay',x->'stay')) order by n)
   into clean from jsonb_array_elements(r.doc->'lists'->0) with ordinality t(x,n)
   where (arg->'selected') @> jsonb_build_array(n-1) and not x?'scope' and coalesce(x->>'kind','')<>'숙소'
   and coalesce(x->>'img','') not in ('flight','airport','hotel','taoyuan')
   and concat_ws(' ',x->>'name',x->>'place') !~* '(공항|항공|비행기|숙소|호텔|체크인|체크아웃|예약번호|탑승권|airport|hotel|flight|[a-z]{2}[- ]?[0-9]{3,4})';
   if clean is null then raise exception 'select places';end if;
   insert into plans(author_id,doc) values(u,jsonb_build_object('name',arg->>'name','city',r.doc->'city','currency',r.doc->'currency','cover',r.doc->'cover','days',r.doc->'days','lists',jsonb_build_array(clean,'[]'::jsonb,'[]'::jsonb,'[]'::jsonb)));
  else raise exception 'invalid action'; end if;
 end if;
 return '{}';
end $$;
revoke all on function public.tt_beta_api(text,jsonb) from public,anon;
grant execute on function public.tt_beta_api(text,jsonb) to authenticated;


-- Refresh only the old shared sample, never a member's existing room.
do $$begin
 if to_regclass('private.template') is not null then
 update private.template set body=body||'{"itinerary_items": [{"day": 0, "order": 0, "time": "10:00", "name": "타이베이 메인역", "img": "train", "desc": "도착 시간에 맞춰 시작하세요", "duration": 30, "move": "", "food": "", "place": "25.0478,121.5170", "kind": "교통", "id": "i0_0", "reserved": false}, {"day": 0, "order": 1, "time": "11:30", "name": "디화제", "img": "street", "desc": "찻집과 오래된 상점 둘러보기", "duration": 90, "move": "", "food": "", "place": "25.0557,121.5101", "kind": "쇼핑", "id": "i0_1", "reserved": false}, {"day": 0, "order": 2, "time": "14:00", "name": "다다오청 부두", "img": "sky", "desc": "강변 산책", "duration": 60, "move": "", "food": "", "place": "25.0566,121.5075", "kind": "자연", "id": "i0_2", "reserved": false}, {"day": 0, "order": 3, "time": "16:00", "name": "시먼딩", "img": "night", "desc": "보행자 거리 구경", "duration": 90, "move": "", "food": "", "place": "25.0422,121.5077", "kind": "쇼핑", "id": "i0_3", "reserved": false}, {"day": 0, "order": 4, "time": "18:30", "name": "닝샤 야시장", "img": "market", "desc": "여러 음식을 조금씩 나눠 먹기", "duration": 90, "move": "", "food": "", "place": "25.0564,121.5154", "kind": "맛집", "id": "i0_4", "reserved": false}, {"day": 1, "order": 0, "time": "09:30", "name": "중정기념당", "img": "square", "desc": "광장과 정원 산책", "duration": 75, "move": "", "food": "", "place": "25.0346,121.5218", "kind": "관광", "id": "i1_0", "reserved": false}, {"day": 1, "order": 1, "time": "11:30", "name": "융캉제", "img": "noodle", "desc": "점심과 골목 탐방", "duration": 90, "move": "", "food": "", "place": "25.0319,121.5298", "kind": "맛집", "id": "i1_1", "reserved": false}, {"day": 1, "order": 2, "time": "14:00", "name": "다안 삼림공원", "img": "sky", "desc": "그늘에서 쉬어 가기", "duration": 60, "move": "", "food": "", "place": "25.0295,121.5355", "kind": "자연", "id": "i1_2", "reserved": false}, {"day": 1, "order": 3, "time": "16:00", "name": "타이베이 101", "img": "city", "desc": "전망대 방문은 선택", "duration": 90, "move": "", "food": "", "place": "25.03397,121.56447", "kind": "관광", "id": "i1_3", "reserved": false}, {"day": 1, "order": 4, "time": "18:30", "name": "라오허제 야시장", "img": "market", "desc": "시장 입구부터 먹거리 탐방", "duration": 90, "move": "", "food": "", "place": "25.0507,121.5772", "kind": "맛집", "id": "i1_4", "reserved": false}, {"day": 2, "order": 0, "time": "09:30", "name": "루이팡역", "img": "train2", "desc": "근교 이동의 출발점", "duration": 30, "move": "", "food": "", "place": "25.1088,121.8059", "kind": "교통", "id": "i2_0", "reserved": false}, {"day": 2, "order": 1, "time": "11:00", "name": "스펀 폭포", "img": "falls", "desc": "폭포 전망 산책로", "duration": 60, "move": "", "food": "", "place": "25.0496,121.7876", "kind": "자연", "id": "i2_1", "reserved": false}, {"day": 2, "order": 2, "time": "13:00", "name": "스펀 라오제", "img": "train2", "desc": "철길 주변 상점과 간식", "duration": 75, "move": "", "food": "", "place": "25.0420,121.7754", "kind": "관광", "id": "i2_2", "reserved": false}, {"day": 2, "order": 3, "time": "16:00", "name": "지우펀 라오제", "img": "jiufen", "desc": "계단길과 홍등 거리 산책", "duration": 120, "move": "", "food": "", "place": "25.1095,121.8453", "kind": "관광", "id": "i2_3", "reserved": false}, {"day": 3, "order": 0, "time": "09:30", "name": "화산 1914 문화창의산업원구", "img": "street", "desc": "전시와 디자인 상점", "duration": 90, "move": "", "food": "", "place": "25.0441,121.5294", "kind": "관광", "id": "i3_0", "reserved": false}, {"day": 3, "order": 1, "time": "11:30", "name": "선다오쓰역", "img": "train", "desc": "주변에서 가볍게 점심", "duration": 60, "move": "", "food": "", "place": "25.0448,121.5231", "kind": "교통", "id": "i3_1", "reserved": false}, {"day": 3, "order": 2, "time": "13:00", "name": "타이베이 현대미술관", "img": "square", "desc": "전시 일정 확인 후 방문", "duration": 75, "move": "", "food": "", "place": "25.0507,121.5189", "kind": "관광", "id": "i3_2", "reserved": false}, {"day": 3, "order": 3, "time": "15:00", "name": "중산 상권", "img": "cake", "desc": "카페와 기념품 쇼핑", "duration": 60, "move": "", "food": "", "place": "25.0524,121.5202", "kind": "쇼핑", "id": "i3_3", "reserved": false}], "bookings": [{"id": "b0", "name": "교통편", "status": "예약 필요", "time": "", "note": "", "link": ""}, {"id": "b1", "name": "체험", "status": "예약 필요", "time": "", "note": "", "link": ""}, {"id": "b2", "name": "숙소", "status": "예약 필요", "time": "", "note": "", "link": ""}], "expenses": [], "daily_dress_codes": [{"id": "0", "name": "도심 산책", "code": "모노톤 & 뉴트럴"}, {"id": "1", "name": "문화 탐방", "code": "핑크 & 블랙"}, {"id": "2", "name": "근교 나들이", "code": "베이지 & 브라운"}, {"id": "3", "name": "시장 구경", "code": "화이트 & 데님"}], "checklist_items": [{"id": "c0", "name": "여행 서류", "qty": 1, "category": "서류 · 예약", "order": 0, "done": false}, {"id": "c1", "name": "교통편", "qty": 1, "category": "서류 · 예약", "order": 1, "done": false}, {"id": "c2", "name": "숙소", "qty": 1, "category": "서류 · 예약", "order": 2, "done": false}, {"id": "c3", "name": "입국 절차", "qty": 1, "category": "서류 · 예약", "order": 3, "done": false}, {"id": "c4", "name": "여행자 보험", "qty": 1, "category": "서류 · 예약", "order": 4, "done": false}, {"id": "c5", "name": "통신 수단", "qty": 1, "category": "서류 · 예약", "order": 5, "done": false}, {"id": "c6", "name": "관람 예약", "qty": 1, "category": "서류 · 예약", "order": 6, "done": false}, {"id": "c7", "name": "교통 카드", "qty": 1, "category": "서류 · 예약", "order": 7, "done": false}, {"id": "c8", "name": "지도", "qty": 1, "category": "서류 · 예약", "order": 8, "done": false}, {"id": "c9", "name": "현금", "qty": 1, "category": "돈 · 카드", "order": 9, "done": false}, {"id": "c10", "name": "결제 카드", "qty": 1, "category": "돈 · 카드", "order": 10, "done": false}, {"id": "c11", "name": "동전 지갑", "qty": 1, "category": "돈 · 카드", "order": 11, "done": false}, {"id": "c12", "name": "충전기", "qty": 1, "category": "전자기기", "order": 12, "done": false}, {"id": "c13", "name": "보조 배터리", "qty": 1, "category": "전자기기", "order": 13, "done": false}, {"id": "c14", "name": "어댑터", "qty": 1, "category": "전자기기", "order": 14, "done": false}, {"id": "c15", "name": "편한 신발", "qty": 1, "category": "의류", "order": 15, "done": false}, {"id": "c16", "name": "겉옷", "qty": 1, "category": "의류", "order": 16, "done": false}, {"id": "c17", "name": "여벌 옷", "qty": 1, "category": "의류", "order": 17, "done": false}, {"id": "c18", "name": "우산", "qty": 1, "category": "생활용품", "order": 18, "done": false}, {"id": "c19", "name": "세면도구", "qty": 1, "category": "생활용품", "order": 19, "done": false}, {"id": "c20", "name": "상비약", "qty": 1, "category": "생활용품", "order": 20, "done": false}, {"id": "c21", "name": "물병", "qty": 1, "category": "생활용품", "order": 21, "done": false}]}'::jsonb where id and body->'itinerary_items' @> '[{"img":"flight"}]'::jsonb;
 end if;
end $$;
