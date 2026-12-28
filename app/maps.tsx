import { useEffect, useRef, useState } from "react";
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
  pins,
  city,
  focus,
  onPick,
  onPlace,
  byDay,
}: {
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
  const [open, S] = useState(false),
    [msg, M] = useState(""),
    [large, L] = useState(false),
    [mode, A] = useState(false),
    [ready, R] = useState(0),
    [tileError, B] = useState(false);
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
      r.done,
    ]),
  );
  useEffect(() => {
    if (!open || !key) return;
    let active = true,
      observer: ResizeObserver | undefined;
    import("leaflet")
      .then((l) => {
        if (!active || !host.current) return;
        const view = l
          .map(host.current, { worldCopyJump: true })
          .setView([25.04, 121.53], 11);
        map.current = view;
        l.tileLayer(
          "https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=" +
            encodeURIComponent(key),
          {
            maxZoom: 19,
            attribution:
              '<a href="https://www.geoapify.com/">Powered by Geoapify</a> | © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
          },
        )
          .on("tileerror", () => {
            if (active) B(true);
          })
          .addTo(view);
        view.on("click", (e) => {
          if (callbacks.current.mode) {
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
      const bounds = l.latLngBounds([]);
      let prev: { day: number; point: Point } | undefined,
        miss = 0;
      M("위치 확인 중…");
      for (const { r, id, label } of pins) {
        if (ctl.signal.aborted) return;
        const query = r.place || city + " " + r.name;
        let point = coords(query) || cache.current.get(query);
        if (!point) {
          try {
            const [hit] = await search(query, ctl.signal);
            if (hit) {
              point = [hit.lat, hit.lon];
              cache.current.set(query, point);
            }
          } catch {}
          await new Promise((resolve) => setTimeout(resolve, 260));
        }
        if (ctl.signal.aborted) return;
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
          className: "ttPin",
          html:
            '<span style="background:' +
            color +
            '">' +
            (r.scope ? "☆" : label) +
            "</span>",
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });
        const marker = l
          .marker(point, {
            icon,
            title: r.name,
            zIndexOffset: r.scope ? 0 : 100,
          })
          .addTo(layer)
          .on("click", () => callbacks.current.onPick(id));
        markers.current.set(id, marker);
        bounds.extend(point);
        if (!r.scope) {
          if (prev?.day === r.day)
            l.polyline([prev.point, point], {
              color: "#6f4166",
              weight: 3,
              dashArray: "3 8",
              interactive: false,
            }).addTo(layer);
          prev = { day: r.day, point };
        }
      }
      if (bounds.isValid())
        v.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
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
    };
  }, [open, ready, signature, city, byDay]);
  useEffect(() => {
    markers.current.forEach((m, i) => {
      m.getElement()?.classList.toggle("picked", i === focus);
      if (i === focus) map.current?.panTo(m.getLatLng());
    });
  }, [focus]);
  if (!key)
    return (
      <p className="mapHint">
        Geoapify 키 등록 전에도 지도 링크를 불러오고 외부 길찾기를 사용할 수
        있어요.
      </p>
    );
  return (
    <div className="mapBox">
      {open && (
        <div
          ref={host}
          className="leafCanvas"
          style={{ height: large ? "65dvh" : 320 }}
        />
      )}
      <div className="actions">
        <button
          onClick={() => {
            S(!open);
            B(false);
            A(false);
          }}
        >
          {open ? "지도 닫기" : "지도 열기"}
        </button>
        {open && (
          <>
            <button onClick={() => L(!large)}>{large ? "작게" : "크게"}</button>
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
              : msg}
        </small>
      )}
    </div>
  );
}
