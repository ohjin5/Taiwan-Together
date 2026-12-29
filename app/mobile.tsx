"use client";
import { useEffect, useState } from "react";
import {
  Smartphone,
  BellRing,
  Download,
  WifiOff,
  RefreshCw,
} from "lucide-react";
import { client } from "../lib/beta";
type Prompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};
let install: Prompt | undefined;
let registration: Promise<ServiceWorkerRegistration> | undefined;
function worker() {
  return (registration ??= navigator.serviceWorker
    .register("/sw.js", { updateViaCache: "none" })
    .then(() => navigator.serviceWorker.ready));
}
export function Runtime() {
  const [offline, O] = useState(false),
    [update, U] = useState<ServiceWorkerRegistration>();
  useEffect(() => {
    const net = () => O(!navigator.onLine);
    const prompt = (e: Event) => {
      e.preventDefault();
      install = e as Prompt;
      window.dispatchEvent(new Event("ttinstall"));
    };
    const installed = () => {
      install = undefined;
      window.dispatchEvent(new Event("ttinstall"));
    };
    net();
    window.addEventListener("online", net);
    window.addEventListener("offline", net);
    window.addEventListener("beforeinstallprompt", prompt);
    window.addEventListener("appinstalled", installed);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      worker()
        .then((r) => {
          if (r.waiting) U(r);
          r.onupdatefound = () => {
            const w = r.installing;
            if (w)
              w.onstatechange = () => {
                if (
                  w.state === "installed" &&
                  navigator.serviceWorker.controller
                )
                  U(r);
              };
          };
        })
        .catch(() => {});
    return () => {
      window.removeEventListener("online", net);
      window.removeEventListener("offline", net);
      window.removeEventListener("beforeinstallprompt", prompt);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  return offline ? (
    <div className="notice27" role="status">
      <WifiOff size={16} /> 오프라인 · 변경 내용을 저장할 수 없어요
    </div>
  ) : update ? (
    <button
      className="notice27"
      onClick={() => {
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => location.reload(),
          { once: true },
        );
        update.waiting?.postMessage("update");
      }}
    >
      <RefreshCw size={16} />새 버전으로 다시 열기
    </button>
  ) : null;
}
async function device(op: string, s?: PushSubscription) {
  const { data, error } = await client!.rpc("tt_device", {
    op,
    arg: s?.toJSON() || {},
  });
  if (error) throw error;
  return data;
}
export async function stopPush() {
  if (!("serviceWorker" in navigator && "PushManager" in window)) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const s = await reg?.pushManager?.getSubscription();
  if (s) {
    try {
      await device("remove", s);
    } finally {
      await s.unsubscribe();
    }
  }
}
export function Preferences() {
  const [mode, M] = useState("확인 중"),
    [push, P] = useState("확인 중"),
    [busy, B] = useState(false),
    [key, K] = useState(""),
    [msg, A] = useState("");
  useEffect(() => {
    const check = () =>
      M(
        matchMedia("(display-mode: standalone)").matches ||
          (navigator as Navigator & { standalone?: boolean }).standalone
          ? "설치됨"
          : install
            ? "설치하기"
            : "설치 안내",
      );
    check();
    window.addEventListener("ttinstall", check);
    window.addEventListener("appinstalled", () => M("설치됨"), { once: true });
    if (!(
      "PushManager" in window &&
      "serviceWorker" in navigator &&
      "Notification" in window &&
      isSecureContext
    ))
      P("미지원");
    else if (Notification.permission === "denied") P("차단됨");
    else
      Promise.all([worker(), device("key")])
        .then(async ([reg, k]) => {
          if (!k) throw Error();
          K(k);
          const s = await reg.pushManager.getSubscription();
          P(s && (await device("status", s)) ? "켜짐" : "꺼짐");
        })
        .catch(() => P("연결 실패"));
    return () => window.removeEventListener("ttinstall", check);
  }, []);
  async function toggle() {
    B(true);
    A("");
    try {
      if (push === "켜짐") {
        await stopPush();
        P("꺼짐");
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        P(permission === "denied" ? "차단됨" : "꺼짐");
        return;
      }
      const reg = await worker();
      const old = await reg.pushManager.getSubscription();
      if (old) await old.unsubscribe();
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key,
      });
      try {
        if (!(await device("save", sub))) throw Error();
      } catch (e) {
        await sub.unsubscribe();
        throw e;
      }
      P("켜짐");
      A("이 기기에서 여행방 알림을 받아요.");
    } catch {
      A(
        "처리하지 못했어요. 알림 권한과 인터넷 연결을 확인한 뒤 다시 시도해 주세요.",
      );
    } finally {
      B(false);
    }
  }
  return (
    <section className="prefs27">
      <div className="line">
        <Smartphone />
        <b>홈 화면 설치</b>
        {mode === "설치하기" ? (
          <button
            className="primary"
            onClick={async () => {
              const p = install;
              if (p) {
                await p.prompt();
                install = undefined;
                M(
                  (await p.userChoice).outcome === "accepted"
                    ? "설치 요청됨"
                    : "설치 안내",
                );
              }
            }}
          >
            <Download size={16} />
            설치하기
          </button>
        ) : (
          <small>{mode}</small>
        )}
      </div>
      {mode !== "설치됨" && (
        <p>
          iPhone은 Safari 공유 메뉴에서 ‘홈 화면에 추가’를 선택하세요. Android는
          Chrome 메뉴에서 앱을 설치할 수 있어요.
        </p>
      )}
      <div className="line">
        <BellRing />
        <b>기기 푸시 알림</b>
        {["켜짐", "꺼짐"].includes(push) ? (
          <button
            disabled={busy}
            role="switch"
            aria-checked={push === "켜짐"}
            onClick={toggle}
          >
            {busy ? "처리 중" : push}
          </button>
        ) : (
          <small>{push}</small>
        )}
      </div>
      <p>
        {push === "차단됨"
          ? "브라우저나 기기 설정에서 알림을 허용한 뒤 다시 열어 주세요."
          : push === "미지원"
            ? "iPhone은 iOS 16.4 이상에서 홈 화면에 설치한 앱을 열어 주세요. 그 외 기기는 웹 푸시 지원 브라우저가 필요해요."
            : "동행자의 일정 변경, 투표, 정산 소식을 알려드려요. 잠금 화면에는 상세 내용을 표시하지 않아요."}
      </p>
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}
import {
  MapPinned,
  Wallet,
  House,
  Shirt,
  Grid2X2,
  Bookmark,
  Users,
  Utensils,
  TicketCheck,
  ClipboardList,
  X,
  ChevronRight,
  Star,
} from "lucide-react";
const destinations = [
  [7, "여행 홈", House],
  [0, "일정", MapPinned],
  [3, "코디 · 짐싸기", Shirt],
  [5, "가계부", Wallet],
  [8, "스크랩북", Bookmark],
  [6, "동행자", Users],
  [1, "맛집", Utensils],
  [4, "예약·문서", TicketCheck],
  [2, "준비물", ClipboardList],
  [9, "후보 투표", Star],
] as const;
export function Dock({
  tab,
  move,
}: {
  tab: number;
  move: (n: number) => void;
}) {
  const [open, S] = useState(false);
  function pick(n: number) {
    S(false);
    move(n);
    window.scrollTo({ top: 0 });
  }
  return (
    <div className="dock27">
      <nav aria-label="여행방">
        {destinations.slice(0, 4).map(([n, title, Icon]) => (
          <button
            key={n}
            aria-label={title}
            aria-current={n === tab ? "page" : undefined}
            onClick={() => pick(n)}
          >
            <Icon size={21} />
            {n === 3 ? "코디" : title}
          </button>
        ))}
        <button
          aria-expanded={open}
          aria-current={![0, 3, 5, 7].includes(tab) ? "page" : undefined}
          onClick={() => S(true)}
        >
          <Grid2X2 size={21} />
          더보기
        </button>
      </nav>
      {open && (
        <div className="shade" onClick={() => S(false)}>
          <section
            className="panel"
            role="dialog"
            aria-label="여행 메뉴"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="line">
              <h2>여행 메뉴</h2>
              <button aria-label="닫기" onClick={() => S(false)}>
                <X />
              </button>
            </div>
            {destinations.slice(4).map(([n, title, Icon]) => (
              <button
                key={n}
                className={tab === n ? "on" : ""}
                onClick={() => pick(n)}
              >
                <Icon size={19} />
                {title}
                <ChevronRight size={17} />
              </button>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
export function Quick({ move }: { move: (n: number) => void }) {
  return (
    <div className="quick27">
      {destinations
        .filter(([n]) => [6, 8, 9, 4].includes(n))
        .map(([n, title, Icon]) => (
          <button key={n} onClick={() => move(n)}>
            <Icon size={21} />
            {title}
          </button>
        ))}
    </div>
  );
}
