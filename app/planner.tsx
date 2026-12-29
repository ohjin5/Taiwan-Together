import { CalendarShare, Timetable } from "./overview";
import { shades } from "../lib/route";
import { useRef, useState } from "react";
import { dateAt, Entry, Plan, Trip, uid } from "../lib/alpha";
import {
  stops,
  reorder,
  exchange,
  removeStop,
  link,
  categories,
} from "../lib/route";
import { googleLink } from "../lib/places";
import { RouteMap, SearchPlace, Pin } from "./maps";
import {
  ArrowDown,
  ArrowUp,
  MapPinned,
  PenLine,
  Plus,
  Star,
} from "lucide-react";
export function Dashboard({
  t,
  total,
  go,
}: {
  t: Trip;
  total: number;
  go: (tab: number, day: number) => void;
}) {
  const today = new Date().toLocaleDateString("sv-SE");
  const day = Math.max(
    0,
    Math.min(t.days - 1, (Date.parse(today) - Date.parse(t.start)) / 86400000),
  );
  const route = stops(t.lists[0], day);
  const metrics = [
    ["방문 일정", 0],
    ["준비물", 2],
    ["예약", 4],
  ] as const;
  return (
    <section className="dash">
      <p>
        {t.tags?.join("  ·  ")}{" "}
        {today < t.start
          ? "출발까지 " +
            (Date.parse(t.start) - Date.parse(today)) / 86400000 +
            "일"
          : today > dateAt(t.start, t.days - 1)
            ? "지난 여행"
            : "여행 중"}
      </p>
      <button className="trip30" onClick={() => go(0, -1)}>
        <MapPinned size={22} />
        <span>
          전체 동선과 시간표
          <small>
            {t.days}일간 방문지 {t.lists[0].filter((x) => !x.scope).length}곳
          </small>
        </span>
        ›
      </button>
      <div className="stats">
        {metrics.map(([name, i]) => {
          const list = t.lists[i].filter((x) => !x.scope),
            n = list.filter((x) => x.done).length;
          return (
            <button key={i} onClick={() => go(i, i === 0 ? -1 : day)}>
              {name}
              <b>
                {n} / {list.length}
              </b>
              <progress value={n} max={list.length || 1} />
            </button>
          );
        })}
        <button onClick={() => go(5, day)}>
          총 지출<b>{Math.round(total).toLocaleString()}원</b>
          <small>예산 {t.budget.toLocaleString()}원</small>
        </button>
      </div>
      <div className="panel">
        <div className="line">
          <strong>
            Day {day + 1} · {dateAt(t.start, day)}
          </strong>
          <button onClick={() => go(0, day)}>일정과 지도 ›</button>
        </div>
        {route.slice(0, 4).map((r, i) => (
          <p key={i}>
            <em>{r.time || "미정"}</em>　{r.name}
          </p>
        ))}
        {!route.length && <p>첫 방문 장소를 추가해 보세요.</p>}
        <button onClick={() => go(3, day)}>
          코디 ·{" "}
          {t.lists[3].find((r) => r.day === day)?.name || "드레스코드 정하기"}
        </button>
      </div>
      <button onClick={() => go(0, -1)}>
        <MapPinned />
        전체 일정 · 후보 {t.lists[0].filter((x) => x.scope).length}곳
      </button>
    </section>
  );
}
type Editor = {
  r: Entry;
  source?: Entry;
  parent?: Entry;
  rev?: number;
  src: number;
  par: number;
};
export function Planner({
  plan,
  room,
  day,
  initialCandidates,
  votes,
  me,
  vote,
  setDay,
  save,
}: {
  plan: Plan;
  room?: Trip;
  day: number;
  initialCandidates: boolean;
  votes: { sid: string; voter: string }[];
  me: string;
  vote: (id: string, on: boolean) => void;
  setDay: (i: number) => void;
  save: (rows: Entry[]) => Promise<boolean>;
}) {
  const list = plan.lists[0],
    days = Array.from({ length: plan.days }, (_, i) => i);
  const [view, View] = useState<"map" | "grid" | "list">(
    initialCandidates ? "list" : "map",
  );
  const [only, O] = useState(initialCandidates),
    [include, H] = useState(false),
    [focus, P] = useState(-1),
    [edit, E] = useState<Editor>(),
    [byDay, B] = useState(day < 0),
    [scope, C] = useState("");
  const drag = useRef<Entry | null>(null);
  const visible = day < 0 ? days : [day],
    alts = list.filter(
      (x) => x.scope && (day < 0 || x.day === day || x.scope === "trip"),
    );
  const pins: Pin[] = visible.flatMap((d) =>
    stops(list, d).map((r, i) => ({
      r,
      id: list.indexOf(r),
      label: String(i + 1),
    })),
  );
  if (day < 0) pins.forEach((pin, i) => (pin.label = String(i + 1)));
  if (include || only)
    alts.forEach((r) => pins.push({ r, id: list.indexOf(r), label: "☆" }));
  function start(r: Entry, source?: Entry, parent?: Entry) {
    C(r.scope || "");
    E({
      r,
      source,
      parent,
      rev: room?.rev,
      src: source ? list.indexOf(source) : -1,
      par: parent ? list.indexOf(parent) : -1,
    });
  }
  function pick(i: number) {
    P(i);
    O(!!list[i].scope);
    requestAnimationFrame(() =>
      document
        .getElementById("route" + i)
        ?.scrollIntoView({ block: "center", behavior: "smooth" }),
    );
  }
  function select(i: number) {
    View("map");
    P(i);
    requestAnimationFrame(() =>
      document
        .querySelector(".mapBox")
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
    );
  }
  function shift(from: Entry, to: Entry) {
    if (from !== to) save(reorder(list, from, to));
  }
  function card(r: Entry, i: number, seq: Entry[]) {
    const index = list.indexOf(r),
      prev = seq[i - 1];
    const alternatives = list.filter(
      (x) => x.scope === "stop" && x.anchor === r.sid,
    );
    return (
      <div
        key={index}
        id={"route" + index}
        className={"stop " + (focus === index ? "selected" : "")}
        draggable={!!room && !r.scope}
        onDragStart={() => (drag.current = r)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (drag.current && drag.current.day === r.day && !r.scope)
            shift(drag.current, r);
          drag.current = null;
        }}
        onDragEnd={() => (drag.current = null)}
      >
        {prev && (
          <a
            className="leg"
            href={link(r, plan.city, prev)}
            target="_blank"
            rel="noreferrer"
          >
            ↳ {prev.name}에서 길찾기 ↗
          </a>
        )}
        <div className="stopLine">
          <button className="number" onClick={() => select(index)}>
            {r.scope
              ? "☆"
              : day < 0
                ? pins.find((p) => p.id === index)?.label
                : i + 1}
          </button>
          <button className="stopTitle" onClick={() => select(index)}>
            <small>
              {r.scope
                ? r.scope === "trip"
                  ? "여행 전체"
                  : r.scope === "stop"
                    ? "대체 · " + list.find((x) => x.sid === r.anchor)?.name
                    : "Day " + (r.day + 1)
                : r.time || "시간 미정"}
              　{r.kind}
              {!r.scope && " · " + (r.stay ?? 60) + "분"}
              {r.fixed && " · 고정"}
              {typeof r.closes === "string" &&
                r.closes &&
                " · " + r.closes + " 마감"}
            </small>
            <strong>
              {r.done ? "✓ " : ""}
              {r.name}
            </strong>
          </button>
          {r.img && <img alt="" src={"/" + r.img + ".webp"} />}
          {room && (
            <button aria-label="장소 수정" onClick={() => start(r, r)}>
              <PenLine size={16} />
            </button>
          )}
        </div>
        {r.note && <p>{r.note}</p>}
        <div className="tools">
          <a
            href={
              r.original && googleLink(r.original)
                ? r.original
                : link(r, plan.city)
            }
            target="_blank"
            rel="noreferrer"
          >
            Google 지도 · 리뷰 ↗
          </a>
          {room && !r.scope && (
            <>
              <button
                onClick={() =>
                  save(list.map((x) => (x === r ? { ...r, done: !r.done } : x)))
                }
              >
                {r.done ? "방문 취소" : "방문 완료"}
              </button>
              <button
                onClick={() =>
                  start(
                    {
                      name: "",
                      day: r.day,
                      scope: "stop",
                      anchor: r.sid || uid(),
                    },
                    undefined,
                    r,
                  )
                }
              >
                + 대체 후보
              </button>
              <button
                aria-label="위로"
                disabled={!prev}
                onClick={() => shift(r, prev)}
              >
                <ArrowUp size={15} />
              </button>
              <button
                aria-label="아래로"
                disabled={!seq[i + 1]}
                onClick={() => shift(r, seq[i + 1])}
              >
                <ArrowDown size={15} />
              </button>
            </>
          )}
          {room && r.scope && (
            <>
              {r.sid ? (
                (() => {
                  const group = votes.filter((v) => v.sid === r.sid),
                    mine = group.some((v) => v.voter === me);
                  return (
                    <button
                      className={mine ? "on" : ""}
                      onClick={() => vote(r.sid!, !mine)}
                    >
                      {mine ? "투표 취소" : "투표"} · {group.length}표
                    </button>
                  );
                })()
              ) : (
                <small>수정 후 저장하면 투표할 수 있어요.</small>
              )}
              <button
                onClick={() =>
                  start(
                    {
                      ...r,
                      scope: undefined,
                      anchor: undefined,
                      day: day < 0 ? r.day : day,
                    },
                    r,
                  )
                }
              >
                일정에 넣기
              </button>
              <select
                aria-label="교체할 일정"
                value=""
                onChange={(e) => {
                  const target = list[+e.target.value];
                  if (
                    confirm(target.name + " 대신 " + r.name + "을 방문할까요?")
                  )
                    save(exchange(list, target, r));
                }}
              >
                <option value="" disabled>
                  일정과 교체
                </option>
                {pins
                  .filter((x) => !x.r.scope)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      D{x.r.day + 1} · {x.r.name}
                    </option>
                  ))}
              </select>
            </>
          )}
        </div>
        {!!alternatives.length && (
          <details>
            <summary>후보 장소 보기 · {alternatives.length}</summary>
            {alternatives.map((x) => (
              <div className="tools" key={list.indexOf(x)}>
                <button onClick={() => pick(list.indexOf(x))}>
                  ☆ {x.name}
                </button>
                {room && (
                  <button onClick={() => save(exchange(list, r, x))}>
                    이곳으로 변경
                  </button>
                )}
              </div>
            ))}
          </details>
        )}
      </div>
    );
  }
  return (
    <section className="planner">
      <div className="views30">
        <button
          className={view === "map" ? "on" : ""}
          onClick={() => View("map")}
        >
          지도
        </button>
        <button
          className={view === "grid" ? "on" : ""}
          onClick={() => {
            View("grid");
            setDay(-1);
            P(-1);
            B(true);
            O(false);
          }}
        >
          전체 시간표
        </button>
        <button
          className={view === "list" ? "on" : ""}
          onClick={() => View("list")}
        >
          목록
        </button>
        {room && (
          <CalendarShare
            key={room.id + ":" + room.rev + ":" + day}
            room={room}
            day={day}
          />
        )}
      </div>
      {view === "grid" ? (
        <Timetable
          plan={plan}
          room={room}
          choose={(d, i) => {
            setDay(d);
            B(false);
            View("map");
            P(i ?? -1);
            requestAnimationFrame(() =>
              document
                .querySelector(".planner")
                ?.scrollIntoView({ block: "start" }),
            );
          }}
        />
      ) : (
        <>
          <div className="days">
            {[-1, ...days].map((d) => (
              <button
                key={d}
                style={
                  d >= 0 && day < 0
                    ? { borderBottom: "3px solid " + shades[d % 8] }
                    : undefined
                }
                className={day === d ? "on" : ""}
                onClick={() => {
                  setDay(d);
                  B(d < 0);
                  P(-1);
                }}
              >
                {d < 0
                  ? "전체 일정"
                  : "Day " +
                    (d + 1) +
                    (room ? " · " + dateAt(room.start, d).slice(5) : "")}
              </button>
            ))}
          </div>
          {view === "map" && (
            <>
              <div className="tools">
                <button
                  className={include ? "on" : ""}
                  onClick={() => H(!include)}
                  disabled={only}
                >
                  <Star size={14} />
                  후보 {include || only ? "표시 중" : "숨김"}
                </button>
                <button onClick={() => B(!byDay)}>
                  색상 · {byDay ? "날짜별" : "유형별"}
                </button>
                <details className="legend29">
                  <summary>지도 범례</summary>
                  <div className="legend">
                    {(byDay
                      ? visible.slice(0, 8).map((d) => "Day " + (d + 1))
                      : categories
                    ).map((name, i) => (
                      <span
                        key={name}
                        style={{
                          borderColor: shades[byDay ? visible[i] % 8 : i],
                        }}
                      >
                        {name}
                      </span>
                    ))}
                  </div>
                </details>
              </div>
              <RouteMap
                day={day}
                rev={room?.rev}
                apply={
                  room
                    ? async (items) => {
                        const next = [
                          ...list.filter((x) => x.scope || x.day !== day),
                          ...items,
                        ];
                        const ok = await save(next);
                        if (ok) {
                          P(-1);
                          O(false);
                        }
                        return ok;
                      }
                    : undefined
                }
                pins={pins}
                city={plan.city}
                focus={focus}
                onPick={pick}
                onPlace={
                  room
                    ? (point) =>
                        start({
                          name: "",
                          place: point,
                          day: Math.max(0, day),
                          scope: day < 0 ? "trip" : "day",
                        })
                    : undefined
                }
                byDay={byDay}
              />
            </>
          )}
          <div className="line">
            <div className="tools">
              <button className={!only ? "on" : ""} onClick={() => O(false)}>
                일정 {pins.filter((p) => !p.r.scope).length}
              </button>
              <button className={only ? "on" : ""} onClick={() => O(true)}>
                후보 장소 {alts.length}
              </button>
            </div>
            {room && (
              <button
                className="primary"
                onClick={() =>
                  start({
                    day: Math.max(day, 0),
                    name: "",
                    scope: only ? (day < 0 ? "trip" : "day") : undefined,
                  })
                }
              >
                <Plus size={15} />
                추가
              </button>
            )}
          </div>
          {only ? (
            <>
              <small>
                가고 싶은 후보마다 한 표씩 선택하세요. 이름이나 주소를 바꾸면
                투표가 초기화돼요.
              </small>
              {!alts.length && <p>가고 싶은 장소를 저장해 보세요.</p>}
              {alts.map((r, i) => card(r, i, []))}
            </>
          ) : (
            visible.map((d) => {
              const seq = stops(list, d);
              return (
                <details open key={d} className="dayBlock">
                  <summary>
                    Day {d + 1}　{room && dateAt(room.start, d)} · {seq.length}
                    곳
                  </summary>
                  {!seq.length && <p>등록된 일정이 없어요.</p>}
                  {seq.map((r, i) => card(r, i, seq))}
                </details>
              );
            })
          )}
        </>
      )}
      {edit && (
        <div className="shade">
          <form
            role="dialog"
            onSubmit={async (e) => {
              e.preventDefault();
              if (edit.rev !== room?.rev) {
                alert("일정이 변경되었습니다. 다시 열어주세요.");
                E(undefined);
                return;
              }
              const data = new FormData(e.currentTarget),
                get = (key: string) => String(data.get(key) || "").trim();
              const source = list[edit.src],
                parent = list[edit.par];
              if (!get("name")) return;
              if (get("original") && !googleLink(get("original"))) {
                alert("Google 지도 링크를 확인해주세요.");
                return;
              }
              const r: Entry = {
                ...edit.r,
                sid: edit.r.sid || uid(),
                name: get("name"),
                place: get("place"),
                original: get("original") || undefined,
                gid: get("gid") || undefined,
                kind: get("kind"),
                stay: scope ? undefined : Number(get("stay")),
                closes: scope ? undefined : get("closes") || undefined,
                fixed: !scope && get("fixed") === "on",
                note: get("note"),
                day: scope === "stop" ? edit.r.day : +get("day"),
                time: scope ? undefined : get("time"),
                scope: (scope as Entry["scope"]) || undefined,
                anchor: scope === "stop" ? edit.r.anchor : undefined,
              };
              const next = list.map((x) =>
                x === source
                  ? r
                  : x === parent
                    ? { ...x, sid: r.anchor }
                    : source?.sid && x.anchor === source.sid
                      ? { ...x, day: r.day }
                      : x,
              );
              if (!source) next.push(r);
              if (await save(next)) {
                E(undefined);
                O(!!r.scope && !parent);
                if (day >= 0 && r.scope !== "trip") setDay(r.day);
              }
            }}
          >
            <div className="line">
              <h2>{scope ? "후보 장소" : "방문 장소"}</h2>
              <button type="button" onClick={() => E(undefined)}>
                닫기
              </button>
            </div>
            <SearchPlace initial={edit.r.gid} original={edit.r.original} />
            <label>
              장소 이름
              <input
                required
                maxLength={100}
                name="name"
                defaultValue={edit.r.name}
              />
            </label>
            <label>
              주소 또는 지도 검색어
              <input
                name="place"
                defaultValue={edit.r.place}
                placeholder="주소 또는 위도,경도"
              />
            </label>
            {scope && scope !== "stop" && (
              <label>
                저장 범위
                <select value={scope} onChange={(e) => C(e.target.value)}>
                  <option value="trip">여행 전체</option>
                  <option value="day">날짜별</option>
                </select>
              </label>
            )}
            {scope !== "stop" && scope !== "trip" && (
              <label>
                방문일
                <select name="day" defaultValue={edit.r.day}>
                  {days.map((d) => (
                    <option value={d} key={d}>
                      Day {d + 1}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!scope && (
              <label>
                시간
                <input type="time" name="time" defaultValue={edit.r.time} />
              </label>
            )}
            {!scope && (
              <>
                <label>
                  체류 시간 (분)
                  <input
                    type="number"
                    name="stay"
                    min="0"
                    max="720"
                    required
                    defaultValue={edit.r.stay ?? 60}
                  />
                </label>
                <label>
                  마감 시각 (선택 · 현지 기준)
                  <input
                    type="time"
                    name="closes"
                    defaultValue={
                      typeof edit.r.closes === "string" ? edit.r.closes : ""
                    }
                  />
                </label>
                <label className="review29">
                  <input
                    type="checkbox"
                    name="fixed"
                    defaultChecked={!!edit.r.fixed}
                  />
                  동선 최적화에서 순서와 시각 고정
                </label>
              </>
            )}
            <label>
              장소 유형
              <select name="kind" defaultValue={edit.r.kind}>
                {categories.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              메모
              <textarea name="note" defaultValue={edit.r.note} />
            </label>
            {edit.source && (
              <button
                type="button"
                className="danger"
                onClick={async () => {
                  if (edit.rev !== room?.rev) {
                    E(undefined);
                    return;
                  }
                  if (
                    confirm("삭제할까요? 연결된 후보는 날짜별로 보관합니다.") &&
                    (await save(removeStop(list, list[edit.src])))
                  )
                    E(undefined);
                }}
              >
                삭제
              </button>
            )}
            <button className="primary">저장</button>
          </form>
        </div>
      )}
    </section>
  );
}
