import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { initial } from "../lib/alpha.ts";
test("room votes, receipts, notifications and access", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$ select current_setting('app.uid')::uuid $$;`);
    for (const name of [
      "002_beta",
      "004_itinerary",
      "005_room_indexes",
      "007_wardrobe",
      "008_packing",
      "009_group",
    ])
      await db.exec(
        readFileSync("supabase/migrations/" + name + ".sql", "utf8"),
      );
    const users = (
      await db.query(
        "insert into auth.users select gen_random_uuid() from generate_series(1,3) returning id",
      )
    ).rows;
    const login = (i) =>
      db.exec("set role authenticated;set app.uid='" + users[i].id + "'");
    const doc = initial("2026-12-28").trips[0],
      rid = doc.id;
    const api = async (op, arg = {}) =>
      (
        await db.query("select public.tt_beta_api($1,$2) v", [
          op,
          JSON.stringify(arg),
        ])
      ).rows[0].v;
    const call = async (op, arg = {}) =>
      (
        await db.query("select public.tt_group($1,$2) v", [
          op,
          JSON.stringify(arg),
        ])
      ).rows[0].v;
    for (let i = 2; i >= 0; i--) {
      await login(i);
      await api("profile", { name: "person" + i, animal: i });
    }
    await api("create", { id: rid, doc });
    await api("invite", { id: rid, rev: 1 });
    const code = (await api("load")).trips[0].code;

    await login(1);
    await api("join", { code });
    const t = (await api("load")).trips[0];
    t.lists[0].push({ name: "A", sid: "one", scope: "trip", day: 0 });
    t.lists[5] = [
      {
        name: "meal",
        payer: users[0].id,
        split: users.slice(0, 2).map((x) => x.id),
        day: 0,
        currency: "KRW",
        amount: 101,
        rate: 1,
      },
    ];
    await api("edit", { id: rid, rev: t.rev, doc: t });
    const arg = {
      room: rid,
      rev: t.rev + 1,
      sid: "one",
      sender: users[0].id,
      amount: 50,
    };
    await call("vote", arg);
    assert.equal((await call("vote", arg)).votes.length, 1);
    await call("unvote", arg);
    assert.equal((await call("list")).votes.length, 0);
    await login(0);
    let g = await call("list");
    assert.ok(g.notes.length >= 3);
    assert.ok(
      (await call("read", { ids: g.notes.map((x) => x.id) })).notes.every(
        (x) => x.seen,
      ),
    );
    await login(2);
    await assert.rejects(call("vote", arg));
    assert.equal((await call("list")).notes.length, 0);
    await login(0);
    await call("receive", { ...arg, sender: users[1].id });
    await assert.rejects(call("receive", { ...arg, sender: users[1].id }));
    arg.rev++;
    arg.id = (await call("list")).receipts[0].id;
    await login(1);
    await assert.rejects(call("undo", arg));
    await login(0);
    assert.equal((await call("undo", arg)).receipts.length, 0);
  } finally {
    await db.close();
  }
});
import { settle, krw } from "../lib/ledger.ts";
test("conversion, remainder, manual shares, receipts and legacy", () => {
  assert.equal(krw({ amount: 1.005, rate: 100 }), 101);
  const ids = ["a", "b", "c"],
    row = { amount: 101, rate: 1, payer: "a", split: ids };
  const s = settle(
    ids,
    [row, {}],
    [{ sender: "b", recipient: "a", amount: 34 }],
  );
  assert.equal(s.unresolved, 1);
  assert.deepEqual(s.transfers, [{ sender: "c", recipient: "a", amount: 33 }]);
  assert.equal(
    settle(ids, [{ ...row, shares: [0, 1, 100] }], []).net.get("c"),
    -100,
  );
});
