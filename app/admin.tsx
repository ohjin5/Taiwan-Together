import { useEffect, useState } from "react";
import { client } from "../lib/beta";
import { ShieldCheck, ArrowLeft, RefreshCw } from "lucide-react";
type Named = { id: string; name: string };
type Report = {
  stamp: string;
  size: number;
  devices: number;
  members: (Named & { joined: string; admin: boolean; blocked: boolean })[];
  plans: (Named & { author: string; hidden: boolean })[];
  rooms: (Named & { count: number; days: string; city: string })[];
  cities: { city: string; n: number }[];
  daily: {
    day: string;
    joined: number;
    active: number;
    ok: number;
    fail: number;
    gone: number;
  }[];
  features: Record<string, number>;
  history: {
    action: string;
    subject: string;
    actor: string;
    happened: string;
  }[];
  errors: { category: string; hits: number; latest: string }[];
};
const labels: Record<string, string> = {
  hide: "숨김",
  show: "공개 복구",
  restrict: "게시 제한",
  restore: "제한 해제",
  sync: "동기화",
  save: "변경 요청",
  runtime: "화면 실행",
  promise: "비동기 처리",
};
const time = (s: string) =>
  new Date(s).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
export function Admin({ back }: { back: () => void }) {
  const [data, set] = useState<Report>(),
    [busy, B] = useState(false),
    [tab, T] = useState(0),
    [query, Q] = useState(""),
    [msg, M] = useState("");
  async function request(op = "overview", row?: Named) {
    if (
      row &&
      !confirm(
        row.name +
          " · " +
          labels[op] +
          " 작업을 진행할까요? 관리 이력에 기록됩니다.",
      )
    )
      return;
    B(true);
    M("");
    try {
      const { data, error } = await client!.rpc("tt_admin", {
        op,
        target: row?.id ?? null,
      });
      if (error) throw error;
      set(data);
      if (row) M(labels[op] + " 완료");
    } catch {
      set(undefined);
      M("권한과 연결 상태를 확인하고 새로고침해 주세요.");
    } finally {
      B(false);
    }
  }
  useEffect(() => {
    void request();
  }, []);
  const match = (s: string) =>
    s.toLowerCase().includes(query.trim().toLowerCase());
  const d = data?.daily.at(-1);
  const start = data?.daily.findIndex((x) => x.active > 0) ?? -1;
  const names = [...(data?.members || []), ...(data?.plans || [])];
  const lookup = (id: string) =>
    names.find((x) => x.id === id)?.name || id.slice(0, 8);
  return (
    <section className="admin28">
      <div className="line">
        <button onClick={back}>
          <ArrowLeft size={16} /> MY
        </button>
        <button disabled={busy} onClick={() => request()}>
          <RefreshCw size={15} /> 새로고침
        </button>
      </div>
      <h1>
        <ShieldCheck /> 관리자 대시보드
      </h1>
      {(busy || msg) && <p role="status">{busy ? "불러오는 중…" : msg}</p>}
      {data && d && (
        <>
          <small>{time(data.stamp)} 기준 · 한국 시간</small>
          <div className="tabs">
            {["개요", "회원", "여행방", "템플릿", "운영 기록"].map((s, i) => (
              <button
                key={s}
                className={tab === i ? "on" : ""}
                onClick={() => {
                  T(i);
                  Q("");
                  M("");
                }}
              >
                {s}
              </button>
            ))}
          </div>
          {tab === 0 ? (
            <>
              <div className="numbers28">
                {[
                  ["전체 회원", data.members.length],
                  ["오늘 가입", d.joined],
                  ["오늘 활성 회원", d.active],
                  ["여행방", data.rooms.length],
                ].map(([s, n]) => (
                  <div key={s}>
                    {s}
                    <b>{n}</b>
                  </div>
                ))}
              </div>
              <article>
                <h2>최근 14일</h2>
                <small>분홍 · 활성 회원　보라 · 신규 가입</small>
                <div className="chart28">
                  {data.daily.map((x, i) => {
                    const max = Math.max(
                      1,
                      ...data.daily.flatMap((y) => [y.active, y.joined]),
                    );
                    return (
                      <div key={x.day} title={x.day}>
                        <span>{start < 0 || i < start ? "–" : x.active}</span>
                        <div>
                          <i style={{ height: (x.active / max) * 100 + "%" }} />
                          <i style={{ height: (x.joined / max) * 100 + "%" }} />
                        </div>
                        <span>{x.joined}</span>
                        <small>{x.day.slice(-2)}</small>
                      </div>
                    );
                  })}
                </div>
                <small>
                  아래 날짜는 일 단위입니다. 활성 회원은 하루에 한 번 이상 앱
                  데이터를 불러온 회원입니다. – 표시는 첫 활동 기록 이전입니다.
                </small>
              </article>
              <article>
                <h2>인기 여행지</h2>
                {!data.cities.length && <p>아직 여행방이 없습니다.</p>}
                {data.cities.map((x, i) => (
                  <div className="rank28" key={i}>
                    <b>
                      {i + 1}　{x.city}
                    </b>
                    <progress value={x.n} max={data.cities[0].n} />
                    {x.n}개
                  </div>
                ))}
              </article>
              <article>
                <h2>기능별 저장 건수</h2>
                <div className="features28">
                  {Object.entries(data.features).map(([k, n]) => (
                    <div key={k}>
                      {k}
                      <b>{n}</b>
                    </div>
                  ))}
                </div>
              </article>
              <article>
                <h2>운영 상태</h2>
                <p>전체 DB 용량　{(data.size / 1048576).toFixed(1)} MiB</p>
                <p>푸시 구독 기기　{data.devices}대</p>
                <p>
                  공개 템플릿　{data.plans.filter((x) => !x.hidden).length}개
                </p>
              </article>
            </>
          ) : tab === 4 ? (
            <>
              <article>
                <h2>푸시 발송 · 최근 14일</h2>
                <small>
                  푸시 서비스의 접수 결과입니다. 기기 수신 여부는 확인할 수
                  없습니다.
                </small>
                {data.daily.every((x) => !x.ok && !x.fail && !x.gone) && (
                  <p>발송 결과가 없습니다.</p>
                )}
                {data.daily
                  .slice()
                  .reverse()
                  .filter((x) => x.ok + x.fail + x.gone)
                  .map((x) => (
                    <p key={x.day}>
                      {x.day} · 접수 {x.ok}　실패 {x.fail}　만료 {x.gone}
                    </p>
                  ))}
              </article>
              <article>
                <h2>오류 보고 · 최근 14일</h2>
                <small>
                  회원별로 같은 유형은 1분에 한 번 집계합니다. 원문은 수집하지
                  않습니다.
                </small>
                {!data.errors.length && <p>보고된 오류가 없습니다.</p>}
                {data.errors.map((x, i) => (
                  <p key={i}>
                    {time(x.latest)} · {labels[x.category]} {x.hits}건
                  </p>
                ))}
              </article>
              <article>
                <h2>관리 이력 · 최근 50건</h2>
                {!data.history.length && <p>관리 이력이 없습니다.</p>}
                {data.history.map((x, i) => (
                  <p key={i}>
                    {time(x.happened)} · {lookup(x.actor)} → {lookup(x.subject)}{" "}
                    · {labels[x.action]}
                  </p>
                ))}
              </article>
            </>
          ) : (
            <>
              <input
                type="search"
                placeholder="이름 또는 키워드 검색"
                aria-label="검색"
                value={query}
                onChange={(e) => Q(e.target.value)}
              />
              {tab === 1 && (
                <p>게시 제한은 새 공개 템플릿 등록만 차단합니다.</p>
              )}
              <div className="results28">
                {tab === 1 &&
                  data.members
                    .filter((x) => match(x.name + " " + x.id.slice(0, 8)))
                    .map((x) => (
                      <article key={x.id}>
                        <b>
                          {x.name} ·{" "}
                          {x.admin
                            ? "관리자"
                            : x.blocked
                              ? "게시 제한 중"
                              : "회원"}
                        </b>
                        <p>
                          {x.joined} 가입 · {x.id.slice(0, 8)}
                        </p>
                        {!x.admin && (
                          <button
                            disabled={busy}
                            onClick={() =>
                              request(x.blocked ? "restore" : "restrict", x)
                            }
                          >
                            {x.blocked ? "제한 해제" : "게시 제한"}
                          </button>
                        )}
                      </article>
                    ))}
                {tab === 2 &&
                  data.rooms
                    .filter((x) => match(x.name + " " + x.city))
                    .map((x) => (
                      <article key={x.id}>
                        <b>{x.name}</b>
                        <p>
                          {x.city} · {x.days}일 · {x.count}명
                        </p>
                      </article>
                    ))}
                {tab === 3 &&
                  data.plans
                    .filter((x) => match(x.name + " " + x.author))
                    .map((x) => (
                      <article key={x.id}>
                        <b>{x.name}</b>
                        <p>
                          {x.author} · {x.hidden ? "숨김" : "공개"}
                        </p>
                        <button
                          disabled={busy}
                          onClick={() => request(x.hidden ? "show" : "hide", x)}
                        >
                          {x.hidden ? "공개 복구" : "숨김"}
                        </button>
                      </article>
                    ))}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
