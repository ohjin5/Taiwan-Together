import test from "node:test";
import assert from "node:assert/strict";
import { initial, publish } from "../lib/alpha.ts";
import { coords } from "../lib/places.ts";
import { estimate, improve, parseRoute, schedule, sum } from "../lib/smart.ts";
test("all public samples have editable pins without personal travel bookings", () => {
  const { plans, trips } = initial("2027-01-01");
  assert.equal(plans.length, 7);
  for (const plan of plans)
    for (const x of plan.lists[0]) {
      assert.ok(coords(x.place), x.name);
      assert.doesNotMatch(x.name, /항공|호텔|공항/);
    }
  const trip = trips[0];
  trip.lists[0].push(
    { name: "airport", day: 0 },
    { name: "stay", day: 0, kind: "숙소" },
    { name: "flight", day: 1 },
  );
  trip.lists[0][0].note = "PRIVATE";
  assert.doesNotMatch(
    JSON.stringify(publish(trip, "test")),
    /PRIVATE|airport|"name":"stay"|flight/,
  );
});
test("shorter route never crosses fixed stops", () => {
  const pts = [0, 2, 1, 3].map((n) => [0, n]);
  const ids = improve(pts, []);
  assert.deepEqual(ids, [0, 2, 1, 3]);
  assert.deepEqual(improve(pts, [false, true]), [0, 1, 2, 3]);
  assert.ok(
    sum(
      estimate(
        ids.map((i) => pts[i]),
        "walk",
      ),
    ).distance < sum(estimate(pts, "walk")).distance,
  );
});
test("fixed appointment, midnight and travel leg validation", () => {
  const rows = [{ stay: 60 }, { fixed: true, time: "10:00", stay: 60 }];
  assert.ok(schedule(rows, [{ minutes: 10 }], "09:00")[1].late);
  assert.equal(schedule(rows, [{ minutes: 10 }], "08:00")[1].time, "10:00");
  assert.ok(schedule(rows, [], "23:50")[0].overflow);
  const route = parseRoute(
    {
      features: [
        {
          properties: { legs: [{ distance: 3200, time: 301 }] },
          geometry: {
            type: "MultiLineString",
            coordinates: [
              [
                [121, 25],
                [122, 26],
              ],
            ],
          },
        },
      ],
    },
    2,
  );
  assert.deepEqual(route.legs, [{ distance: 3.2, minutes: 6 }]);
  assert.deepEqual(route.lines[0][1], [26, 122]);
  assert.throws(() => parseRoute({}, 2));
});
test("manual closing and schedule gap warnings", () => {
  const [a] = schedule(
    [{ stay: 60, closes: "10:30" }, { time: "11:30" }],
    [{ minutes: 10 }],
    "10:00",
  );
  assert.equal(a.closed, true);
  assert.equal(a.gap, 20);
});
