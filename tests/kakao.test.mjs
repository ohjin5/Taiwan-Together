import test from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/kakao-calendar/route.ts";
test("calendar sends only the chosen event and requires an explicit flag and bearer", async (t) => {
  const time = {
    start_at: "2027-01-02T04:00:00Z",
    end_at: "2027-01-02T05:00:00Z",
    time_zone: "Asia/Taipei",
    all_day: false,
  };
  const req = (auth = "") =>
    new Request("https://example.com/api/kakao-calendar", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: auth },
      body: JSON.stringify({
        title: "Lunch",
        time,
        memo: "private",
        room: "hidden",
      }),
    });
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("{}"),
  );
  process.env.NEXT_PUBLIC_KAKAO_CALENDAR = "false";
  assert.equal((await POST(req("Bearer test"))).status, 403);
  process.env.NEXT_PUBLIC_KAKAO_CALENDAR = "true";
  assert.equal((await POST(req())).status, 403);
  assert.equal((await POST(req("Bearer test"))).status, 204);
  assert.equal(mock.mock.calls.length, 1);
  const [url, opts] = mock.mock.calls[0].arguments;
  assert.equal(url, "https://kapi.kakao.com/v2/api/calendar/create/event");
  assert.equal(opts.body.get("calendar_id"), "primary");
  assert.deepEqual(JSON.parse(opts.body.get("event")), {
    title: "Lunch",
    time,
  });
});
