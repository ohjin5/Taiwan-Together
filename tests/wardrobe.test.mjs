import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { initial } from "../lib/alpha.ts";
test("outfits are date-specific, shared only with members, owner-only writes, private closet", async () => {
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
        await db.query("select public.tt_wardrobe($1,$2,$3) v", [
          rid,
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

    const items = Array.from({ length: 8 }, () => ({
      color: "#e97687",
      type: 0,
    }));
    const args = { day: 0, confirmed: true, items, memo: "LOOK" };
    const [one] = (await call("save", args)).outfits;
    await assert.rejects(call("save", args));
    await assert.rejects(call("save", { ...args, day: 4 }));
    await assert.rejects(
      call("save", {
        ...args,
        day: 1,
        items: [...items.slice(1), { type: 9, color: "#111111" }],
      }),
    );
    const packing = async (op, arg = {}) =>
      (
        await db.query("select public.tt_packing($1,$2,$3) v", [
          rid,
          op,
          JSON.stringify(arg),
        ])
      ).rows[0].v;
    await packing("set", { key: "coat", quantity: 2, packed: 2 });
    assert.equal((await packing("list")).coat.packed, 2);
    await call("keep", { items, label: "private" });
    await login(1);
    await assert.rejects(call("list"));
    await assert.rejects(packing("list"));
    await api("join", { code });
    assert.deepEqual(await packing("list"), {});
    await assert.rejects(
      packing("set", { wearer: one.wearer, key: "coat", packed: 1 }),
    );
    const group = await call("list");
    assert.equal(group.closet.length, 0);
    assert.equal(group.outfits[0].memo, "LOOK");
    await assert.rejects(
      call("clear", { day: 0, wearer: one.wearer, revision: one.revision }),
    );
    await call("save", { ...args, day: 1 });
    await login(0);
    assert.equal((await call("list")).outfits.length, 2);
    await api("publish", { id: rid, rev: 3, name: "copy" });
    assert(!JSON.stringify(await api("load")).includes("LOOK"));
    await api("remove", { id: rid, target: users[1].id, rev: 3 });
    assert.equal((await call("list")).outfits.length, 1);
    await login(1);
    await assert.rejects(call("list"));
  } finally {
    await db.close();
  }
});
