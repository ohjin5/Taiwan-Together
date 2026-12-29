import { km } from "./travel.ts";
import type { Point } from "./places.ts";
import type { Entry } from "./alpha.ts";
export type Leg = { distance: number; minutes: number };
export const modes = { walk: "도보", drive: "자동차", transit: "대중교통" };
export type Mode = keyof typeof modes;
export function estimate(points: Point[], mode: Mode): Leg[] {
  return points.slice(1).map((p, i) => {
    const distance = km(points[i], p);
    return {
      distance,
      minutes: Math.ceil(
        (distance * 60) / { walk: 4, drive: 28, transit: 22 }[mode],
      ),
    };
  });
}
export function sum(legs: Leg[]) {
  return legs.reduce(
    (a, l) => ({
      distance: a.distance + l.distance,
      minutes: a.minutes + l.minutes,
    }),
    { distance: 0, minutes: 0 },
  );
}
// Reverse a subsequence only when it shortens the two boundary edges.
// Never cross a pinned stop, a completed stop or either endpoint.
export function improve(points: Point[], fixed: boolean[]) {
  const ids = points.map((_, i) => i);
  const cost = (i: number, j: number) => km(points[ids[i]], points[ids[j]]);
  for (let pass = 0; pass < 30; pass++) {
    let changed = false;
    for (let i = 1; i < ids.length - 2; i++) {
      if (fixed[i]) continue;
      for (let j = i + 1; j < ids.length - 1 && !fixed[j]; j++) {
        if (
          cost(i - 1, i) + cost(j, j + 1) >
          cost(i - 1, j) + cost(i, j + 1) + 0.001
        ) {
          ids.splice(i, j - i + 1, ...ids.slice(i, j + 1).reverse());
          changed = true;
        }
      }
    }
    if (!changed) break;
  }
  return ids;
}
export const duration = (r: Entry) =>
  Number.isInteger(r.stay) && r.stay! >= 0 && r.stay! <= 720 ? r.stay! : 60;
const parse = (t?: string) =>
  t && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)
    ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
    : undefined;
export function schedule(rows: Entry[], legs: Leg[], start: string) {
  let clock = parse(start) ?? 540;
  return rows.map((r, i) => {
    const pinned = r.fixed || r.done;
    const time = parse(r.time);
    const late = pinned && time !== undefined && clock > time;
    if (pinned && time !== undefined) clock = Math.max(clock, time);
    const arrival = clock;
    const closing = parse(r.closes);
    const finish = arrival + duration(r);
    const scheduled = parse(rows[i + 1]?.time);
    const gap =
      scheduled === undefined
        ? undefined
        : scheduled - finish - (legs[i]?.minutes || 0);
    clock += duration(r) + (legs[i]?.minutes || 0);
    return {
      time:
        String(Math.floor(arrival / 60)).padStart(2, "0") +
        ":" +
        String(arrival % 60).padStart(2, "0"),
      late,
      gap,
      closed: closing !== undefined && finish > closing,
      overflow: clock > 1440 || arrival >= 1440,
    };
  });
}
export function parseRoute(json: any, count: number) {
  const feature = json?.features?.[0],
    raw = feature?.properties?.legs;
  if (!Array.isArray(raw) || raw.length !== count - 1) throw Error("legs");
  const legs: Leg[] = raw.map((x: any) => {
    if (
      !Number.isFinite(x.distance) ||
      !Number.isFinite(x.time) ||
      x.distance < 0 ||
      x.time < 0
    )
      throw Error("data");
    return { distance: x.distance / 1000, minutes: Math.ceil(x.time / 60) };
  });
  const g = feature.geometry;
  const lines: Point[][] = (
    g.type === "LineString" ? [g.coordinates] : g.coordinates
  ).map((line: number[][]) => line.map(([lon, lat]) => [lat, lon]));
  if (!lines.length) throw Error("path");
  return { legs, lines };
}
