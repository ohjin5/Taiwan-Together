import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
test("private by default, explicit sharing, owner-only delete, departure and orphan cleanup", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated; create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select current_setting('app.uid')::uuid $$;
create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text,owner_id text);alter table storage.objects enable row level security;
grant usage on schema storage,auth to authenticated;grant select,insert,delete on storage.objects to authenticated;`);
    for (const f of ["002_beta", "013_documents"])
      await db.exec(readFileSync("supabase/migrations/" + f + ".sql", "utf8"));
    const q = async (s, args = []) => (await db.query(s, args)).rows;
    const [a, b, c] = (
      await q(
        "insert into auth.users select gen_random_uuid() from generate_series(1,3) returning id",
      )
    ).map((x) => x.id);
    await q("insert into tt_beta.people select id,'user',0 from auth.users");
    const room = (
      await q(
        "insert into tt_beta.rooms(id,owner_id,members,doc) values (gen_random_uuid(),$1,array[$1,$2]::uuid[],'{\"days\":3}') returning id",
        [a, b],
      )
    )[0].id;
    const path = b + "/" + room + "/" + c + ".pdf";
    const login = (id) =>
      db.exec("set role authenticated;set app.uid='" + id + "'");
    const call = async (op, extra = {}) =>
      (
        await q("select tt_documents($1,$2) as r", [
          op,
          JSON.stringify({
            room,
            path,
            title: "ticket",
            category: "교통",
            ...extra,
          }),
        ])
      )[0].r;
    const read = async () => (await q("select * from storage.objects")).length;
    const upload = () =>
      q("insert into storage.objects values ('tt-documents',$1,$2)", [path, b]);
    await login(c);
    await assert.rejects(upload());
    await assert.rejects(call("list"));
    await login(b);
    await upload();
    assert.equal((await call("add"))[0].shared, false);
    await login(a);
    assert.equal(await read(), 0);
    assert.equal((await call("list")).length, 0);
    await assert.rejects(call("edit", { shared: true }));
    await login(b);
    await call("edit", { shared: true });
    await login(c);
    assert.equal(await read(), 0);
    await login(a);
    assert.equal(await read(), 1);
    await q("delete from storage.objects");
    assert.equal(await read(), 1);
    await db.exec(
      "reset role;update tt_beta.rooms set members=array[owner_id]",
    );
    await login(a);
    assert.equal(await read(), 0);
    await login(b);
    assert.equal((await call("list", { room: null }))[0].shared, false);
    await q("delete from storage.objects");
    assert.equal((await call("remove", { room: null })).length, 0);
  } finally {
    await db.close();
  }
});
