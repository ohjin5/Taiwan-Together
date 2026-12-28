import test from "node:test";
import assert from "node:assert/strict";
import { stops, reorder, exchange, removeStop, link } from "../lib/route.ts";
import { readPlan, copyPlan, initial } from "../lib/alpha.ts";
test("reorder preserves slots, day and attached candidates", () => {
  const a = { day: 0, name: "A", sid: "A", time: "09:00" },
    b = { day: 0, name: "B", time: "12:00" },
    c = { day: 0, name: "C", scope: "stop", anchor: "A", gid: "abc" };
  const items = [a, b, c, { name: "D", day: 1 }];
  assert.deepEqual(
    stops(reorder(items, b, a), 0).map((x) => [x.name, x.time]),
    [
      ["B", "09:00"],
      ["A", "12:00"],
    ],
  );
  const swapped = exchange(items, a, c);
  assert.equal(swapped[0].name, "C");
  assert.equal(swapped[2].anchor, "A");
  assert.equal(removeStop(swapped, swapped[0])[1].scope, "day");
  assert.match(link(c, "대만", b), /destination_place_id=abc/);
  const plan = initial("2027-01-01").plans[0];
  plan.lists[0] = items;
  const copy = copyPlan(
    readPlan(JSON.stringify({ ...plan, version: 1 })),
    "2027-03-01",
    "me",
  );
  assert.equal(copy.lists[0][2].anchor, "A");
});
