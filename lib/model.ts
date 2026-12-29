import { plans, dates, tasks, bookings, themes, codes, hotel } from "./seed.ts";
import { menu } from "./food.ts";
export type Row = { id: string; [key: string]: any };
export type DB = Record<string, Row[]>;
export type Member = { id: string; name: string; animal: number };
export type Change = { kind: string; row: Row; del?: boolean };
export const money = (n: number) =>
  Math.round(n).toLocaleString("ko-KR") + "원";
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Taipei",
    dateStyle: "short",
  }).format(new Date());
export const parts = [
  "상의",
  "하의",
  "아우터",
  "신발",
  "가방",
  "모자 · 액세서리",
];
export const styles = [
  ["티셔츠", "셔츠", "니트", "맨투맨", "후드티"],
  ["청바지", "슬랙스", "스커트", "조거팬츠"],
  ["없음", "자켓", "코트", "패딩", "바람막이"],
  ["운동화", "구두", "부츠"],
  ["없음", "크로스백", "토트백", "백팩"],
  ["없음", "볼캡", "베레모", "리본", "비니"],
];
export const palette = [
  "#ff87b1",
  "#282630",
  "#ffffff",
  "#fff9e9",
  "#e6c5a0",
  "#945839",
  "#adaab1",
  "#263851",
  "#759ee0",
  "#489674",
  "#ed424d",
  "#bba2ef",
];
export function look(day: number, user: string, i: number): Row {
  const colors = [
    [3, 4, 6, 1],
    [0, 1, 1, 0],
    [4, 5, 5, 4],
    [2, 7, 8, 7],
  ][day];
  return {
    id: user + "_" + day,
    day,
    user,
    items: [i ? 3 : 2, 0, 0, 0, i ? 0 : 1, i ? 1 : 0].map((type, j) => ({
      type,
      color: palette[[colors[i], colors[2 + i], 4, 2, 5, colors[2 + i]][j]],
    })),
  };
}
export function seed(demo = false): DB {
  let restaurants: Row[] = [],
    food_restaurants: Row[] = [];
  for (let f of menu)
    f.stores.forEach(([area, name], i) => {
      const id = f.id + "_" + i;
      restaurants.push({ id, name, area });
      food_restaurants.push({ id, food: f.id, restaurant: id });
    });
  return {
    trip_settings: [{ id: "settings", budget: 3000000, rate: 44 }],
    itinerary_items: plans.flatMap((plan, day) =>
      plan.split("\n").map((line, order) => {
        const [time, name, img, desc, duration, kind, place] = line.split("|");
        const move = "",
          food = "";
        return {
          day,
          order,
          time,
          name,
          img,
          desc,
          duration: +duration,
          move,
          food,
          place,
          kind,
          id: "i" + day + "_" + order,
          reserved: img === "flight" || img === "hotel",
        };
      }),
    ),
    itinerary_visits: [],
    bookings: bookings.map((name, i) => ({
      id: "b" + i,
      name,
      status: "예약 필요",
      time: "",
      note: "",
      link: "",
    })),
    daily_dress_codes: themes.map((name, i) => ({
      id: String(i),
      name,
      code: codes[i],
    })),
    checklist_items: tasks.map((name, i) => ({
      id: "c" + i,
      name,
      qty: 1,
      category:
        i < 9
          ? "서류 · 예약"
          : i < 12
            ? "돈 · 카드"
            : i < 15
              ? "전자기기"
              : i < 18
                ? "의류"
                : "생활용품",
      order: i,
      done: demo && [0, 4, 5, 8, 10, 11, 12, 13, 14, 15, 16, 19].includes(i),
    })),
    foods: menu,
    restaurants,
    food_restaurants,
    food_logs: demo
      ? [0, 1, 4, 12, 16, 19, 24].map((n) => ({
          id: "a_f" + n,
          user: "a",
          food: "f" + n,
          done: true,
        }))
      : [],
    favorites: [],
    daily_outfits: [],
    settlements: [],
    expenses: [],
  };
}
export function change(db: DB, changes: Change[]) {
  const copy = { ...db };
  for (const { kind, row, del } of changes) {
    const list = copy[kind].filter((x) => x.id !== row.id);
    copy[kind] = del ? list : [...list, row];
  }
  return copy;
}
export const won = (x: Row) =>
  Math.round(x.amount * (x.currency === "KRW" ? 1 : x.rate));
export const shareA = (x: Row) =>
  x.personal
    ? x.payer === "a"
      ? won(x)
      : 0
    : x.mode === "원"
      ? Number(x.share)
      : Math.round((won(x) * x.share) / 100);
export function totals(rows: Row[]) {
  let total = 0,
    pre = 0,
    net = 0,
    pending = 0;
  const paid = [0, 0],
    burden = [0, 0];
  for (const x of rows) {
    const value = won(x);
    total += value;
    if (x.pre) pre += value;
    if (!x.payer) {
      pending += value;
      continue;
    }
    paid[x.payer === "a" ? 0 : 1] += value;
    burden[0] += shareA(x);
    burden[1] += value - shareA(x);
    if (!x.personal) net += (x.payer === "a" ? value : 0) - shareA(x);
  }
  return { total, pre, net, pending, paid, burden };
}
export function exportData(rows: Row[], csv: boolean) {
  const records = rows.map((x) => ({
    ...x,
    krw: won(x),
    burdenA: x.personal && !x.payer ? null : shareA(x),
    burdenB: x.personal && !x.payer ? null : won(x) - shareA(x),
  }));
  if (!csv) return JSON.stringify(records, null, 2);
  const cols = Array.from(new Set(records.flatMap((x) => Object.keys(x))));
  const field = (v: any) =>
    '"' +
    String(v ?? "")
      .replace(/^[=+@\-\t\r]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  return (
    "\uFEFF" +
    [
      cols.join(","),
      ...records.map((x: Row) => cols.map((c) => field(x[c])).join(",")),
    ].join("\r\n")
  );
}
