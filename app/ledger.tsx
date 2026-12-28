import { useEffect, useState } from "react";
import type { Trip, State, Entry } from "../lib/alpha";
import { dateAt } from "../lib/alpha";
import { settle, krw } from "../lib/ledger";
import { Bell } from "lucide-react";
type Props = {
  state: State;
  run: (op: string, arg: object) => Promise<boolean>;
};
const money = (n: number) => n.toLocaleString("ko-KR") + "원";
export function Inbox({
  state,
  run,
  jump,
}: Props & { jump: (t: Trip, n: number) => void }) {
  const [show, S] = useState(false),
    notes = state.group?.notes || [],
    unread = notes.filter((n) => !n.seen);
  useEffect(() => {
    if (new URLSearchParams(location.search).get("open") === "inbox") {
      S(true);
      history.replaceState(history.state, "", location.pathname);
    }
    const onMessage = (e: MessageEvent) => {
      if (e.data === "inbox") {
        S(true);
        window.dispatchEvent(new Event("focus"));
      }
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () =>
      navigator.serviceWorker?.removeEventListener("message", onMessage);
  }, []);
  const read = (ids: string[]) => run("group:read", { ids });
  return (
    <>
      <button
        className="bell26"
        aria-label={"알림 " + unread.length}
        onClick={() => S(true)}
      >
        <Bell size={21} />
        {!!unread.length && <b>{unread.length}</b>}
      </button>
      {show && (
        <div className="shade group26">
          <div className="panel inbox26">
            <div className="line">
              <h2>알림</h2>
              <button onClick={() => S(false)}>닫기</button>
            </div>
            <small>최근 100건 · 앱을 열어두면 자동 갱신돼요</small>
            {!!unread.length && (
              <button onClick={() => read(unread.map((n) => n.id))}>
                모두 읽기
              </button>
            )}
            {!notes.length && <p>아직 새 소식이 없어요.</p>}
            {notes.map((n) => {
              const t = state.trips.find((t) => t.id === n.rid);
              return (
                t && (
                  <button
                    key={n.id}
                    className={n.seen ? "" : "fresh"}
                    onClick={async () => {
                      if (!n.seen && !(await read([n.id]))) return;
                      S(false);
                      jump(t, n.tab);
                    }}
                  >
                    <small>
                      {t.name} · {new Date(n.created).toLocaleString("ko-KR")}
                    </small>
                    <br />
                    {n.body}
                  </button>
                )
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
export function Ledger({
  room: t,
  state,
  run,
  save,
}: Props & { room: Trip; save: (rows: Entry[]) => Promise<boolean> }) {
  const rows = t.lists[5],
    me = state.active,
    ids = t.members,
    receipts = state.group?.receipts.filter((r) => r.rid === t.id) || [];
  const label = (id: string) => {
    const name = state.users.find((u) => u.id === id)?.name;
    return ids.includes(id)
      ? name + " #" + (ids.indexOf(id) + 1) + (id === me ? " (나)" : "")
      : "이전 멤버 " + id.slice(0, 5);
  };
  const [edit, E] = useState<{ index: number; rev?: number; row: Entry }>(),
    [day, D] = useState(-1),
    [filter, F] = useState(""),
    [custom, C] = useState(false);
  const { net, transfers, unresolved } = settle(ids, rows, receipts);
  const totals = new Map<string, number>();
  let total = 0;
  for (const r of rows) {
    const k = r.kind || "기타";
    total += krw(r);
    totals.set(k, (totals.get(k) || 0) + krw(r));
  }
  const dates = Array.from({ length: t.days }, (_, d) => (
    <option key={d} value={d}>
      {dateAt(t.start, d)}
    </option>
  ));
  const r = edit?.row;
  function patch(v: Partial<Entry>) {
    if (edit) E({ ...edit, row: { ...edit.row, ...v } });
  }
  function start(i: number) {
    const x = i < 0 ? undefined : rows[i];
    C(!!x?.shares);
    E({
      index: i,
      rev: t.rev,
      row: {
        name: "",
        day: Math.max(day, 0),
        kind: filter || "식비",
        ...x,
        currency: x?.currency || t.currency,
        rate: (x?.currency || t.currency) === "KRW" ? 1 : x?.rate || t.rate,
        payer: ids.includes(x?.payer || "") ? x?.payer : me,
        split: x?.split?.filter((m) => ids.includes(m)) || ids,
      },
    });
  }
  const members = ids.filter((m) => r?.split?.includes(m));
  const shares = members.map((m) => r?.shares?.[r.split!.indexOf(m)] || 0);
  const diff = r ? krw(r) - shares.reduce((a, b) => a + b, 0) : 0;
  const cmd = (op: string, arg: object) =>
    run("group:" + op, { room: t.id, rev: t.rev, ...arg });
  return (
    <div className="group26">
      <section className="panel">
        <div className="line">
          <h2>여행 지출</h2>
          <button className="primary" onClick={() => start(-1)}>
            지출 추가
          </button>
        </div>
        <h2>{money(total)}</h2>
        {t.budget > 0 && (
          <>
            <progress max={t.budget} value={total} />
            <p>
              예산 {money(t.budget)} · {money(Math.abs(t.budget - total))}{" "}
              {total > t.budget ? "초과" : "남음"}
            </p>
          </>
        )}
        <div className="tools">
          <button className={!filter ? "on" : ""} onClick={() => F("")}>
            전체
          </button>
          {Array.from(totals, ([k, v]) => (
            <button
              key={k}
              className={filter === k ? "on" : ""}
              onClick={() => F(k)}
            >
              {k} · {money(v)}
            </button>
          ))}
        </div>
      </section>
      <section className="panel">
        <h2>공동 경비 정산</h2>
        <small>
          전체 일정 기준 · 실제 송금 후 받는 사람이 입금을 기록해 주세요.
        </small>
        {unresolved > 0 && (
          <p>
            결제자와 분담자를 지정하지 않은 {unresolved}건은 정산에서
            제외됐어요. 지출을 수정해 주세요.
          </p>
        )}
        {Array.from(net, ([id, n]) => (
          <div className="line" key={id}>
            <span>{label(id)}</span>
            <b>
              {n === 0
                ? "정산 완료"
                : money(Math.abs(n)) + (n > 0 ? " 받을 돈" : " 보낼 돈")}
            </b>
          </div>
        ))}
        {transfers.map((a) => (
          <div className="pay26" key={a.sender + a.recipient}>
            {label(a.sender)} → {label(a.recipient)}{" "}
            <strong>{money(a.amount)}</strong>{" "}
            {a.recipient === me && ids.includes(a.sender) && (
              <button
                onClick={() =>
                  confirm(
                    label(a.sender) +
                      "에게서 " +
                      money(a.amount) +
                      "을 받았나요?",
                  ) && cmd("receive", a)
                }
              >
                입금 확인
              </button>
            )}
          </div>
        ))}
        {Array.from(net).some(([id, n]) => n && !ids.includes(id)) && (
          <p>이전 멤버 잔액이 있어요. 다시 초대해 정산해 주세요.</p>
        )}
        {!!receipts.length && (
          <details>
            <summary>입금 기록 {receipts.length}건</summary>
            {receipts.map((a) => (
              <p key={a.id}>
                {new Date(a.created).toLocaleDateString()} · {label(a.sender)} →{" "}
                {label(a.recipient)} {money(a.amount)}{" "}
                {me === a.recipient && (
                  <button
                    onClick={() =>
                      confirm("입금 확인을 취소할까요?") &&
                      cmd("undo", { id: a.id })
                    }
                  >
                    확인 취소
                  </button>
                )}
              </p>
            ))}
          </details>
        )}
      </section>
      <section className="panel">
        <h2>지출 내역</h2>
        <select
          aria-label="날짜 필터"
          value={day}
          onChange={(e) => D(+e.target.value)}
        >
          <option value={-1}>전체 날짜</option>
          {dates}
        </select>
        {!rows.length && <p>첫 지출을 등록해 보세요.</p>}
        {rows
          .map((x, i) => ({ x, i }))
          .sort((a, b) => a.x.day - b.x.day)
          .map(
            ({ x, i }) =>
              (day < 0 || x.day === day) &&
              (!filter || (x.kind || "기타") === filter) && (
                <div className="line" key={i}>
                  <div>
                    <small>
                      {dateAt(t.start, x.day)} · {x.kind || "기타"} ·{" "}
                      {x.payer ? label(x.payer) : "결제자 미지정"}
                    </small>
                    <br />
                    <b>
                      {x.name} · {money(krw(x))}
                    </b>
                    <br />
                    {x.amount} {x.currency || t.currency} × {x.rate} ·{" "}
                    {x.split?.length || 0}명 {x.note}
                  </div>
                  <button onClick={() => start(i)}>수정</button>
                </div>
              ),
          )}
      </section>
      {edit && r && (
        <div className="shade">
          <form
            className="panel"
            onSubmit={async (e) => {
              e.preventDefault();
              const x = {
                ...r,
                name: r.name.trim(),
                split: members,
                shares: custom ? shares : undefined,
              };
              if (
                await save(
                  edit.index < 0
                    ? [...rows, x]
                    : rows.map((v, i) => (i === edit.index ? x : v)),
                )
              )
                E(undefined);
            }}
          >
            <div className="line">
              <h2>지출 {edit.index < 0 ? "추가" : "수정"}</h2>
              <button type="button" onClick={() => E(undefined)}>
                닫기
              </button>
            </div>
            <small>
              여행방 전체에 공개됩니다. 혼자 부담할 때는 한 명만 선택하세요.
            </small>
            <label>
              내용
              <input
                required
                name="expense"
                value={r.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            <label>
              날짜
              <select
                value={r.day}
                onChange={(e) => patch({ day: +e.target.value })}
              >
                {dates}
              </select>
            </label>
            <label>
              분류
              <select
                value={r.kind || "기타"}
                onChange={(e) => patch({ kind: e.target.value })}
              >
                {["식비", "교통", "숙박", "관광", "쇼핑", "기타"].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              통화
              <select
                value={r.currency}
                onChange={(e) =>
                  patch({
                    currency: e.target.value,
                    rate: e.target.value === "KRW" ? 1 : t.rate,
                  })
                }
              >
                {Array.from(new Set([t.currency, "KRW", r.currency])).map(
                  (k) => (
                    <option key={k}>{k}</option>
                  ),
                )}
              </select>
            </label>
            <label>
              금액
              <input
                name="cost"
                required
                type="number"
                min=".01"
                step=".01"
                value={r.amount ?? ""}
                onChange={(e) =>
                  patch({ amount: +e.target.value || undefined })
                }
              />
            </label>
            {r.currency !== "KRW" && (
              <label>
                1 {r.currency}당 원화
                <input
                  type="number"
                  required
                  step="any"
                  min=".00000001"
                  value={r.rate || ""}
                  onChange={(e) => patch({ rate: +e.target.value })}
                />
              </label>
            )}
            <h3>{money(krw(r))}</h3>
            <label>
              결제자
              <select
                name="payer"
                value={r.payer}
                onChange={(e) => patch({ payer: e.target.value })}
              >
                {ids.map((m) => (
                  <option value={m} key={m}>
                    {label(m)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              분담 방식
              <select value={+custom} onChange={(e) => C(!!+e.target.value)}>
                <option value={0}>균등 · 나머지 1원씩 위에서부터</option>
                <option value={1}>직접 입력 (원)</option>
              </select>
            </label>
            {ids.map((m) => (
              <div key={m}>
                <label>
                  <input
                    type="checkbox"
                    checked={members.includes(m)}
                    onChange={() =>
                      patch({
                        split: members.includes(m)
                          ? members.filter((v) => v !== m)
                          : [...members, m],
                        shares: undefined,
                      })
                    }
                  />{" "}
                  {label(m)}
                </label>
                {custom && members.includes(m) && (
                  <input
                    aria-label={label(m) + " 분담액"}
                    type="number"
                    min="0"
                    step="1"
                    value={shares[members.indexOf(m)] || ""}
                    onChange={(e) =>
                      patch({
                        split: members,
                        shares: members.map((v, i) =>
                          v === m ? +e.target.value : shares[i],
                        ),
                      })
                    }
                  />
                )}
              </div>
            ))}
            {custom && <p>남은 분담액 {money(diff)}</p>}
            <label>
              메모
              <input
                value={r.note || ""}
                onChange={(e) => patch({ note: e.target.value })}
              />
            </label>
            {edit.rev !== t.rev ? (
              <p>여행방이 변경됐어요. 닫고 다시 열어주세요.</p>
            ) : (
              <>
                <button
                  className="primary"
                  disabled={
                    !members.length ||
                    !r.name.trim() ||
                    krw(r) < 1 ||
                    krw(r) > 1e12 ||
                    (custom && diff !== 0)
                  }
                >
                  지출 저장
                </button>
                {edit.index >= 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (
                        confirm("이 지출을 삭제할까요?") &&
                        (await save(rows.filter((_, i) => i !== edit.index)))
                      )
                        E(undefined);
                    }}
                  >
                    지출 삭제
                  </button>
                )}
              </>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
