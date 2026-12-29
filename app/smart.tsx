import { useState, useRef, useEffect } from "react";
import type { Point } from "../lib/places";
import type { Entry } from "../lib/alpha";
import {
  modes,
  estimate,
  sum,
  improve,
  schedule,
  parseRoute,
  duration,
  type Mode,
} from "../lib/smart";
import { Route } from "lucide-react";
const apiKey = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY;
type Result = ReturnType<typeof parseRoute>;
const detail = (x: ReturnType<typeof sum>) =>
  x.distance.toFixed(1) + " km · " + x.minutes + "분";
async function route(points: Point[], mode: Mode, signal: AbortSignal) {
  const params = new URLSearchParams({
    waypoints: points.map((p) => p.join(",")).join("|"),
    mode,
    apiKey: apiKey!,
  });
  const res = await fetch("https://api.geoapify.com/v1/routing?" + params, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  });
  if (!res.ok) throw Error("route");
  return parseRoute(await res.json(), points.length);
}
export function Smart({
  rows,
  points,
  save,
  draw,
  showOrder,
}: {
  rows: Entry[];
  points: Point[];
  save?: (items: Entry[]) => Promise<boolean>;
  showOrder: (order: number[]) => void;
  draw: (line: Point[][]) => void;
}) {
  const [mode, M] = useState<Mode>("walk"),
    [preview, P] = useState(false),
    [start, S] = useState(rows[0].time || "09:00"),
    [recalc, R] = useState(false),
    [results, D] = useState<Result[]>(),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [expanded, X] = useState(false);
  const ctl = useRef<AbortController | undefined>(undefined);
  useEffect(
    () => () => {
      ctl.current?.abort();
      showOrder([]);
      draw([]);
    },
    [],
  );
  const order = improve(
    points,
    rows.map((x) => !!(x.done || x.fixed)),
  );
  const changed = order.some((n, i) => i !== n);
  const next = order.map((i) => points[i]);
  const before = results?.[0].legs || estimate(points, mode),
    after = results?.[1]?.legs || estimate(next, mode);
  const a = sum(before),
    b = changed ? sum(after) : a;
  const list = preview ? order.map((i) => rows[i]) : rows;
  const legs = preview && changed ? after : before;
  const times = schedule(list, legs, start);
  const invalid = times.some((x) => x.late || x.overflow || x.closed);
  const slots = list.map((x, i) => ({ ...x, time: rows[i].time }));
  const checks = slots.map((x, i) =>
    x.time
      ? schedule(slots.slice(i, i + 2), legs.slice(i, i + 1), x.time)[0]
      : undefined,
  );
  async function fetchRoute() {
    B(true);
    E("");
    const c = new AbortController();
    ctl.current = c;
    try {
      const result = await Promise.all(
        (changed ? [points, next] : [points]).map((p) =>
          route(p, mode, c.signal),
        ),
      );
      if (c.signal.aborted) return;
      D(result);
      draw(result[preview && changed ? 1 : 0].lines);
    } catch {
      if (!c.signal.aborted) {
        D(undefined);
        draw([]);
      }
      if (!c.signal.aborted)
        E(
          "경로 조회가 어려워 직선 추정치를 표시해요. 교통수단이나 위치를 확인하세요.",
        );
    } finally {
      if (!c.signal.aborted) B(false);
    }
  }
  return (
    <section className="smart29">
      <button
        className="summary29"
        aria-expanded={expanded}
        onClick={() => X(!expanded)}
      >
        <Route size={19} />
        <b>동선 최적화</b>
        <span>
          {results ? "경로" : "직선"} · {detail(preview ? b : a)}{" "}
          {expanded ? "⌃" : "⌄"}
        </span>
      </button>
      {expanded && (
        <>
          <div className="tools">
            {(Object.keys(modes) as Mode[]).map((k) => (
              <button
                disabled={busy}
                key={k}
                className={mode === k ? "on" : ""}
                onClick={() => {
                  M(k);
                  D(undefined);
                  draw([]);
                  E("");
                }}
              >
                {modes[k]}
              </button>
            ))}
          </div>
          <p>
            {results
              ? "Geoapify 예상 경로 · 대기·운행 시간은 별도 확인하세요."
              : "직선거리 기준 예상치 · 도보 4, 자동차 28, 대중교통 22 km/h 가정"}
          </p>
          {apiKey && (
            <button disabled={busy} onClick={fetchRoute}>
              {busy ? "경로 계산 중…" : "실제 경로 조회"}
            </button>
          )}
          {error && <p role="alert">{error}</p>}
          <p>
            출발지와 도착지, 방문 완료 및 고정 장소는 유지합니다. 중간 순서는
            직선거리 기준으로 추천해요.
          </p>
          <div className="compare29">
            <button
              disabled={busy}
              className={!preview ? "on" : ""}
              onClick={() => {
                P(false);
                showOrder([]);
                draw(results?.[0].lines || []);
              }}
            >
              현재 순서<b>{detail(a)}</b>
            </button>
            <button
              disabled={!changed || busy}
              className={preview ? "on" : ""}
              onClick={() => {
                P(true);
                showOrder(order);
                draw(results?.[1]?.lines || []);
              }}
            >
              추천 순서<b>{detail(b)}</b>
            </button>
          </div>
          <p>
            {!changed
              ? "고정 조건에서 더 짧은 순서를 찾지 못했어요."
              : Math.abs(b.distance - a.distance).toFixed(1) +
                " km " +
                (b.distance < a.distance ? "단축" : "증가") +
                " · " +
                Math.abs(b.minutes - a.minutes) +
                "분 " +
                (b.minutes <= a.minutes ? "단축" : "증가")}
          </p>
          <label className="review29">
            <input
              type="checkbox"
              checked={recalc}
              onChange={(e) => R(e.target.checked)}
            />
            체류·이동 시간으로 방문 시각 재계산
          </label>
          {recalc && (
            <label>
              출발 시각
              <input
                type="time"
                value={start}
                onChange={(e) => S(e.target.value)}
                disabled={!!(rows[0].time && (rows[0].fixed || rows[0].done))}
              />
            </label>
          )}
          <ol>
            {list.map((x, i) => (
              <li key={i}>
                <b>
                  {(recalc ? times[i].time : rows[i].time) || "미정"}　{x.name}
                </b>{" "}
                {x.fixed || x.done ? "고정" : ""}
                <small> · 체류 {duration(x)}분</small>
                {(recalc ? times[i].closed : checks[i]?.closed) && (
                  <strong> 마감 시각 초과</strong>
                )}
                {!recalc &&
                  checks[i]?.gap !== undefined &&
                  checks[i].gap! < 0 && (
                    <strong> 다음 일정까지 {-checks[i].gap!}분 부족</strong>
                  )}
                {!recalc &&
                  checks[i]?.gap !== undefined &&
                  checks[i].gap! >= 30 && (
                    <small>다음 일정까지 {checks[i].gap}분 여유</small>
                  )}
                {recalc && times[i].late && <strong> 고정 시각 초과</strong>}
                {legs[i] && (
                  <small className="next29">
                    ↓ {modes[mode]} {detail(legs[i])}
                  </small>
                )}
              </li>
            ))}
          </ol>
          {recalc && invalid && (
            <p role="alert">
              고정 일정, 마감 시각 또는 자정을 넘겨요. 출발 시각 또는 체류
              시간을 조정하세요.
            </p>
          )}
          {save && (
            <button
              className="primary"
              disabled={
                busy || (!preview && !recalc) || (recalc && (!start || invalid))
              }
              onClick={async () => {
                if (
                  !confirm(
                    "이 날짜의 " +
                      (preview ? "방문 순서" : "일정") +
                      (recalc ? "와 시각을" : "를") +
                      " 여행방에 저장할까요?",
                  )
                )
                  return;
                B(true);
                try {
                  if (
                    await save(
                      list.map((x, i) => ({
                        ...x,
                        time: recalc ? times[i].time : rows[i].time,
                      })),
                    )
                  )
                    X(false);
                } finally {
                  B(false);
                }
              }}
            >
              여행방에 적용
            </button>
          )}
          {!save && <p>내 여행으로 복사한 뒤 적용할 수 있어요.</p>}
        </>
      )}
    </section>
  );
}
