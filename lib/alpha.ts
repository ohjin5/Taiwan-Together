import { landmarks } from "./landmarks.ts";
import { seed } from "./model.ts";
export const sections = [
  "일정",
  "맛집",
  "준비물",
  "코디",
  "예약",
  "가계부",
  "동행자",
];
export type Entry = {
  payer?: string;
  split?: string[];
  shares?: number[];
  currency?: string;
  closes?: string;
  stay?: number;
  fixed?: boolean;
  original?: string;
  sid?: string;
  gid?: string;
  scope?: "day" | "trip" | "stop";
  anchor?: string;
  kind?: string;
  name: string;
  note?: string;
  day: number;
  time?: string;
  img?: string;
  place?: string;
  done?: boolean;
  amount?: number;
  rate?: number;
};
export type Plan = {
  pid?: string;
  tags?: string[];
  publisher?: string;
  name: string;
  city: string;
  cover: string;
  currency: string;
  days: number;
  author: string;
  lists: Entry[][];
};
export type Trip = Plan & {
  rev?: number;
  id: string;
  start: string;
  budget: number;
  rate: number;
  members: string[];
  code?: string;
  until?: number;
};
export type Profile = {
  id: string;
  name: string;
  animal: number;
  salt?: string;
  hash?: string;
};
export type State = {
  admin?: boolean;
  group?: import("./ledger").Group;
  users: Profile[];
  trips: Trip[];
  plans: Plan[];
  active: string;
};
export const dateAt = (start: string, n = 0) =>
  new Date(Date.parse(start) + 86400000 * n).toISOString().slice(0, 10);
export const uid = () => crypto.randomUUID();
export function shareable(r: Entry) {
  return (
    !r.scope &&
    r.kind !== "숙소" &&
    !["flight", "airport", "hotel", "taoyuan"].includes(r.img || "") &&
    !/(공항|항공|비행기|숙소|호텔|체크인|체크아웃|예약번호|탑승권|airport|hotel|flight|[a-z]{2}[- ]?[0-9]{3,4})/i.test(
      r.name + " " + (r.place || ""),
    )
  );
}
export function publish(t: Trip, author: string): Plan {
  const { name, city, cover, currency, days } = t;
  return {
    name,
    city,
    cover,
    currency,
    days,
    author,
    lists: [
      t.lists[0]
        .filter(shareable)
        .map(({ name, day, time, img, place, kind, stay }) => ({
          name,
          day,
          time,
          img,
          place,
          kind,
          stay,
        })),
      [],
      [],
      [],
    ],
  };
}
export function copyPlan(p: Plan, start: string, owner: string): Trip {
  return {
    ...structuredClone(p),
    id: uid(),
    start,
    budget: 0,
    rate: 1,
    members: [owner],
    lists: [...structuredClone(p.lists), [], []],
  };
}
export function initial(today: string): State {
  const d = seed();
  const taiwan: Plan = {
    name: "타이베이 첫 여행 · 야시장과 지우펀",
    city: "대만 타이베이",
    cover: "jiufen",
    currency: "TWD",
    days: 4,
    author: "Trip Together",
    tags: ["첫 여행", "먹방", "산책"],
    lists: [
      [
        0,
        3,
        2,
        1,
        4,
        ...Array.from(
          { length: d.itinerary_items.length - 5 },
          (_, i) => i + 5,
        ),
      ].map((ix, slot) => {
        const r = d.itinerary_items[ix];
        return {
          day: r.day,
          name: r.name,
          note: r.desc,
          kind: r.kind,
          stay: r.duration,
          time: d.itinerary_items[slot].time,
          img: r.img,
          place: r.place,
        };
      }),
      d.foods.map((r) => ({
        day: 0,
        name: r.name,
        img: r.img,
        note: [
          r.local,
          r.desc,
          r.price + " TWD",
          ...r.stores.map((s: string[]) => s.join(" · ")),
        ].join(" / "),
        place: r.stores[0][1],
      })),
      d.checklist_items.map((r) => ({
        day: 0,
        name: r.name,
        note: r.category,
      })),
      d.daily_dress_codes.map((r, day) => ({
        day,
        name: r.name,
        note: r.code,
      })),
    ],
  };
  function sample(
    city: string,
    name: string,
    currency: string,
    cover: string,
    author: string,
    stops: string[],
  ): Plan {
    return {
      city,
      name,
      currency,
      cover,
      author,
      days: stops.length,
      lists: [
        stops.flatMap((s, day) =>
          s.split(",").map((name, i) => ({
            day,
            name,
            time: ["10:00", "12:30", "15:00", "18:00"][i],
            place: landmarks[name],
            stay: 75,
            kind: "관광",
          })),
        ),
        [],
        ["충전기", "우산", "상비약"].map((name) => ({ name, day: 0 })),
        [],
      ],
    };
  }
  const plans = [
    taiwan,
    sample("일본 오사카", "오사카 골목 미식 여행", "JPY", "food", "모모", [
      "구로몬 시장,난바 파크스,도톤보리",
      "오사카성,나카노시마 공원,우메다",
      "신세카이,덴노지",
      "난바 파크스,난바역",
    ]),
    sample("대한민국 제주", "제주 바다 따라 한 바퀴", "KRW", "sea", "구름이", [
      "협재 해수욕장,금능 해변",
      "산방산,천지연 폭포",
      "성산일출봉,세화 해변",
    ]),
    sample(
      "대한민국 서울",
      "부모님과 천천히 걷는 고궁 여행",
      "KRW",
      "sea",
      "Trip Together",
      ["경복궁,국립민속박물관,인사동,청계광장", "덕수궁,서울시립미술관,정동길"],
    ),
    sample(
      "대한민국 부산",
      "친구와 바다 따라 사진 산책",
      "KRW",
      "sea",
      "Trip Together",
      [
        "해운대 해수욕장,동백섬,더베이101,광안리 해수욕장",
        "흰여울문화마을,보수동 책방골목,국제시장,자갈치시장",
      ],
    ),
    sample(
      "일본 도쿄",
      "혼자 떠나는 전시와 골목 여행",
      "JPY",
      "food",
      "Trip Together",
      [
        "우에노 공원,도쿄 국립박물관,아메요코,센소지",
        "메이지 신궁,요요기 공원,오모테산도,시부야 스크램블 교차로",
        "도쿄역,마루노우치,긴자",
      ],
    ),
    sample(
      "대만 타이베이",
      "아이와 쉬어 가는 타이베이",
      "TWD",
      "jiufen",
      "Trip Together",
      [
        "타이베이 동물원,마오콩 케이블카 동물원역,마오콩역",
        "국립대만박물관,얼얼바 평화공원,시먼딩",
      ],
    ),
  ];
  const users = ["여행자", "모모", "구름이", "여름", "보리"].map(
    (name, animal) => ({ id: "demo" + animal, name, animal }),
  );
  const trips = plans.slice(0, 3).map((p, i) => ({
    ...copyPlan(p, dateAt(today, [2, 65, -30][i]), "demo0"),
    members: users.slice(0, [2, 4, 5][i]).map((u) => u.id),
    rate: [44, 9, 1][i],
    budget: [3000000, 2000000, 900000][i],
  }));
  return { users, trips, plans, active: "demo0" };
}

