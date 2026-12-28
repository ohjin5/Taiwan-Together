import { type Entry, uid } from "./alpha.ts";
export const categories = [
  "관광",
  "맛집",
  "카페",
  "숙소",
  "쇼핑",
  "교통",
  "자연",
  "기타",
];
export const shades = [
  "#3267cd",
  "#d74752",
  "#b55b16",
  "#7341ac",
  "#be3983",
  "#345364",
  "#128271",
  "#716078",
];
export const stops = (items: Entry[], day: number) =>
  items
    .filter((x) => !x.scope && x.day === day)
    .sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
// Keep the time slots fixed, while alternatives follow their parent.
export function reorder(items: Entry[], from: Entry, to: Entry) {
  const slots = stops(items, from.day);
  if (!slots.includes(from) || !slots.includes(to)) return items;
  const next = slots.slice();
  next.splice(slots.indexOf(from), 1);
  next.splice(slots.indexOf(to), 0, from);
  return [
    ...items.filter((x) => !slots.includes(x)),
    ...next.map((r, i) => ({ ...r, time: slots[i].time })),
  ];
}
export function exchange(items: Entry[], stop: Entry, alt: Entry) {
  const sid = stop.sid || uid();
  return items.map((x) =>
    x === stop
      ? {
          ...alt,
          day: stop.day,
          sid,
          anchor: undefined,
          scope: undefined,
          time: stop.time,
          done: false,
        }
      : x === alt
        ? {
            ...stop,
            sid: alt.sid || uid(),
            scope: "stop" as const,
            anchor: sid,
            time: undefined,
            done: false,
          }
        : x,
  );
}
export function removeStop(items: Entry[], target: Entry) {
  return items
    .filter((x) => x !== target)
    .map((x) =>
      target.sid && x.anchor === target.sid
        ? { ...x, scope: "day" as const, anchor: undefined }
        : x,
    );
}
export function link(r: Entry, city: string, prev?: Entry) {
  const name = (x: Entry) => x.place || city + " " + x.name;
  const params = new URLSearchParams({ api: "1" });
  if (prev) {
    params.set("origin", name(prev));
    params.set("destination", name(r));
    if (prev.gid) params.set("origin_place_id", prev.gid);
    if (r.gid) params.set("destination_place_id", r.gid);
  } else {
    params.set("query", name(r));
    if (r.gid) params.set("query_place_id", r.gid);
  }
  return (
    "https://www.google.com/maps/" + (prev ? "dir" : "search") + "/?" + params
  );
}
