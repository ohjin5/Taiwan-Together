import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { initial } from "../lib/alpha.ts";
test("beta rooms and snapshots", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$ select current_setting('app.uid')::uuid $$;`);
    await db.exec(readFileSync("supabase/migrations/002_beta.sql", "utf8"));
    await db.exec(
      readFileSync("supabase/migrations/004_itinerary.sql", "utf8"),
    );
    const people = (
      await db.query(
        "insert into auth.users select gen_random_uuid() from generate_series(1,3) returning id",
      )
    ).rows;
    const login = (i) =>
      db.exec("set role authenticated;set app.uid='" + people[i].id + "'");
    const api = async (op, arg = {}) =>
      (
        await db.query("select public.tt_beta_api($1,$2) v", [
          op,
          JSON.stringify(arg),
        ])
      ).rows[0].v;
    for (let i = 2; i >= 0; i--) {
      await login(i);
      await api("profile", { name: "person" + i, animal: i });
    }
    const doc = initial("2026-12-28").trips[0],
      id = doc.id;
    doc.tags = ["커플", "미식"];
    doc.lists[0][0].sid = "first";
    const alt = {
      name: "후보",
      day: 0,
      scope: "stop",
      anchor: "first",
      gid: "example",
    };
    doc.lists[0].push(alt);
    await assert.rejects(
      api("create", {
        id,
        doc: {
          ...doc,
          lists: [[{ ...alt, anchor: "missing" }], [], [], [], [], []],
        },
      }),
    );
    doc.lists[4].push({ name: "SECRET", day: 0 });
    await api("create", { id, doc });
    await api("invite", { id, rev: 1 });
    const code = (await api("load")).trips[0].code;
    await login(1);
    assert.equal((await api("load")).trips.length, 0);
    await api("join", { code });
    assert.equal((await api("load")).trips[0].code, null);
    await assert.rejects(api("publish", { id, rev: 3, name: "bad" }));
    await api("edit", { id, doc, rev: 3 });
    await login(0);
    await assert.rejects(api("edit", { id, doc, rev: 3 }));
    await api("publish", { id, rev: 4, name: "shared" });
    await login(2);
    const state = await api("load");
    assert.equal(state.trips.length, 0);
    assert.equal(state.plans.length, 1);
    assert.deepEqual(state.plans[0].tags, doc.tags);
    assert.deepEqual(state.plans[0].lists[0].at(-1), alt);
    assert(!JSON.stringify(state).includes("SECRET"));
    await assert.rejects(api("unpublish", { id: state.plans[0].pid }));
    await api("create", {
      id: crypto.randomUUID(),
      doc: {
        ...doc,
        ...state.plans[0],
        lists: [...state.plans[0].lists, [], []],
      },
    });
    await login(0);
    await api("remove", { id, rev: 4, target: people[1].id });
    await login(1);
    await assert.rejects(api("join", { code }));
  } finally {
    await db.close();
  }
});
