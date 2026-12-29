-- Document names never appear in Storage paths. No access for anonymous visitors.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('tt-documents','tt-documents',false,10485760,array['image/png','image/jpeg','image/webp','application/pdf']);
create table tt_beta.documents(
 path text primary key, rid uuid not null, uploader uuid not null references tt_beta.people on delete cascade,
 title text not null check(length(trim(title)) between 1 and 100),
 category text not null check(category in ('교통','숙소','입장권','예약','기타')),
 day_no int check(day_no between 0 and 364), shared boolean not null default false,
 created timestamptz not null default now());
create index documents_room on tt_beta.documents(rid);
create index documents_owner on tt_beta.documents(uploader);
alter table tt_beta.documents enable row level security;
revoke all on tt_beta.documents from public,anon,authenticated;

create function tt_beta.document_access(key_path text,writing boolean) returns boolean
language sql stable security definer set search_path=pg_catalog,tt_beta as $$
 select auth.uid() is not null and case when writing then
   split_part(key_path,'/',1)=auth.uid()::text and key_path ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}/[a-f0-9-]{36}[.](png|jpg|webp|pdf)$'
   and exists(select from rooms where id::text=split_part(key_path,'/',2) and auth.uid()=any(members))
 else exists(select from documents d join rooms r on r.id=d.rid where d.path=key_path and d.shared and auth.uid()=any(r.members) and d.uploader=any(r.members)) end
$$;
revoke all on function tt_beta.document_access(text,boolean) from public,anon;
grant execute on function tt_beta.document_access(text,boolean) to authenticated;
create policy tt_doc_insert on storage.objects for insert to authenticated with check(
bucket_id='tt-documents' and tt_beta.document_access(name,true));
create policy tt_doc_read on storage.objects for select to authenticated using(
bucket_id='tt-documents' and (owner_id=(select auth.uid())::text or tt_beta.document_access(name,false)));
create policy tt_doc_remove on storage.objects for delete to authenticated using(
bucket_id='tt-documents' and owner_id=(select auth.uid())::text);

create function public.tt_documents(op text,arg jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,tt_beta as $$
declare u uuid:=auth.uid(); room uuid:=(arg->>'room')::uuid; k text:=arg->>'path'; n int:=(arg->>'day')::int; days int;
begin
 if u is null then raise exception 'denied';end if;
 if room is not null then
  select (doc->>'days')::int into days from rooms where id=room and u=any(members);
  if not found then raise exception 'denied';end if;
 end if;
 if op in ('add','edit') then
  if room is null or n>=days or not tt_beta.document_access(k,true) or split_part(k,'/',2)<>room::text
   or not exists(select from storage.objects where bucket_id='tt-documents' and name=k and owner_id=u::text)
  then raise exception 'denied';end if;
  if op='add' then
   insert into documents(path,rid,uploader,title,category,day_no) values(k,room,u,trim(arg->>'title'),arg->>'category',n);
  else
   update documents set title=trim(arg->>'title'),category=arg->>'category',day_no=n,shared=coalesce((arg->>'shared')::boolean,false)
   where path=k and rid=room and uploader=u;
   if not found then raise exception 'denied';end if;
  end if;
 elsif op='remove' then
  if exists(select from storage.objects where bucket_id='tt-documents' and name=k) then raise exception 'remove object first';end if;
  delete from documents where path=k and uploader=u;
 elsif op is distinct from 'list' then raise exception 'invalid action';end if;
 return coalesce((select jsonb_agg(to_jsonb(d) order by d.created desc) from documents d
 where (room is null and d.uploader=u) or (room=d.rid and (d.uploader=u or tt_beta.document_access(d.path,false)))),'[]'::jsonb);
end $$;
revoke all on function public.tt_documents(text,jsonb) from public,anon;
grant execute on function public.tt_documents(text,jsonb) to authenticated;

-- A departing uploader's documents must not become shared again on rejoining.
create function tt_beta.unshare_docs() returns trigger language plpgsql security definer set search_path=pg_catalog,tt_beta as $$
begin
 if tg_op='DELETE' then update documents set shared=false where rid=old.id and shared;
 else update documents set shared=false where rid=old.id and shared and not uploader=any(new.members); end if;
 return null;
end $$;
create trigger tt_doc_departure after update of members or delete on tt_beta.rooms for each row execute function tt_beta.unshare_docs();
