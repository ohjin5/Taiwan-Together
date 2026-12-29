import { useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import type * as Leaf from "leaflet";
import { client } from "../lib/beta";
import { dateAt, type Profile, type Trip } from "../lib/alpha";
import { coords, type Point } from "../lib/places";
import { km } from "../lib/travel";
import { Animal } from "./animals";
import { MapPin, Navigation } from "lucide-react";

type MemberPoint = {
  who: string;
  lat: number;
  lon: number;
  updated: string;
  accuracy: number;
};
type Meeting = {
  id: string;
  lat: number;
  lon: number;
  title: string;
  local_time: string;
  arrived: string[];
};
type Snapshot = {
  server: string;
  meeting: Meeting | null;
  positions: MemberPoint[];
};
const key = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY;
function distance(a: Point, b: Point) {
  const d = km(a, b);
  return d < 1 ? Math.round(d * 1000) + "m" : d.toFixed(1) + "km";
}
export function Live({
  room,
  me,
  people,
}: {
  room: Trip;
  me: string;
  people: Profile[];
}) {
  const [snap, S] = useState<Snapshot>(),
    [err, E] = useState(""),
    [until, U] = useState(0),
    [clock, C] = useState(Date.now()),
    [pick, P] = useState<Point>(),
    [title, T] = useState(""),
    [ready, R] = useState(false),
    [edit, A] = useState(false),
    [busy, B] = useState(false);
  const owner = room.members[0] === me;
  const host = useRef<HTMLDivElement>(null),
    view = useRef<Leaf.Map | null>(null),
    layer = useRef<Leaf.LayerGroup | null>(null),
    lib = useRef<typeof Leaf | null>(null),
    editing = useRef(false),
    seq = useRef(0),
    delta = useRef(0);
  editing.current = edit;
  const pins = room.lists[0].filter((x) => !x.scope && coords(x.place));
  const meeting = snap?.meeting,
    points = (snap?.positions || []).filter(
      (p) => Date.parse(p.updated) + 60000 > clock + delta.current,
    );
  const mine = points.find((p) => p.who === me);
  const name = (id: string) =>
    people.find((x) => x.id === id)?.name || "동행자";
  const avatar = (id: string) => people.find((x) => x.id === id)?.animal || 0;
  async function request(op = "list", arg: object = {}) {
    const n = ++seq.current;
    const { data, error } = await client!.rpc("tt_live", {
      room: room.id,
      op,
      arg,
    });
    if (error) {
      if (n === seq.current) {
        S(undefined);
        E("위치 정보를 불러오지 못했습니다. 연결과 권한을 확인하세요.");
      }
      return false;
    }
    if (n === seq.current) {
      delta.current = Date.parse(data.server) - Date.now();
      S(data);
    }
    return true;
  }
  useEffect(() => {
    let alive = true;
    async function refresh() {
      if (!document.hidden && alive) await request();
    }
    function visibility() {
      if (document.hidden) {
        U(0);
        S(undefined);
      } else void refresh();
    }
    void refresh();
    const timer = setInterval(refresh, 5000),
      tick = setInterval(() => C(Date.now()), 1000);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", visibility);
    return () => {
      alive = false;
      seq.current++;
      clearInterval(timer);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", visibility);
    };
  }, [room.id]);
  useEffect(() => {
    if (!until) return;
    let dead = false,
      sending = false,
      last = 0;
    function send() {
      if (dead || sending || document.hidden || Date.now() >= until) return;
      sending = true;
      navigator.geolocation.getCurrentPosition(
        async (p) => {
          if (dead || document.hidden || Date.now() >= until) return;
          const { latitude: lat, longitude: lon, accuracy } = p.coords;
          if (Date.now() - p.timestamp > 30000) {
            sending = false;
            return;
          }
          last = Date.now();
          const ok = await request("position", {
            lat,
            lon,
            accuracy: Math.ceil(accuracy),
          });
          sending = false;
          if (dead) {
            void request("stop");
            return;
          }
          if (!ok) U(0);
        },
        () => {
          if (!dead) {
            U(0);
            E(
              "위치를 확인할 수 없어 공유를 중지했습니다. 위치 권한과 GPS를 확인하세요.",
            );
          }
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 3000 },
      );
    }
    send();
    const t = setInterval(() => {
      if (Date.now() >= until || document.hidden) U(0);
      else if (Date.now() - last >= 10000) send();
    }, 1000);
    return () => {
      dead = true;
      clearInterval(t);
      void request("stop");
    };
  }, [until, room.id]);
  useEffect(() => {
    let alive = true;
    import("leaflet")
      .then((l) => {
        if (!alive || !host.current) return;
        lib.current = l;
        const v = l
          .map(host.current)
          .setView(coords(pins[0]?.place) || [30, 120], pins.length ? 13 : 3);
        view.current = v;
        layer.current = l.layerGroup().addTo(v);
        l.tileLayer(
          key
            ? "https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=" +
                encodeURIComponent(key)
            : "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          {
            attribution:
              (key
                ? '<a href="https://www.geoapify.com/">Geoapify</a> · '
                : "") +
              '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          },
        ).addTo(v);
        v.on("click", (ev) => {
          if (editing.current && owner)
            P([ev.latlng.lat, ev.latlng.wrap().lng]);
        });
        R(true);
      })
      .catch(() => E("지도 로딩에 실패했어요."));
    return () => {
      alive = false;
      view.current?.remove();
      view.current = null;
    };
  }, [room.id, owner]);
  const framing = useRef("");
  function fit() {
    const all: Point[] = points.map((x) => [x.lat, x.lon]);
    if (meeting) all.push([meeting.lat, meeting.lon]);
    if (pick) all.push(pick);
    if (all.length)
      view.current?.fitBounds(all, { padding: [36, 48], maxZoom: 16 });
  }
  const signature = JSON.stringify([
    points,
    meeting,
    pick,
    ready,
    room.members.map((x) => [name(x), avatar(x)]),
  ]);
  useEffect(() => {
    const g = layer.current,
      l = lib.current;
    if (!g || !l || !ready) return;
    g.clearLayers();
    const roots: Root[] = [];
    for (const x of points) {
      const div = document.createElement("div"),
        root = createRoot(div);
      roots.push(root);
      root.render(
        <div className="face31">
          <Animal type={avatar(x.who)} face />
        </div>,
      );
      const label = document.createElement("span");
      label.textContent = name(x.who);
      l.marker([x.lat, x.lon], {
        icon: l.divIcon({
          html: div,
          className: "person31",
          iconSize: [38, 38],
        }),
      })
        .bindTooltip(label, {
          direction: "bottom",
          permanent: true,
          offset: [0, 14],
        })
        .addTo(g);
    }
    const center =
      pick || (meeting ? ([meeting.lat, meeting.lon] as Point) : undefined);
    if (center) {
      const label = document.createElement("span");
      label.textContent = pick ? "집합 후보" : meeting!.title;
      l.marker(center, {
        icon: l.divIcon({ className: "meet31", html: "★", iconSize: [30, 30] }),
        zIndexOffset: 500,
      })
        .bindTooltip(label, {
          permanent: true,
          direction: "top",
          offset: [0, -12],
        })
        .addTo(g);
    }
    const identity =
      points
        .map((p) => p.who)
        .sort()
        .join() + meeting?.id;
    if (identity !== framing.current && !editing.current) {
      fit();
      framing.current = identity;
    }
    return () => {
      queueMicrotask(() => roots.forEach((x) => x.unmount()));
    };
  }, [signature]);
  async function action(op: string, arg: object) {
    B(true);
    E("");
    try {
      if (await request(op, arg)) {
        A(false);
        P(undefined);
      }
    } finally {
      B(false);
    }
  }
  return (
    <section className="panel live31">
      <div className="line">
        <h2>동행자 지도</h2>
        <button onClick={fit}>한눈에 보기</button>
      </div>
      <div className="liveCanvas31" ref={host} />
      {meeting && (
        <article>
          <b>★ {meeting.title}</b>
          <p>
            {meeting.local_time.replace("T", " ").slice(0, 16)} · 여행지 현지
            시각
          </p>
          <p>
            도착 {meeting.arrived.length}/{room.members.length}명　
            {meeting.arrived.map(name).join(", ")}
          </p>
          <div className="tools">
            <a
              target="_blank"
              rel="noreferrer"
              href={
                "https://www.google.com/maps/dir/?api=1&destination=" +
                meeting.lat +
                "," +
                meeting.lon
              }
            >
              길찾기
            </a>
            <button
              disabled={busy}
              onClick={() =>
                action(meeting.arrived.includes(me) ? "leave" : "arrive", {
                  id: meeting.id,
                })
              }
            >
              {meeting.arrived.includes(me) ? "도착 취소" : "도착했어요"}
            </button>
            {owner && (
              <button
                disabled={busy}
                onClick={() =>
                  confirm("집합을 취소하고 동행자에게 알릴까요?") &&
                  action("cancel", { id: meeting.id })
                }
              >
                집합 취소
              </button>
            )}
          </div>
        </article>
      )}
      {owner && !edit && (
        <button
          onClick={() => {
            T(meeting?.title || "");
            P(meeting ? [meeting.lat, meeting.lon] : undefined);
            A(true);
          }}
        >
          <MapPin size={16} />
          {meeting ? "집합 변경" : "집합 장소 설정"}
        </button>
      )}
      {owner && edit && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim() || !pick) return;
            if (
              confirm(
                "도착 표시가 초기화되고 동행자에게 알림이 전송됩니다. 저장할까요?",
              )
            )
              void action("meet", {
                title,
                time: new FormData(e.currentTarget).get("time"),
                lat: pick[0],
                lon: pick[1],
              });
          }}
        >
          <p>위 지도를 누르거나 일정에서 선택하세요.</p>
          <select
            aria-label="집합 후보"
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              const x = pins[+e.target.value],
                p = coords(x.place)!;
              P(p);
              T(x.name.slice(0, 80));
              view.current?.setView(p, 16);
            }}
          >
            <option value="">좌표가 있는 일정 선택</option>
            {pins.map((x, i) => (
              <option key={i} value={i}>
                Day {x.day + 1} · {x.name}
              </option>
            ))}
          </select>
          <label>
            만날 곳
            <input
              required
              maxLength={80}
              value={title}
              onChange={(e) => T(e.target.value)}
            />
          </label>
          <label>
            현지 집합 시각
            <input
              type="datetime-local"
              required
              name="time"
              min={room.start + "T00:00"}
              max={dateAt(room.start, room.days - 1) + "T23:59"}
              defaultValue={
                meeting?.local_time.slice(0, 16) || room.start + "T12:00"
              }
            />
          </label>
          <button className="primary" disabled={!pick || busy}>
            집합 저장
          </button>
          <button
            type="button"
            onClick={() => {
              A(false);
              P(undefined);
            }}
          >
            닫기
          </button>
        </form>
      )}
      <h3>내 위치 공유</h3>
      <p>
        이 화면이 보이는 동안만 현재 여행방 멤버가 정확한 위치를 봅니다.
        10초마다 전송하며 화면을 떠나면 중지됩니다. 마지막 좌표는 최대 60초간
        표시돼요.
      </p>
      <div className="tools">
        {until ? (
          <button className="on" onClick={() => U(0)}>
            공유 중지 · {Math.max(0, Math.ceil((until - clock) / 60000))}분 남음
          </button>
        ) : (
          [15, 60].map((n) => (
            <button
              key={n}
              onClick={() => {
                if (!navigator.geolocation)
                  return E("위치 기능을 지원하지 않습니다.");
                if (
                  confirm(
                    "여행방 동행자에게 최대 " +
                      n +
                      "분 동안 내 위치를 공유할까요?",
                  )
                ) {
                  E("");
                  U(Date.now() + n * 60000);
                }
              }}
            >
              <Navigation size={14} />
              {n}분 공유
            </button>
          ))
        )}
      </div>
      {err && <p role="alert">{err}</p>}
      {!points.length && <p>현재 위치를 공유 중인 동행자가 없어요.</p>}
      {points.map((x) => (
        <button
          className="where31"
          key={x.who}
          onClick={() => view.current?.setView([x.lat, x.lon], 17)}
        >
          <div className="avatar">
            <Animal type={avatar(x.who)} face />
          </div>
          <span>
            {name(x.who)}{" "}
            {x.who === me
              ? "(나)"
              : mine
                ? " · 나와 " + distance([x.lat, x.lon], [mine.lat, mine.lon])
                : ""}
            <small>
              {Math.max(
                0,
                Math.floor(
                  (clock + delta.current - Date.parse(x.updated)) / 1000,
                ),
              )}
              초 전 · 오차 약 {x.accuracy}m{" "}
              {meeting &&
                " · 집합지까지 " +
                  distance([x.lat, x.lon], [meeting.lat, meeting.lon])}
            </small>
          </span>
        </button>
      ))}
    </section>
  );
}
