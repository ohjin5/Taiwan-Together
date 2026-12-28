import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { initial } from "../lib/alpha.ts";
test("push device ownership, restricted hosts, one-time dispatch and logout", async () => {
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

    await db.exec(`create role service_role;create schema net;create schema vault;
create table vault.decrypted_secrets(name text,decrypted_secret text);
create function net.http_post(url text,body jsonb,timeout_milliseconds integer) returns int language sql as $$ select 1 $$;
create function vault.create_secret(text,text) returns void language sql as $$insert into vault.decrypted_secrets values($2,$1)$$;`);
    await db.exec(
      readFileSync("supabase/migrations/010_push.sql", "utf8").replace(
        /create extension.*;/,
        "",
      ),
    );
    const sql = async (q, p = []) => (await db.query(q, p)).rows[0];
    const ticket = async () =>
      (await sql("select ticket from tt_beta.push_jobs limit 1")).ticket;
    const init = await ticket();
    await sql("select public.tt_dispatch($1,$2)", [
      init,
      JSON.stringify({ publicKey: "visible", privateKey: "private" }),
    ]);
    await assert.rejects(sql("select public.tt_dispatch($1)", [init]));
    const users = (
      await db.query(
        "insert into auth.users select gen_random_uuid() from generate_series(1,2) returning id",
      )
    ).rows;
    const login = async (i) => {
      await db.exec("set role authenticated;set app.uid='" + users[i].id + "'");
      await sql("select tt_beta_api('profile',$1)", [
        JSON.stringify({ name: "person" + i, animal: 0 }),
      ]);
    };
    const sub = {
      endpoint: "https://fcm.googleapis.com/fcm/send/example",
      keys: { auth: "x".repeat(22), p256dh: "B" + "x".repeat(86) },
    };
    const device = async (op, arg = sub) =>
      (await sql("select tt_device($1,$2) d", [op, JSON.stringify(arg)])).d;
    await login(1);
    await login(0);
    assert.equal(await device("key"), "visible");
    await assert.rejects(
      device("save", {
        ...sub,
        endpoint: "https://fcm.googleapis.com.example.org/fcm/send/test",
      }),
    );
    assert.equal(await device("save"), true);
    await assert.rejects(sql("select * from tt_beta.devices"));
    await assert.rejects(sql("select public.tt_dispatch($1)", [init]));
    const doc = initial("2026-12-28").trips[0];
    const api = (op, arg) =>
      sql("select tt_beta_api($1,$2) r", [op, JSON.stringify(arg)]);
    await api("create", { id: doc.id, doc });
    await api("invite", { id: doc.id, rev: 1 });
    const code = (await api("load", {})).r.trips[0].code;
    await login(1);
    assert.equal(await device("remove"), false);
    await assert.rejects(device("save"));
    await api("join", { code });
    await db.exec("reset role");
    const t = await ticket();
    assert.equal(
      (await sql("select tt_dispatch($1) d", [t])).d.devices.length,
      1,
    );
    await assert.rejects(sql("select tt_dispatch($1)", [t]));
    await login(0);
    assert.equal(await device("remove"), false);
  } finally {
    await db.close();
  }
});
