import { Smart } from "./smart";
import { link } from "../lib/route";
import { useEffect, useRef, useState } from "react";
import { localPoints, km } from "../lib/travel";
import type * as Leaf from "leaflet";
import type { Entry } from "../lib/alpha";
import { categories, shades } from "../lib/route";
import { coords, googleLink, Point, webURL } from "../lib/places";
const key = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY;
type Hit = { formatted: string; lat: number; lon: number };
async function search(q: string, signal?: AbortSignal): Promise<Hit[]> {
  const res = await fetch(
    "https://api.geoapify.com/v1/geocode/search?" +
      new URLSearchParams({
        text: q,
        lang: "ko",
        format: "json",
        limit: "5",
        apiKey: key!,
      }),
    { signal },
  );
  if (!res.ok) throw Error();
  return (await res.json()).results || [];
}
const credit = (
  <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">
    Powered by Geoapify
  </a>
);
export function SearchPlace({
  initial,
  original,
  links = false,
}: {
  initial?: string;
  original?: string;
  links?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [q, Q] = useState(""),
    [hits, H] = useState<Hit[]>([]),
    [msg, M] = useState(""),
    [gid, G] = useState(initial);
  function put(name?: string, point?: Point) {
    const form = root.current?.closest("form");
    if (!form) return;
    const title = form.elements.namedItem("name") as HTMLInputElement;
    const place = form.elements.namedItem("place") as HTMLInputElement;
    if (name && !title.value.trim()) title.value = name.slice(0, 100);
    if (point || name) {
      place.value = point ? point.join(", ") : name || "";
      G(undefined);
    }
    H([]);
    M(
      point
        ? "좌표를 입력했어요. 장소 이름을 확인하세요."
        : "정확한 위치는 주소 검색이나 지도에서 선택하세요.",
    );
  }
  async function inspect() {
    const el = root.current
      ?.closest("form")
      ?.elements.namedItem(links ? "links" : "original") as HTMLInputElement;
    const url = el.value.split(/\n/).find((s) => googleLink(s));
    if (!url) return M("Google 지도 공유 링크를 입력하세요.");
    try {
      let info = googleLink(url)!;
      if (info.short) {
        M("단축 링크 확인 중…");
        const res = await fetch("/api/map-link", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url }),
        });
        if (!res.ok) throw Error();
        info = await res.json();
      }
      put(info.name, info.point);
    } catch {
      M(
        "자동으로 확인하지 못했어요. 원본 링크는 저장하고 위치는 직접 입력할 수 있어요.",
      );
    }
  }
  return (
    <div className="locator" ref={root}>
      <input type="hidden" name="gid" value={gid || ""} />
      {!links && (
        <label>
          Google 지도 공유 링크
          <input
            type="url"
            name="original"
            defaultValue={original}
            maxLength={3000}
            placeholder="https://maps.app.goo.gl/…"
          />
        </label>
      )}
      <button type="button" onClick={inspect}>
        지도 링크에서 장소 불러오기
      </button>
      {gid && (
        <button type="button" onClick={() => G(undefined)}>
          기존 Google 장소 ID 연결 해제
        </button>
      )}
      {key && (
        <>
          <div className="line">
            <input
              aria-label="장소 검색"
              placeholder="도시와 장소명 검색"
              value={q}
              onChange={(e) => Q(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.nextElementSibling?.dispatchEvent(
                    new MouseEvent("click", { bubbles: true }),
                  );
                }
              }}
            />
            <button
              type="button"
              onClick={async () => {
                if (!q.trim()) return;
                M("검색 중…");
                try {
                  const found = await search(q);
                  H(found);
                  M(
                    found.length
                      ? "검색 결과를 선택하세요."
                      : "검색 결과가 없습니다.",
                  );
                } catch {
                  M("검색 키와 사용량을 확인해주세요.");
                }
              }}
            >
              검색
            </button>
          </div>
          {hits.map((h, i) => (
            <button
              type="button"
              key={i}
              onClick={() => put(q, [h.lat, h.lon])}
            >
              {h.formatted}
            </button>
          ))}
          {credit}
        </>
      )}
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
export type Pin = { r: Entry; id: number; label: string };
export function RouteMap({
  day,
  apply,
  rev,
  pins,
  city,
  focus,
  onPick,
  onPlace,
  byDay,
}: {
  day: number;
  rev?: number;
  apply?: (rows: Entry[]) => Promise<boolean>;
  pins: Pin[];
  city: string;
  focus: number;
  onPick: (n: number) => void;
  onPlace?: (point: string) => void;
  byDay: boolean;
}) {
  const host = useRef<HTMLDivElement>(null),
    map = useRef<Leaf.Map | null>(null),
    markers = useRef(new Map<number, Leaf.Marker>()),
    cache = useRef(new Map<string, Point>());
  const [lines, draw] = useState<Point[][]>([]);
  const [loaded, setLoaded] = useState("");
  const [open, S] = useState(pins.length > 0),
    [msg, M] = useState(""),
    [large, L] = useState(false),
    [mode, A] = useState(false),
    [ready, R] = useState(0),
    [tileError, B] = useState(false);
  const [located, found] = useState<number[]>([]),
    [far, outside] = useState(0),
    [chosen, highlight] = useState(-1);
  const positions = useRef(new Map<number, Point>());
  const frame = useRef<(full: boolean) => void>(() => {});
  const touched = useRef(false);
  function fly(id: number) {
    const pos = positions.current.get(id);
    if (!pos) return;
    touched.current = true;
    highlight(id);
    markers.current.forEach((m, i) => {
      m.getElement()?.classList.toggle("picked", id === i);
      m.setZIndexOffset(id === i ? 900 : 50);
    });
    map.current?.setView(pos, Math.max(15, map.current.getZoom()));
  }
  useEffect(() => {
    if (!large) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") L(false);
    };
    document.addEventListener("keydown", esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", esc);
      document.body.style.overflow = prev;
    };
  }, [large]);
  const callbacks = useRef({ onPick, onPlace, mode });
  callbacks.current = { onPick, onPlace, mode };
  const signature = JSON.stringify(
    pins.map(({ id, label, r }) => [
      id,
      label,
      r.day,
      r.name,
      r.place,
      r.scope,
      r.kind,
      r.time,
      r.fixed,
      r.stay,
      r.done,
    ]),
  );
  useEffect(() => {
    if (!open) return;
    let active = true,
      observer: ResizeObserver | undefined;
    import("leaflet")
      .then((l) => {
        if (!active || !host.current) return;
        const view = l
          .map(host.current, { worldCopyJump: true })
          .setView(
            coords(pins[0]?.r.place) || [22, 110],
            coords(pins[0]?.r.place) ? 12 : 3,
          );
        map.current = view;
        view.on("dragstart", () => {
          touched.current = true;
        });
        view.getContainer().addEventListener("wheel", () => {
          touched.current = true;
        });
        view.getContainer().addEventListener("pointerdown", () => {
          touched.current = true;
        });
        l.tileLayer(
          key
            ? "https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=" +
                encodeURIComponent(key)
            : "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          {
            maxZoom: 19,
            attribution: !key
              ? '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
              : '<a href="https://www.geoapify.com/">Powered by Geoapify</a> | © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
          },
        )
          .on("tileerror", () => {
            if (active) B(true);
          })
          .addTo(view);
        view.on("click", (e) => {
          if (callbacks.current.mode) {
            L(false);
            callbacks.current.onPlace?.(
              e.latlng.lat.toFixed(6) + "," + e.latlng.wrap().lng.toFixed(6),
            );
            A(false);
          }
        });
        observer = new ResizeObserver(() => view.invalidateSize());
        observer.observe(host.current);
        R((x) => x + 1);
      })
      .catch(() => M("지도 로딩 실패"));
    return () => {
      active = false;
      observer?.disconnect();
      map.current?.remove();
      map.current = null;
    };
  }, [open]);
  useEffect(() => {
    const view = map.current;
    if (!open || !view) return;
    const ctl = new AbortController();
    let layer: Leaf.LayerGroup | undefined;
    async function render(v: Leaf.Map) {
      const l = await import("leaflet");
      if (ctl.signal.aborted) return;
      layer = l.layerGroup().addTo(v);
      setLoaded("");
      found([]);
      highlight(-1);
      outside(0);
      touched.current = false;
      function fit(full: boolean) {
        const pts = Array.from(positions.current.values());
        if (!pts.length) return;
        const main = localPoints(pts);
        outside(pts.length - main.length);
        v.fitBounds(l.latLngBounds(full ? pts : main), {
          padding: [38, 46],
          maxZoom: 15,
          animate: false,
        });
      }
      frame.current = (full) => {
        touched.current = true;
        fit(full);
      };
      const leads = l.layerGroup().addTo(layer);
      function spread() {
        leads.clearLayers();
        const occupied = new Set<string>(),
          step = day < 0 ? 29 : 36;
        const size = v.getSize();
        for (const { id } of pins) {
          const pos = positions.current.get(id);
          if (!pos) continue;
          const point = v.latLngToContainerPoint(pos);
          let slot = point;
          // Nearby markers occupy distinct screen cells. Thin leaders point to their actual coordinates.
          if (
            point.x >= 0 &&
            point.y >= 0 &&
            point.x < size.x &&
            point.y < size.y
          ) {
            const x = Math.round((point.x - 17) / step),
              y = Math.round((point.y - 17) / step);
            let best = Infinity,
              taken = "";
            for (let radius = 0; radius <= 6; radius++) {
              for (let i = x - radius; i <= x + radius; i++)
                for (let j = y - radius; j <= y + radius; j++) {
                  if (Math.max(Math.abs(i - x), Math.abs(j - y)) !== radius)
                    continue;
                  const key = i + "," + j,
                    candidate = l.point(i * step + 17, j * step + 17);
                  if (
                    i < 0 ||
                    j < 0 ||
                    candidate.x > size.x - 15 ||
                    candidate.y > size.y - 28 ||
                    occupied.has(key) ||
                    (candidate.x < 64 && candidate.y < 94)
                  )
                    continue;
                  const distance = point.distanceTo(candidate);
                  if (distance < best) {
                    slot = candidate;
                    best = distance;
                    taken = key;
                  }
                }
              if (taken) break;
            }
            if (taken) occupied.add(taken);
          }
          const adjusted = v.containerPointToLatLng(slot);
          if (point.distanceTo(slot) > 17)
            l.polyline([pos, adjusted], {
              weight: 1,
              color: "#39314c",
              opacity: 0.65,
              interactive: false,
            }).addTo(leads);
          markers.current.get(id)?.setLatLng(adjusted);
        }
      }
      v.on("moveend resize", spread);
      ctl.signal.addEventListener("abort", () =>
        v.off("moveend resize", spread),
      );
      let prev: { day: number; point: Point } | undefined,
        miss = 0;
      M("위치 확인 중…");
      const ordered = pins
        .slice()
        .sort(
          (a, b) => Number(!!coords(b.r.place)) - Number(!!coords(a.r.place)),
        );
      for (const { r, id, label } of ordered) {
        if (ctl.signal.aborted) return;
        const query = r.place || city + " " + r.name;
        let point = coords(query) || cache.current.get(query);
        if (!point && key) {
          try {
            const timer = AbortSignal.timeout(5500);
            const [hit] = await search(
              query,
              AbortSignal.any([timer, ctl.signal]),
            );
            if (hit) {
              point = [hit.lat, hit.lon];
              cache.current.set(query, point);
            }
          } catch {}
          await new Promise((resolve) => setTimeout(resolve, 260));
        }
        if (ctl.signal.aborted) return;
        M(
          "위치 확인 " +
            (positions.current.size + miss + 1) +
            " / " +
            pins.length,
        );
        if (!point) {
          miss++;
          if (!r.scope) prev = undefined;
          continue;
        }
        const color = r.done
          ? "#777"
          : byDay
            ? shades[r.day % 8]
            : shades[Math.max(0, categories.indexOf(r.kind || ""))];
        const icon = l.divIcon({
          className: day < 0 ? "ttPin mini30" : "ttPin",
          html:
            '<span style="background:' +
            color +
            '">' +
            (r.scope ? "☆" : label) +
            "</span>",
          iconSize: day < 0 ? [26, 26] : [32, 32],
          iconAnchor: day < 0 ? [13, 13] : [16, 16],
        });
        const marker = l
          .marker(point, {
            icon,
            title: r.name,
            zIndexOffset: r.scope ? 0 : 100,
          })
          .addTo(layer)
          .on("click", () => {
            highlight(id);
            if (!host.current?.closest(".mapWide"))
              callbacks.current.onPick(id);
          });
        const text = document.createElement("span");
        text.textContent =
          "Day " + (r.day + 1) + " · " + (r.time || "") + " " + r.name;
        marker.bindTooltip(text, { direction: "top", offset: [0, -15] });
        markers.current.set(id, marker);
        positions.current.set(id, point);
        found([...positions.current.keys()]);
        if (
          !touched.current &&
          (positions.current.size === 1 || positions.current.size === 4)
        )
          fit(day < 0);
      }
      for (const { r, id } of pins) {
        if (r.scope) continue;
        const point = positions.current.get(id);
        if (!point) {
          prev = undefined;
          continue;
        }
        if (
          prev &&
          (day < 0 || (prev.day === r.day && km(prev.point, point) < 80))
        ) {
          const overnight = prev.day !== r.day;
          const path = [prev.point, point];
          l.polyline(path, {
            color: "white",
            className: "guide29",
            weight: 6,
            opacity: 0.95,
            interactive: false,
          }).addTo(layer);
          l.polyline(path, {
            color: overnight ? "#494457" : shades[r.day % 8],
            weight: overnight ? 2.5 : 3.5,
            className: "guide29",
            dashArray: overnight ? "2 9" : "6 7",
            interactive: false,
          }).addTo(layer);
        }
        prev = { day: r.day, point };
      }
      if (!touched.current) fit(day < 0);
      spread();
      setLoaded(signature);
      M(
        (miss ? miss + "곳 위치 미확인 · " : "") +
          "점선은 방문 순서입니다. 검색 위치는 실제 장소와 다를 수 있어요.",
      );
    }
    render(view).catch(() => M("지도 위치를 확인할 수 없습니다."));
    return () => {
      ctl.abort();
      layer?.remove();
      markers.current.clear();
      positions.current.clear();
      frame.current = () => {};
    };
  }, [open, ready, signature, city, byDay, day]);
  useEffect(() => {
    if (focus >= 0) {
      S(true);
      fly(focus);
    }
  }, [focus, loaded]);
  const [order, showOrder] = useState<number[]>([]);
  const main = pins.filter((p) => !p.r.scope);
  const preview =
    order.length > 0 &&
    order.length === main.length &&
    loaded === signature &&
    order.every((i) => !!main[i]);
  const display = preview
    ? [
        ...order.map((idx, i) => ({ ...main[idx], label: String(i + 1) })),
        ...pins.filter((p) => p.r.scope),
      ]
    : pins;
  const active = display.find((p) => p.id === chosen);
  useEffect(() => {
    const v = map.current;
    if (!open || !v) return;
    for (const p of display) {
      const el = markers.current.get(p.id)?.getElement()?.querySelector("span");
      if (el) el.textContent = p.label;
    }
    const path = lines.length
      ? lines
      : preview
        ? [order.map((i) => positions.current.get(main[i].id)!)]
        : [];
    if (!path.length || path.flat().some((x) => !x)) return;
    let layer: Leaf.LayerGroup | undefined,
      cancel = false;
    import("leaflet").then((l) => {
      if (cancel) return;
      layer = l.layerGroup().addTo(v);
      l.polyline(path, { color: "#fff", weight: 9, interactive: false }).addTo(
        layer,
      );
      l.polyline(path, {
        color: preview ? "#9b2077" : "#2655d1",
        dashArray: lines.length ? undefined : "6 6",
        weight: 5,
        interactive: false,
      }).addTo(layer);
      v.fitBounds(l.latLngBounds(path.flat()), {
        padding: [35, 40],
        maxZoom: 16,
      });
    });
    return () => {
      cancel = true;
      layer?.remove();
    };
  }, [lines, open, ready, order, loaded]);
  useEffect(() => {
    if (chosen >= 0)
      host.current?.parentElement
        ?.querySelector(".pinList .on")
        ?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [chosen]);
  const canRoute = main.every((p) => positions.current.has(p.id));
  return (
    <div
      className={
        "mapBox" +
        (lines.length || preview ? " routed29" : "") +
        (large ? " mapWide" : "")
      }
    >
      {open && (
        <div className="tools mapToolbar">
          <button onClick={() => frame.current(false)}>주요 지역</button>
          <button onClick={() => frame.current(true)}>전체 경로</button>
          <button onClick={() => L(!large)}>
            {large ? "전체화면 닫기" : "전체화면"}
          </button>
        </div>
      )}
      {open && preview && (
        <div className="preview29">
          추천 순서 미리보기 · 아직 저장되지 않았어요
        </div>
      )}
      {open && day < 0 && (
        <div className="flow30">
          전체 {main.length}곳 · 숫자는 여행 순서, 회색 점선은 날짜 사이의
          연결입니다.
        </div>
      )}
      {open && <div ref={host} className="leafCanvas" />}
      {open && (
        <>
          {active && (
            <div className="selected29">
              <b>
                {active.r.scope
                  ? "☆"
                  : "Day " + (active.r.day + 1) + " · " + active.label}
                　{active.r.name}
              </b>
              <a target="_blank" rel="noreferrer" href={link(active.r, city)}>
                지도 열기 ↗
              </a>
            </div>
          )}
          <div className="pinList">
            {display.map(({ r, id, label }) => (
              <button
                key={id}
                className={chosen === id ? "on" : ""}
                disabled={!located.includes(id)}
                onClick={() => fly(id)}
              >
                <b
                  style={
                    day < 0
                      ? { background: shades[r.day % 8], padding: "0 6px" }
                      : undefined
                  }
                >
                  {r.scope
                    ? "☆"
                    : day < 0
                      ? "D" + (r.day + 1) + "·" + label
                      : label}
                </b>
                {r.name}
              </button>
            ))}
          </div>
          <small>
            {located.length}/{pins.length}곳 표시 가능{" "}
            {far > 0 && " · 주요 지역 밖 " + far + "곳"}
          </small>
        </>
      )}
      {open && day < 0 && (
        <small>날짜를 선택하면 하루 동선을 최적화할 수 있어요.</small>
      )}
      {open &&
        day >= 0 &&
        loaded === signature &&
        main.length > 1 &&
        (main.length > 30 ? (
          <p>하루 30곳까지 경로를 계산합니다.</p>
        ) : canRoute ? (
          <Smart
            key={signature + rev + day}
            rows={main.map((p) => p.r)}
            points={main.map((p) => positions.current.get(p.id)!)}
            save={apply}
            draw={draw}
            showOrder={showOrder}
          />
        ) : (
          <p>
            동선 계산에 필요한 위치를 수정하세요 ·{" "}
            {main
              .filter((p) => !positions.current.has(p.id))
              .map((p) => p.r.name)
              .join(", ")}
          </p>
        ))}
      <div className="actions">
        <button
          onClick={() => {
            L(false);
            S(!open);
            B(false);
            A(false);
          }}
        >
          {open ? "지도 닫기" : "지도 열기"}
        </button>
        {open && (
          <>
            <button
              onClick={() =>
                navigator.geolocation?.getCurrentPosition(
                  ({ coords }) =>
                    map.current?.setView(
                      [coords.latitude, coords.longitude],
                      16,
                    ),
                  () => M("위치 권한을 확인하세요."),
                )
              }
            >
              내 위치로
            </button>
            {onPlace && (
              <button onClick={() => A(!mode)}>
                {mode ? "선택 취소" : "지도에서 후보 선택"}
              </button>
            )}
          </>
        )}
      </div>
      {open && (
        <small>
          {tileError
            ? "지도 타일을 불러오지 못했습니다. 키와 허용 도메인을 확인하세요."
            : mode
              ? "추가할 위치를 지도에서 누르세요."
              : lines.length
                ? "실선은 Geoapify 예상 이동 경로입니다."
                : msg}
        </small>
      )}
    </div>
  );
}
