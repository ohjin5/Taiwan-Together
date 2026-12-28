import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { googleLink, coords, webURL } from "../lib/places.ts";
import { initial } from "../lib/alpha.ts";
test("map URLs distinguish actual pin from viewport", () => {
  assert.equal(googleLink("https://maps.app.goo.gl/aBC")?.short, true);
  assert.equal(
    googleLink("https://www.google.com/maps/place/Test/@25,121,12z")?.point,
    undefined,
  );
  assert.deepEqual(
    googleLink(
      "https://www.google.com/maps/place/Test/@25,121,12z/data=!3d25.14!4d122.31",
    ).point,
    [25.14, 122.31],
  );
  assert.deepEqual(
    googleLink("https://maps.google.com/?q=25.1,121.5").point,
    [25.1, 121.5],
  );
  assert.equal(coords("250,111"), undefined);
  assert.equal(
    googleLink("https://maps.app.goo.gl.fake.example/abc"),
    undefined,
  );
  assert.equal(webURL("javascript:alert(1)"), undefined);
});
test("private scrapbook membership, ownership, comments and idempotent likes", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$ select current_setting('app.uid')::uuid $$;`);
    for (const name of [
      "002_beta",
      "004_itinerary",
      "005_room_indexes",
      "006_scrapbook",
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
        await db.query("select public.tt_scrapbook($1,$2,$3) v", [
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
    const data = {
      title: "맛집",
      kind: "맛집",
      place: "25,121",
      memo: "PRIVATE",
      links: ["https://example.org/"],
    };
    const [{ id }] = await call("add", data);
    await login(2);
    await assert.rejects(call("list"));
    await assert.rejects(call("like", { id }));
    await login(1);
    await api("join", { code });
    await assert.rejects(call("edit", { ...data, id }));
    await assert.rejects(call("delete", { id }));
    await call("like", { id });
    assert.equal((await call("like", { id }))[0].likes, 1);
    const [s] = await call("reply", { id, body: "좋아요" });
    assert.equal(s.comments[0].name, "person1");
    await login(0);
    await api("publish", { id: rid, rev: 3, name: "sample" });
    assert(!JSON.stringify(await api("load")).includes("PRIVATE"));
    await api("remove", { id: rid, rev: 3, target: users[1].id });
    await login(1);
    await assert.rejects(call("list"));
  } finally {
    await db.close();
  }
});
