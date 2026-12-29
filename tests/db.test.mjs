import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
test("A/B share, C isolated, invite consumed, protected personal writes and optimistic locking", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create schema auth;create schema storage;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select current_setting('app.uid')::uuid $$;
create table storage.objects(name text,bucket_id text,owner_id text);
create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
alter table storage.objects enable row level security;
grant usage on schema storage,auth to authenticated;
grant select,insert,delete on storage.objects to authenticated;
create publication supabase_realtime;`);
    for (const file of ["migrations/001_trip.sql", "seed.sql"])
      await db.exec(readFileSync("supabase/" + file, "utf8"));
    const ids = (
      await db.query(
        "insert into auth.users select gen_random_uuid() from generate_series(1,3) returning id",
      )
    ).rows;
    const login = (i) =>
      db.exec("set role authenticated;set app.uid='" + ids[i].id + "'");
    const q = async (sql, ...args) =>
      (await db.query("select " + sql + " as v", args)).rows[0].v;
    await login(0);
    const t = await q("enter_trip('A',0)");
    const proof = t + "/" + ids[0].id + "/private-file";
    await db.query("insert into storage.objects values($1,'trip-private',$2)", [
      proof,
      ids[0].id,
    ]);
    const files = () => q("(select count(*)::integer from storage.objects)");
    assert.equal(await files(), 1);
    const prior = await q("issue_invite($1)", t);
    const token = await q("issue_invite($1)", t);
    assert.notEqual(token, prior);
    const read = () => q("read_trip($1)", t);
    const save = (v, c) => q("save_trip($1,$2,$3)", t, v, JSON.stringify(c));
    const a = (await read()).db;
    assert.equal(a.foods.length, 26);
    a.expenses.push({
      id: "test1",
      name: "test",
      amount: 500,
      currency: "KRW",
      rate: 1,
      payer: "",
      share: 50,
      mode: "%",
      pre: false,
      time: "",
      category: "식비",
    });
    await save(0, [
      { kind: "checklist_items", row: { ...a.checklist_items[0], owner: "a" } },
      {
        kind: "daily_outfits",
        row: {
          id: "a_0",
          user: "a",
          day: 0,
          items: Array(6).fill({ type: 0, color: "#ffffff" }),
        },
      },
    ]);
    await login(1);
    assert.equal(await q("enter_trip('B',1,$1)", prior), null);
    assert.equal(await q("enter_trip('B',1,$1)", token), t);
    const b = await read();
    assert.equal(b.people.length, 2);
    assert.equal(await files(), 1);
    await assert.rejects(
      db.query("insert into storage.objects values($1,'trip-private',$2)", [
        proof,
        ids[1].id,
      ]),
    );
    assert.equal(b.db.checklist_items[0].owner, "a");
    for (const kind of ["checklist_items", "daily_outfits"])
      await assert.rejects(
        save(b.rev, [{ kind, row: b.db[kind][0], del: true }]),
        /본인/,
      );
    await save(b.rev, [
      { kind: "expenses", row: { ...a.expenses[0], payer: "b" } },
    ]);
    await login(0);
    assert.equal((await read()).db.expenses[0].payer, "b");
    await assert.rejects(
      save(b.rev, [{ kind: "expenses", row: a.expenses[0] }]),
      /변경/,
    );
    const current = await read();
    const operations = [
      "daily_dress_codes",
      "trip_settings",
      "itinerary_items",
      "checklist_items",
      "bookings",
      "expenses",
    ].map((kind) => ({ kind, row: current.db[kind][0] }));
    operations.push(
      { kind: "favorites", row: { id: "a_f1", food: "f1", user: "a" } },
      {
        kind: "food_logs",
        row: { id: "a_f1", user: "a", food: "f1", done: true },
      },
      { kind: "itinerary_visits", row: { id: "i0_0", item: "i0_0", by: "a" } },
    );
    await save(current.rev, operations);
    const v = (await read()).rev;
    assert.equal(v, current.rev + 1);
    await assert.rejects(
      save(v, [{ kind: "expenses", row: { ...a.expenses[0], share: -1 } }]),
    );
    await assert.rejects(
      save(v, [
        { kind: "trip_settings", row: { id: "settings", rate: 0, budget: 1 } },
      ]),
    );
    await assert.rejects(
      save(v, [
        { kind: "bookings", row: { ...a.bookings[0], file: "other/private" } },
      ]),
    );
    await assert.rejects(
      save(v, [
        { kind: "expenses", row: { ...a.expenses[0], payer: "b" } },
        { kind: "bookings", row: { id: "b0", name: "" } },
      ]),
    );
    assert.equal((await read()).rev, v);
    await login(2);
    assert.equal(await files(), 0);
    await assert.rejects(
      db.query("insert into storage.objects values($1,'trip-private',$2)", [
        t + "/" + ids[2].id + "/test",
        ids[2].id,
      ]),
    );
    await assert.rejects(q("issue_invite($1)", t));
    assert.equal(await q("enter_trip('C',2,$1)", token), null);
    await assert.rejects(read(), /권한/);
    await assert.rejects(save(3, []), /접근/);
    assert.equal(await q("(select count(*)::int from public.expenses)"), 0);
    await assert.rejects(
      db.exec("delete from public.bookings"),
      /permission denied/,
    );
  } finally {
    await db.close();
  }
});
