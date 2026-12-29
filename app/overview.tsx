import { useState } from "react";
import { dateAt, type Plan, type Trip } from "../lib/alpha";
import { shades, stops } from "../lib/route";
import { KakaoShare, CalendarPush } from "./kakao";
import { shareText, ics } from "../lib/calendar";
import { duration } from "../lib/smart";
import { Share2, CalendarDays } from "lucide-react";
export function Timetable({
  plan,
  room,
  choose,
}: {
  plan: Plan;
  room?: Trip;
  choose: (day: number, index?: number) => void;
}) {
  const [compact, C] = useState(true);
  const items = plan.lists[0],
    days = Array.from({ length: plan.days }, (_, i) => i);
  const columns = days.map((d) => stops(items, d));
  const hours = Array.from(
    new Set(columns.flat().map((x) => x.time?.slice(0, 2) || "미정")),
  ).sort();
  return (
    <section className="time30">
      <div className="line">
        <h2>전체 시간표</h2>
        <button className="scale30" onClick={() => C(!compact)}>
          {compact ? "크게 보기" : "축소 보기"}
        </button>
        <small>
          {plan.days}일 · {columns.flat().length}곳
        </small>
      </div>
      <p>여행지 현지 시각 기준 · 장소를 누르면 지도에서 확인할 수 있어요.</p>
      <div
        className={compact ? "scroll30 compact30" : "scroll30"}
        tabIndex={0}
        aria-label="날짜별 시간표"
      >
        <table
          style={compact ? { minWidth: 38 + days.length * 68 } : undefined}
        >
          <thead>
            <tr>
              <th>시간</th>
              {days.map((i) => (
                <th key={i}>
                  <button
                    onClick={() => choose(i)}
                    style={{ color: shades[i % 8] }}
                  >
                    Day {i + 1}
                    {room && <small>{dateAt(room.start, i).slice(5)}</small>}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {hours.map((h) => (
              <tr key={h}>
                <th>{h === "미정" ? h : h + "시"}</th>
                {columns.map((list, i) => (
                  <td key={i}>
                    {list
                      .filter((x) => (x.time?.slice(0, 2) || "미정") === h)
                      .map((x) => (
                        <button
                          key={items.indexOf(x)}
                          style={{ borderLeftColor: shades[i % 8] }}
                          onClick={() => choose(i, items.indexOf(x))}
                        >
                          <small>
                            {x.time || "미정"}
                            {!compact && " · " + duration(x) + "분"}
                          </small>
                          {x.name}
                        </button>
                      ))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!hours.length && <p>일정 목록에서 첫 방문지를 추가해 주세요.</p>}
    </section>
  );
}
export function CalendarShare({ room, day }: { room: Trip; day: number }) {
  const [open, S] = useState(false),
    [selected, C] = useState<number[]>([]),
    [msg, M] = useState("");
  const rows = Array.from({ length: room.days }, (_, i) => i)
    .filter((i) => day < 0 || i === day)
    .flatMap((i) => stops(room.lists[0], i));
  const picked = rows.filter((_, i) => selected.includes(i));
  const text = shareText(picked, room.start);
  async function share(copy = false) {
    try {
      if (!copy && navigator.share) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      M("복사했어요. 원하는 대화방에 붙여넣으세요.");
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        M("아래 내용을 길게 눌러 복사해 주세요.");
    }
  }
  function save() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([ics(picked, room.start)], {
        type: "text/calendar;charset=utf-8",
      }),
    );
    a.download = "Trip-Together.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  if (!rows.length) return null;
  return (
    <>
      <button
        className="share30"
        onClick={() => {
          S(true);
          C([]);
          M("");
        }}
      >
        <Share2 size={15} />
        일정 공유
      </button>
      {open && (
        <div className="shade modal30">
          <section className="panel" role="dialog" aria-label="일정 공유">
            <div className="line">
              <h2>일정 공유</h2>
              <button onClick={() => S(false)}>닫기</button>
            </div>
            <p>
              날짜, 시각, 장소 이름만 보냅니다. 예약번호가 포함된 이름은 제외해
              주세요.
            </p>
            <button
              onClick={() =>
                C(picked.length === rows.length ? [] : rows.map((_, i) => i))
              }
            >
              {picked.length === rows.length ? "선택 해제" : "전체 선택"}
            </button>
            <div className="picks30">
              {rows.map((r, i) => (
                <label key={i} className="review29">
                  <input
                    type="checkbox"
                    checked={selected.includes(i)}
                    onChange={(e) =>
                      C(
                        e.target.checked
                          ? [...selected, i]
                          : selected.filter((n) => n !== i),
                      )
                    }
                  />
                  Day {r.day + 1} · {r.time || "미정"} {r.name}
                </label>
              ))}
            </div>
            {picked.length > 0 && (
              <>
                <KakaoShare room={room} text={text} />
                <CalendarPush room={room} rows={picked} />
                <textarea readOnly value={text} aria-label="공유 미리보기" />
                <div className="tools">
                  <button onClick={() => share(true)}>문구 복사</button>
                  <button onClick={save}>
                    <CalendarDays size={15} />
                    캘린더 파일
                  </button>
                </div>
                <button className="primary" onClick={() => share()}>
                  선택한 {picked.length}곳 공유하기
                </button>
              </>
            )}
            <p role="status">{msg}</p>
            <small>
              휴대폰 공유 메뉴에서 카카오톡을 선택하세요. 공유 메뉴가 없으면
              문구를 복사합니다. ICS는 현지 시각 그대로 가져오며, 시간 미정은
              종일 일정입니다. 자동 동기화되지 않습니다.
            </small>
          </section>
        </div>
      )}
    </>
  );
}
