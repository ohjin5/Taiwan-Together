import { test } from "node:test";
import assert from "node:assert/strict";
import { seed, totals, won, exportData } from "../lib/model.ts";
test("prepaid bookings counted once and pending", () => {
  const db = seed();
  assert.equal(totals(db.expenses).total, 1632953);
  assert.equal(totals(db.expenses).pending, 1632953);
  assert.equal(db.itinerary_items.length, 38);
});
test("custom splits, personal exclusion and fixed exchange rate", () => {
  const a = { amount: 100000, currency: "KRW", payer: "a", share: 50 },
    b = { ...a, amount: 40000, payer: "b" };
  assert.equal(totals([a, b, { ...a, personal: true }]).net, 30000);
  assert.equal(totals([{ ...a, mode: "원", share: 20000 }]).net, 80000);
  assert.equal(won({ ...b, currency: "TWD", rate: 44 }), 1760000);
  assert.match(exportData([{ ...a, name: "=1" }], true), /"'=1"/);
});
