import { test } from "node:test";
import assert from "node:assert/strict";
import { ics, shareText } from "../lib/calendar.ts";
test("selected calendar events omit private fields, fold UTF-8 and cross year boundary", () => {
  const rows = [
    {
      day: 0,
      name: "방문지".repeat(30) + "\nX-TEST:1",
      note: "secret",
      time: "19:15",
      stay: 90,
    },
    { day: 1, name: "시장, 골목; 산책", place: "secret" },
  ];
  const calendar = ics(rows, "2026-12-31");
  assert.equal(calendar.match(/BEGIN:VEVENT/g).length, 2);
  assert.match(calendar, /DTSTART:20261231T191500/);
  assert.match(calendar, /DURATION:PT90M/);
  assert.match(calendar, /DTSTART;VALUE=DATE:20270101/);
  assert.doesNotMatch(calendar, /secret|\nX-TEST/);
  assert.ok(
    calendar.split("\r\n").every((line) => Buffer.byteLength(line) <= 75),
  );
  assert.doesNotMatch(shareText(rows, "2026-12-31"), /secret/);
});
