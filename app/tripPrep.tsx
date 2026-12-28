import { useState, useEffect, useRef } from "react";
import {
  CloudSun,
  CloudRain,
  Snowflake,
  Luggage,
  Minus,
  Plus,
} from "lucide-react";
import {
  pack,
  recommend,
  localPoints,
  Forecast,
  Piece,
  Wear,
} from "../lib/travel";
import { coords, Point } from "../lib/places";
import { Trip, dateAt } from "../lib/alpha";
import { client } from "../lib/beta";
import { Animal } from "./animals";
import { palette } from "../lib/model";
type City = {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
  admin1?: string;
};
const cities: Record<string, string> = {
  타이베이: "Taipei",
  타이페이: "Taipei",
  제주: "Jeju",
  제주도: "Jeju",
  오사카: "Osaka",
  도쿄: "Tokyo",
};
const known: Record<string, Point> = {
  Taipei: [25.05306, 121.52639],
  Jeju: [33.5, 126.53],
  Osaka: [34.69, 135.5],
  Tokyo: [35.68, 139.69],
};
const forecasts = new Map<string, { until: number; rows: Forecast[] }>();
async function getWeather(lat: number, lon: number, signal: AbortSignal) {
  const key = lat.toFixed(2) + "," + lon.toFixed(2);
  const cached = forecasts.get(key);
  if (cached && cached.until > Date.now()) return cached.rows;
  const res = await fetch(
    "https://api.open-meteo.com/v1/forecast?" +
      new URLSearchParams({
        latitude: lat.toFixed(2),
        longitude: lon.toFixed(2),
        timezone: "auto",
        forecast_days: "16",
        daily:
          "temperature_2m_min,temperature_2m_max,precipitation_probability_max,weather_code",
      }),
    { signal },
  );
  if (!res.ok) throw Error();
  const { daily: d } = await res.json();
  const rows: Forecast[] = d.time
    .map((date: string, i: number) => ({
      date,
      low: d.temperature_2m_min[i],
      high: d.temperature_2m_max[i],
      rain: d.precipitation_probability_max[i],
      code: d.weather_code[i],
    }))
    .filter((f: Forecast) => Number.isFinite(f.low) && Number.isFinite(f.high));
  forecasts.set(key, { until: Date.now() + 1800000, rows });
  return rows;
}
async function lookup(city: string, signal?: AbortSignal): Promise<City[]> {
  const res = await fetch(
    "https://geocoding-api.open-meteo.com/v1/search?" +
      new URLSearchParams({
        name: cities[city] || city,
        count: "5",
        language: "ko",
      }),
    { signal },
  );
  if (!res.ok) throw Error();
  return (await res.json()).results || [];
}
export function Weather({
  room,
  day,
  base,
  animal,
  apply,
  options,
}: {
  room: Trip;
  day: number;
  base: Piece[];
  animal: number;
  apply: (items: Piece[]) => void;
  options: string[][];
}) {
  const date = dateAt(room.start, day);
  const [overrides, override] = useState<Record<number, City>>({}),
    [query, Q] = useState(""),
    [results, H] = useState<City[]>([]),
    [editing, E] = useState(false),
    [error, err] = useState(""),
    [retry, R] = useState(0);
  const [info, I] = useState<{
    label: string;
    forecast?: Forecast;
    msg?: string;
  }>();
  const first = room.city.split(/[,，]/)[0].trim();
  const city = first.replace(
    /^(대만|일본|대한민국|한국|태국|미국|베트남|프랑스|영국)\s+/,
    "",
  );
  const points = room.lists[0]
    .filter((x) => x.day === day && !x.scope)
    .map((x) => coords(x.place))
    .filter((x): x is Point => !!x);
  const pos = localPoints(points)[0],
    pick = overrides[day];
  useEffect(() => {
    const ctl = new AbortController();
    E(false);
    I(undefined);
    H([]);
    err("");
    async function refresh() {
      const point = pos || known[cities[city] || city];
      const target =
        pick ||
        (point
          ? {
              latitude: point[0],
              longitude: point[1],
              name: pos
                ? "일정 좌표 " + point.map((n) => n.toFixed(2)).join(", ")
                : city,
              country: "",
            }
          : (await lookup(city, ctl.signal))[0]);
      if (!target) throw Error();
      const label = [target.country, target.name].filter(Boolean).join(" ");
      const rows = await getWeather(
        target.latitude,
        target.longitude,
        ctl.signal,
      );
      const forecast = rows.find((x) => x.date === date);
      if (!ctl.signal.aborted)
        I({
          label,
          forecast,
          msg: forecast
            ? ""
            : date < (rows[0]?.date || "")
              ? "지난 날짜의 예보는 제공되지 않아요."
              : "아직 예보가 없어요. 현지 오늘부터 최대 16일간 제공됩니다.",
        });
    }
    refresh().catch(() => {
      if (!ctl.signal.aborted)
        I({
          label: city,
          msg: "예보를 불러오지 못했어요. 도시를 검색하거나 다시 시도하세요.",
        });
    });
    return () => ctl.abort();
  }, [date, city, pick, pos?.[0], pos?.[1], retry]);
  const f = info?.forecast,
    rec = f && recommend(f);
  const clothes = base.map((x, i) => ({ ...x, type: rec?.types[i] ?? x.type }));
  const Icon = f && f.low <= 0 ? Snowflake : rec?.wet ? CloudRain : CloudSun;
  return (
    <section className="forecast">
      <div className="line">
        <b>
          <Icon size={19} /> {info?.label || city} · {date.slice(5)}
        </b>
        <button
          onClick={() => {
            E(!editing);
            Q("");
          }}
        >
          도시 변경
        </button>
      </div>
      {editing && (
        <>
          <form
            className="cityLookup"
            onSubmit={async (e) => {
              e.preventDefault();
              err("");
              try {
                const hits = await lookup(query.trim());
                H(hits);
                if (!hits.length) err("다른 도시명으로 검색하세요.");
              } catch {
                err("검색 실패");
              }
            }}
          >
            <input
              required
              placeholder="도시 이름"
              value={query}
              onChange={(e) => Q(e.target.value)}
            />
            <button>검색</button>
          </form>
          <small>이 화면에서 선택한 날짜의 예보만 바뀝니다.</small>
          {results.map((h, i) => (
            <button
              key={i}
              onClick={() => override({ ...overrides, [day]: h })}
            >
              {[h.country, h.admin1, h.name].filter(Boolean).join(" · ")}
            </button>
          ))}
          {error}
        </>
      )}
      {f && rec ? (
        <div className="suggest">
          <div>
            <strong>
              {Math.round(f.low)}° / {Math.round(f.high)}°C
            </strong>
            　강수 {f.rain == null ? "정보 없음" : f.rain + "%"}
            <p>{rec.tip}</p>
            <small>
              {rec.types
                .slice(0, 4)
                .map((t, i) => options[i][t])
                .filter((x) => x !== "없음")
                .join(" · ")}
            </small>
            <button className="primary" onClick={() => apply(clothes)}>
              추천 코디 입어보기
            </button>
          </div>
          <Animal type={animal} outfit={{ id: "forecast", items: clothes }} />
        </div>
      ) : (
        <p>
          {info?.msg || "현지 날씨를 확인하고 있어요…"}
          {info?.msg && <button onClick={() => R(retry + 1)}>다시 확인</button>}
        </p>
      )}
      <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
        Weather by Open-Meteo ↗
      </a>
    </section>
  );
}
type Saved = Record<string, { quantity: number | null; packed: number }>;
export function Packing({
  room,
  looks,
  options,
  parts,
}: {
  room: Trip;
  looks: Wear[];
  options: string[][];
  parts: string[];
}) {
  const [state, S] = useState<Saved>(),
    [include, D] = useState(true),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  const n = useRef(0);
  async function sync(
    op = "list",
    arg: { key?: string; quantity?: number | null; packed?: number } = {},
  ) {
    const before = state;
    if (op === "set" && state && arg.key)
      S({
        ...state,
        [arg.key]: { quantity: arg.quantity ?? null, packed: arg.packed ?? 0 },
      });
    const ticket = ++n.current;
    B(true);
    const { data, error } = await client!.rpc("tt_packing", {
      rid: room.id,
      op,
      arg,
    });
    if (n.current !== ticket) return;
    B(false);
    if (error) {
      S(before);
      M("저장 상태를 확인하지 못했어요. 다시 시도해주세요.");
      return;
    }
    M("");
    S(data);
  }
  useEffect(() => {
    sync();
    return () => {
      n.current++;
    };
  }, [room.id]);
  const rows = pack(looks, include).map((r) => {
    const s = state?.[r.key];
    const qty = s?.quantity ?? r.count;
    return { ...r, qty, done: (s?.packed || 0) >= qty };
  });
  const count = rows.filter((r) => r.done).length;
  const missing =
    room.days - looks.filter((x) => include || x.confirmed).length;
  return (
    <section className="pack panel">
      <div className="line">
        <h3>
          <Luggage size={20} /> 내 짐싸기
        </h3>
        <b>
          {count} / {rows.length}종 완료
        </b>
      </div>
      {busy && <small role="status">동기화 중…</small>}
      <progress max={rows.length || 1} value={count} />
      <label>
        <input type="checkbox" checked={include} onChange={() => D(!include)} />{" "}
        고민 중인 코디도 포함
      </label>
      <p>
        내 코디에서 종류와 색상이 같은 옷을 묶었어요. 상의는 하루 한 벌,
        나머지는 재사용 기준이에요. 수량과 체크는 나만 볼 수 있어요.
      </p>
      {missing > 0 && (
        <small>반영할 코디가 없는 날이 {missing}일 있어요.</small>
      )}
      {msg && <button onClick={() => sync()}>{msg}</button>}
      {state &&
        parts.slice(0, 7).map((p, i) => {
          const group = rows.filter((x) => x.part === i);
          if (!group.length) return null;
          return (
            <section key={p}>
              <h4>{p}</h4>
              {group.map((r) => {
                function change(qty: number) {
                  sync("set", {
                    key: r.key,
                    quantity: qty,
                    packed: r.done ? Math.min(r.qty, qty) : 0,
                  });
                }
                return (
                  <div className="packRow" key={r.key}>
                    <label>
                      <input
                        aria-label={options[i][r.type] + " 챙김"}
                        type="checkbox"
                        disabled={busy}
                        checked={r.done}
                        onChange={() =>
                          sync("set", {
                            key: r.key,
                            quantity: state[r.key]?.quantity,
                            packed: r.done ? 0 : r.qty,
                          })
                        }
                      />
                      <span>
                        <b
                          style={{
                            textDecoration: r.done ? "line-through" : "none",
                          }}
                        >
                          <i style={{ background: r.color }} />
                          {options[i][r.type]}
                        </b>
                        <small>
                          {[
                            "핑크",
                            "블랙",
                            "화이트",
                            "아이보리",
                            "베이지",
                            "브라운",
                            "그레이",
                            "네이비",
                            "블루",
                            "그린",
                            "레드",
                            "라벤더",
                          ][palette.indexOf(r.color)] || r.color}{" "}
                          · Day {r.days.map((x) => x + 1).join(", ")}
                        </small>
                      </span>
                    </label>
                    <div>
                      <button
                        aria-label={p + " 줄이기"}
                        disabled={busy || r.qty <= 1}
                        onClick={() => change(r.qty - 1)}
                      >
                        <Minus size={15} />
                      </button>
                      {r.qty}
                      <button
                        aria-label={p + " 늘리기"}
                        disabled={busy || r.qty >= 365}
                        onClick={() => change(r.qty + 1)}
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })}
      {!!rows.length && (
        <button
          disabled={busy}
          onClick={() =>
            confirm("내 짐 수량과 체크를 자동 추천 상태로 되돌릴까요?") &&
            sync("reset")
          }
        >
          수량과 체크 초기화
        </button>
      )}
    </section>
  );
}
