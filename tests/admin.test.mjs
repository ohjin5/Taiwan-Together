import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { initial } from "../lib/alpha.ts";
test("admin role, metrics, moderation, audit and revocation", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,created_at timestamptz default now());
 create function auth.uid() returns uuid language sql as $$ select current_setting('app.uid')::uuid $$;`);
    for (const name of [
      "002_beta",
      "004_itinerary",
      "005_room_indexes",
      "006_scrapbook",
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

    await db.exec(readFileSync("supabase/migrations/011_admin.sql", "utf8"));
    await db.exec(
      readFileSync("supabase/migrations/012_public_routes.sql", "utf8"),
    );
    const admin = async (op = "overview", id = null) =>
      (await sql("select tt_admin($1,$2) a", [op, id])).a;
    const api = async (op, arg = {}) =>
      (await sql("select tt_beta_api($1,$2) a", [op, JSON.stringify(arg)])).a;
    await login(0);
    await login(1);
    await assert.rejects(admin());
    await assert.rejects(sql("select * from tt_beta.admins"));
    const doc = initial("2026-12-28").trips[0];
    doc.lists[0][0].note = "private";
    doc.lists[0][1].name = "항공편 출발";
    await api("create", { id: doc.id, doc });
    const arg = { id: doc.id, rev: 1, name: "plan", selected: [0, 1] };
    await assert.rejects(api("publish", { ...arg, selected: [] }));
    await api("publish", arg);
    const plan = (await api("load")).plans[0];
    assert.equal(plan.lists[0].length, 1);
    assert.doesNotMatch(JSON.stringify(plan), /private|항공편/);
    await api("load");
    await api("load");
    await sql("select tt_fault('save')");
    await db.exec("reset role");
    await sql("insert into tt_beta.admins values ($1)", [users[0].id]);
    await sql("select tt_delivery(3,1,0)");
    await login(0);
    assert.ok((await api("load")).admin);
    const a = await admin();
    assert.equal(a.daily.at(-1).active, 2);
    assert.equal(a.daily.at(-1).ok, 3);
    assert.equal(a.errors.length, 1);
    assert.equal(a.rooms.length, 1);
    await assert.rejects(admin("restrict", users[0].id));
    await admin("restrict", users[1].id);
    await admin("hide", a.plans[0].id);
    await login(1);
    assert.equal((await api("load")).plans.length, 0);
    await assert.rejects(api("publish", arg), /restricted/);
    await assert.rejects(admin("restore", users[1].id));
    await login(0);
    await admin("restore", users[1].id);
    await admin("show", a.plans[0].id);
    assert.equal((await api("load")).plans.length, 1);
    assert.equal((await admin()).history.length, 4);
    await db.exec(
      "reset role;delete from tt_beta.admins;set role authenticated",
    );
    await assert.rejects(admin());
  } finally {
    await db.close();
  }
});
