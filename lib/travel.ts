export type Piece = { type: number; color: string };
export type Forecast = {
  date: string;
  low: number;
  high: number;
  rain: number | null;
  code: number | null;
};
export function recommend(f: Forecast) {
  const wet = (f.rain ?? 0) >= 45 || (f.code !== null && f.code >= 51);
  const cold = f.low <= 5;
  const top = f.high >= 24 ? 0 : f.high >= 17 ? 1 : 2;
  const coat = cold
    ? 3
    : f.low < 12
      ? 2
      : wet
        ? 4
        : f.low < 18 || f.high - f.low >= 10
          ? 1
          : 0;
  const tip = [
    cold
      ? "두꺼운 패딩을 챙기세요."
      : f.high >= 27
        ? "통풍이 잘되는 가벼운 상의를 추천해요."
        : f.high < 17
          ? "따뜻한 니트가 잘 맞아요."
          : "가볍게 겹쳐 입기 좋은 날이에요.",
    f.high - f.low >= 10 ? "일교차가 커서 벗기 쉬운 겉옷이 좋아요." : "",
    wet ? "우산과 물에 강한 신발을 챙기세요." : "",
  ]
    .filter(Boolean)
    .join(" ");
  const types = [
    top,
    cold ? 3 : 1,
    coat,
    cold ? 2 : 0,
    1,
    cold ? 4 : f.high >= 25 ? 1 : 0,
    !wet && f.high >= 25 ? 2 : 0,
  ];
  return { tip, wet, types };
}
export type Wear = { day_no: number; items: Piece[]; confirmed: boolean };
export type Pack = {
  key: string;
  part: number;
  type: number;
  color: string;
  days: number[];
  count: number;
};
export function pack(looks: Wear[], includeDrafts: boolean) {
  const rows = new Map<string, Pack>();
  for (const o of looks) {
    if (!includeDrafts && !o.confirmed) continue;
    o.items.slice(0, 7).forEach(({ type, color }, part) => {
      if (!type && (part === 2 || part >= 4)) return;
      const key = [part, type, color.toLowerCase()].join(":");
      const row = rows.get(key) || {
        key,
        part,
        type,
        color,
        days: [] as number[],
        count: 0,
      };
      row.days.push(o.day_no);
      row.days.sort((a, b) => a - b);
      row.count = part === 0 ? row.days.length : 1;
      rows.set(key, row);
    });
  }
  return [...rows.values()].sort(
    (a, b) => a.part - b.part || a.days[0] - b.days[0],
  );
}
type Pos = [number, number];
export function km(a: Pos, b: Pos) {
  const rad = Math.PI / 180;
  return (
    12742 *
    Math.asin(
      Math.min(
        1,
        Math.sqrt(
          Math.sin(((a[0] - b[0]) * rad) / 2) ** 2 +
            Math.cos(a[0] * rad) *
              Math.cos(b[0] * rad) *
              Math.sin(((a[1] - b[1]) * rad) / 2) ** 2,
        ),
      ),
    )
  );
}
// Prefer the densest walkable area, keeping distant flights available in full view.
export function localPoints(points: Pos[]) {
  if (points.length < 2) return points;
  let best: Pos[] = [];
  for (const pivot of points.slice(0, 120)) {
    const near = points.filter((x) => km(x, pivot) <= 8);
    if (near.length > best.length) best = near;
  }
  return best.length === 1 && points.length > 1
    ? [points[points.length - 1]]
    : best;
}
