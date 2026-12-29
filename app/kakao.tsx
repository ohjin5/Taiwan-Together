import { useEffect, useState } from "react";
import { client } from "../lib/beta";
import { type Trip, type Entry, dateAt } from "../lib/alpha";
import { duration } from "../lib/smart";
const login = process.env.NEXT_PUBLIC_KAKAO_LOGIN === "true",
  calendar = process.env.NEXT_PUBLIC_KAKAO_CALENDAR === "true",
  key = process.env.NEXT_PUBLIC_KAKAO_JS_KEY;
export function KakaoAuth({ link = false }) {
  const [linked, L] = useState(false);
  useEffect(() => {
    if (login && link)
      void client?.auth
        .getUserIdentities()
        .then((r) =>
          L(!!r.data?.identities.some((x) => x.provider === "kakao")),
        );
  }, [link]);
  async function start() {
    if (
      link &&
      !confirm(
        "현재 계정에 본인 카카오 계정을 연결할까요? 기존 두 계정은 합쳐지지 않습니다.",
      )
    )
      return;
    const extra =
      calendar &&
      confirm(
        "내 톡캘린더에 일정 추가 권한도 요청할까요? 취소하면 일반 로그인으로 진행합니다.",
      );
    const options = {
      redirectTo: location.origin + "/",
      scopes:
        "profile_nickname profile_image" + (extra ? " talk_calendar" : ""),
    };
    try {
      const r = link
        ? await client!.auth.linkIdentity({ provider: "kakao", options })
        : await client!.auth.signInWithOAuth({ provider: "kakao", options });
      if (r.error) throw r.error;
    } catch {
      alert("카카오 연결 설정과 이미 연결된 계정 여부를 확인해주세요.");
    }
  }
  return (
    <div className="connect31">
      {login && (
        <>
          <button
            className="yellow31"
            type="button"
            disabled={linked}
            onClick={start}
          >
            {linked
              ? "카카오 연결됨"
              : link
                ? "카카오 계정 연결"
                : "카카오로 시작하기"}
          </button>
          {!link && (
            <small>
              기존 회원은 아이디로 로그인한 뒤 MY에서 먼저 연결하세요.
            </small>
          )}
        </>
      )}
      <a href="/tickets.html">오프라인 보관함 열기 →</a>
    </div>
  );
}
type SDK = {
  init: (key: string) => void;
  isInitialized: () => boolean;
  Share: { sendDefault: (args: object) => void };
};
function sdk() {
  return (window as Window & { Kakao?: SDK }).Kakao;
}
export function KakaoShare({
  room,
  invite = false,
  text = "",
}: {
  room: Trip;
  invite?: boolean;
  text?: string;
}) {
  const [status, S] = useState("준비 중");
  useEffect(() => {
    if (!key) return;
    function load() {
      try {
        const k = sdk()!;
        if (!k.isInitialized()) k.init(key!);
        S("");
      } catch {
        S("키 확인 필요");
      }
    }
    if (sdk()) return load();
    let s = document.querySelector<HTMLScriptElement>("#kakao31");
    if (!s) {
      s = document.createElement("script");
      s.id = "kakao31";
      s.src = "https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js";
      s.integrity =
        "sha384-v6JKY3z4FUkWq21oZDHZe74YvuPk/WUrVLrDHTBojHXClOSa3iXy7sCXPY1jkFbj";
      s.crossOrigin = "anonymous";
      document.head.append(s);
    }
    s.onload = load;
    s.onerror = () => {
      S("로드 실패");
      s.remove();
    };
  }, []);
  if (!key) return null;
  function send() {
    if (invite && (!room.code || Date.now() >= (room.until || 0)))
      return alert("코드를 재발급해주세요.");
    if (
      !confirm(
        invite
          ? "초대 코드를 받은 누구나 방에 들어올 수 있어요. 공유할까요?"
          : "선택한 일정의 시각과 장소명이 대화방에 표시됩니다. 공유할까요?",
      )
    )
      return;
    const url =
        location.origin +
        "/" +
        (invite ? "#invite=" + room.code : "?room=" + room.id),
      link = { webUrl: url, mobileWebUrl: url };
    try {
      sdk()!.Share.sendDefault({
        objectType: "feed",
        content: {
          title: invite ? "Trip Together 여행방 초대" : "함께 보는 여행 일정",
          description: invite
            ? "초대 코드 " + room.code + " · 발급 후 24시간 유효"
            : text.slice(0, 170),
          imageUrl: location.origin + "/icon512.png",
          link,
        },
        buttons: [{ title: invite ? "초대 확인" : "멤버 일정 보기", link }],
      });
    } catch {
      alert("카카오 공유 도메인과 팝업 설정을 확인하세요.");
    }
  }
  return (
    <button
      type="button"
      className="yellow31"
      disabled={!!status}
      onClick={send}
    >
      카카오톡 {invite ? "초대" : "공유"} {status}
    </button>
  );
}
const zones: Record<string, string> = {
  TWD: "Asia/Taipei",
  JPY: "Asia/Tokyo",
  KRW: "Asia/Seoul",
  THB: "Asia/Bangkok",
  VND: "Asia/Ho_Chi_Minh",
  CNY: "Asia/Shanghai",
  HKD: "Asia/Hong_Kong",
  SGD: "Asia/Singapore",
};
export function CalendarPush({ room, rows }: { room: Trip; rows: Entry[] }) {
  const [zone, Z] = useState(zones[room.currency] || ""),
    [busy, B] = useState(false),
    [msg, M] = useState(""),
    [done, D] = useState<string[]>([]);
  if (!login || !calendar) return null;
  async function send() {
    const token = (await client!.auth.getSession()).data.session
      ?.provider_token;
    if (!token)
      return M("카카오로 다시 로그인할 때 톡캘린더 권한에 동의해주세요.");
    const events = rows.map((r) => {
      if (!/^([01]\d|2[0-3]):[0-5][05]$/.test(r.time || "")) return null;
      const date = new Date(
        dateAt(room.start, r.day) +
          "T" +
          r.time +
          (["Asia/Tokyo", "Asia/Seoul"].includes(zone)
            ? "+09:00"
            : ["Asia/Bangkok", "Asia/Ho_Chi_Minh"].includes(zone)
              ? "+07:00"
              : "+08:00"),
      );
      const iso = (ms: number) =>
        new Date(ms).toISOString().replace(".000Z", "Z");
      return {
        title: r.name,
        time: {
          start_at: iso(+date),
          end_at: iso(+date + Math.max(1, Math.ceil(duration(r) / 5)) * 300000),
          time_zone: zone,
          all_day: false,
        },
      };
    });
    if (events.some((x) => !x))
      return M("시작 시각이 5분 단위인 일정만 선택해주세요.");
    const pending = [...new Set(events.map((x) => JSON.stringify(x)))].filter(
      (x) => !done.includes(x),
    );
    if (!pending.length) return M("이미 추가한 일정입니다.");
    if (
      !confirm(
        zone +
          " 기준 " +
          pending.length +
          "건을 내 톡캘린더에 복사할까요? 이후 수정은 동기화되지 않으며 다시 열어 추가하면 중복될 수 있습니다.",
      )
    )
      return;
    B(true);
    let n = 0;
    try {
      for (const event of pending) {
        const r = await fetch("/api/kakao-calendar", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: event,
        });
        if (!r.ok) throw Error();
        D((old) => [...old, event]);
        n++;
      }
      M(n + "건 추가 완료");
    } catch {
      M(
        n +
          "건 완료 후 중단됐어요. 캘린더를 확인하고 권한과 로그인을 확인하세요.",
      );
    } finally {
      B(false);
    }
  }
  return (
    <div>
      <label>
        현지 시간대 · 최대 10건
        <select value={zone} onChange={(e) => Z(e.target.value)}>
          <option value="">시간대 선택</option>
          {Object.values(zones).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={!zone || busy || rows.length > 10}
        onClick={send}
      >
        내 톡캘린더에 추가
      </button>
      <p role="status">{msg}</p>
    </div>
  );
}
