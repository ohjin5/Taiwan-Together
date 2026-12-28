import { seed } from "../lib/model.ts";
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
const db = seed();
for (const row of [...db.itinerary_items, ...db.foods]) {
  assert(existsSync("public/" + row.img + ".webp"), row.img);
}
const sql =
  "insert into private.template values (true,'" +
  JSON.stringify(db).replaceAll("'", "''") +
  "'::jsonb) on conflict(id) do update set body=excluded.body;\n";
if (process.argv.includes("--write")) writeFileSync("supabase/seed.sql", sql);
else
  assert.equal(
    readFileSync("supabase/seed.sql", "utf8").trim(),
    sql.trim(),
    "Regenerate supabase/seed.sql",
  );