// Select only public fields, including when the file comes from another app.
export function readPlan(text: string): Plan {
  const v = JSON.parse(text);
  const fail = (): never => {
    throw new Error("잘못된 템플릿");
  };
  function str(s: unknown, max = 120) {
    if (typeof s !== "string" || s.length > max || !s.trim()) return fail();
    return s;
  }
  if (
    v.version !== 1 ||
    !Array.isArray(v.lists) ||
    v.lists.length !== 4 ||
    !Number.isInteger(v.days) ||
    v.days < 1 ||
    v.days > 365 ||
    !/^[A-Z]{3}$/.test(str(v.currency))
  )
    fail();
  const lists = v.lists.map((items: unknown) => {
    if (!Array.isArray(items) || items.length > 1000) return fail();
    return items.map((r) => {
      if (!Number.isInteger(r.day) || r.day < 0 || r.day >= v.days) fail();
      return {
        stay:
          Number.isInteger(r.stay) && r.stay >= 0 && r.stay <= 720
            ? r.stay
            : undefined,
        sid: r.sid ? str(r.sid, 80) : undefined,
        anchor: r.anchor ? str(r.anchor, 80) : undefined,
        scope: ["day", "trip", "stop"].includes(r.scope) ? r.scope : undefined,
        gid: r.gid ? str(r.gid, 512) : undefined,
        kind: r.kind ? str(r.kind, 40) : undefined,
        name: str(r.name),
        day: r.day,
        note: r.note ? str(r.note, 8000) : "",
        place: r.place ? str(r.place, 300) : "",
        time: r.time ? str(r.time, 20) : "",
        img:
          typeof r.img === "string" && /^[a-z0-9]{1,24}$/.test(r.img)
            ? r.img
            : undefined,
      };
    });
  });
  return {
    tags: Array.isArray(v.tags)
      ? v.tags.slice(0, 20).map((x: unknown) => str(x, 40))
      : [],
    name: str(v.name),
    city: str(v.city),
    author: str(v.author),
    currency: v.currency,
    days: v.days,
    cover: ["food", "sea", "jiufen", "flight"].includes(v.cover)
      ? v.cover
      : "flight",
    lists,
  };
}
