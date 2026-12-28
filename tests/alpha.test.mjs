import test from "node:test";
import assert from "node:assert/strict";
import { initial, copyPlan, publish, readPlan, dateAt } from "../lib/alpha.ts";
test("copy has independent days and no private records", () => {
  const { plans, trips } = initial("2026-12-28");
  const t = trips[0];
  t.lists[0][0].done = true;
  t.lists[4].push({ name: "SECRET", day: 0 });
  t.lists[5].push({ name: "PRIVATE", day: 0 });
  t.code = "CODE";
  const a = publish(t, "여행자");
  const file = JSON.stringify({ ...a, version: 1 });
  assert.doesNotMatch(
    file,
    /SECRET|PRIVATE|CODE|members|budget|done|publisher/,
  );
  const b = copyPlan(readPlan(file), "2028-02-28", "new");
  b.lists[0][0].name = "수정";
  assert.notEqual(plans[0].lists[0][0].name, "수정");
  assert.notEqual(t.lists[0][0].name, "수정");
  assert.equal(b.lists[0].length, 38);
  assert.deepEqual(b.members, ["new"]);
  assert.equal(dateAt(b.start, 3), "2028-03-02");
  assert.throws(() => readPlan(JSON.stringify({ ...a, version: 1, days: 0 })));
});
