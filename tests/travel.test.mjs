import { test } from "node:test";
import assert from "node:assert/strict";
import { pack, recommend, localPoints } from "../lib/travel.ts";
test("weather layers and precipitation", () => {
  assert.equal(recommend({ low: -2, high: 5, rain: 80 }).types[2], 3);
  assert.equal(recommend({ low: 19, high: 28, rain: 60 }).types[2], 4);
  assert.equal(recommend({ low: 23, high: 31, rain: 0, code: 0 }).types[2], 0);
});
test("packing combines identical colors and skips empty slots and expressions", () => {
  const items = Array.from({ length: 8 }, () => ({
    type: 0,
    color: "#ffffff",
  }));
  const outfits = [0, 1].map((day_no) => ({
    day_no,
    items,
    confirmed: day_no === 0,
  }));
  assert.deepEqual(
    pack(outfits, true).map((r) => r.count),
    [2, 1, 1],
  );
  assert.equal(pack(outfits, false)[0].count, 1);
  outfits[1].items = [{ type: 0, color: "#2278ee" }, ...items.slice(1)];
  assert.equal(pack(outfits, true).length, 4);
});
test("local map excludes remote departure airport", () => {
  const route = [
    [36.7, 127.5],
    [25.07, 121.23],
    [25.05, 121.56],
    [25.04, 121.58],
    [25.03, 121.53],
  ];
  assert.deepEqual(localPoints(route), route.slice(2));
});
