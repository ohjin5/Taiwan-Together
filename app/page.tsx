"use client";
import { Documents } from "./documents";
import { Admin } from "./admin";
import { KakaoAuth, KakaoShare } from "./kakao";
import { Live } from "./live";
import { Preferences, stopPush, Dock, Quick } from "./mobile";
import { Ledger, Inbox } from "./ledger";
import { krw } from "../lib/ledger";
import { Scrapbook } from "./scrapbook";
import { Wardrobe } from "./wardrobe";
import { Dashboard, Planner } from "./planner";
import { useRef, useState, useEffect, FormEvent } from "react";
import {
  Plane,
  Plus,
  ArrowLeft,
  BookOpen,
  House,
  UserRound,
  Ticket,
  ChevronRight,
  Copy,
  MapPin,
  PenLine,
  Trash2,
} from "lucide-react";
import { Animal, animals } from "./animals";
import {
  initial,
  readPlan,
  copyPlan,
  dateAt,
  sections,
  uid,
  State,
  Trip,
  shareable,
  Plan,
  Entry,
} from "../lib/alpha";
import { client, empty, init, load, login, rpc } from "../lib/beta";
const won = (n: number) => Math.round(n).toLocaleString("ko") + "원";
const localDay = () => new Date().toLocaleDateString("sv-SE");
const photo = (n: string) => "/" + n + ".webp";
const cover = (p: Plan) =>
  p.cover === "food" ? "night" : p.cover === "sea" ? "sky" : p.cover;
const rates: Record<string, number> = {
  TWD: 44,
  JPY: 9,
  KRW: 1,
  VND: 0.055,
  USD: 1400,
  EUR: 1500,
  THB: 40,
};
function report(kind: string) {
  if (client && navigator.onLine)
    void Promise.resolve(client.rpc("tt_fault", { kind })).catch(() => {});
}
export default function Page() {
  const [themeOnly, themeMode] = useState(false);
  const [candidateView, CV] = useState(false);
  const [step, stepTo] = useState(0);

  const [db, set] = useState<State>(),
    [page, go] = useState("홈"),
    [id, select] = useState(""),
    [plan, preview] = useState<Plan>(),
    [day, D] = useState(0),
    [tab, T] = useState(0),
    [form, F] = useState(""),
    [idx, I] = useState(-1),
    [animal, A] = useState(0),
    [currency, C] = useState("KRW"),
    [q, Q] = useState(""),
    [err, E] = useState("");

  const [working, workingSet] = useState(false);
  const busy = useRef(false),
    epoch = useRef(0);
  const [invitation, setInvitation] = useState("");
  useEffect(() => {
    const u = new URL(location.href),
      code = new URLSearchParams(u.hash.slice(1)).get("invite"),
      rid = u.searchParams.get("room");
    if (code && /^[a-z0-9]{12}$/i.test(code)) {
      sessionStorage.setItem("invite31", code);
      history.replaceState(null, "", "/");
    }
    if (rid && /^[a-f0-9-]{36}$/i.test(rid))
      sessionStorage.setItem("room31", rid);
    if (u.searchParams.has("error") || u.hash.includes("error_description="))
      alert(
        "카카오 인증을 완료하지 못했습니다. 동의 항목과 계정 연결 상태를 확인하세요.",
      );
    if (!db?.active) return;
    const c = sessionStorage.getItem("invite31"),
      r = sessionStorage.getItem("room31");
    if (!c && !r) return;
    sessionStorage.removeItem("invite31");
    sessionStorage.removeItem("room31");
    history.replaceState(null, "", "/");
    if (c) {
      setInvitation(c);
      modal("코드로 참여");
      return;
    }
    const trip = db.trips.find((t) => t.id === r);
    if (trip) {
      open(trip);
      T(0);
      D(-1);
    } else alert("해당 여행방 멤버만 일정을 볼 수 있습니다.");
  }, [db?.active]);
  const [offline, status] = useState(false);
  useEffect(() => {
    if (!client) return;
    let alive = true;
    init()
      .then((s) => {
        if (alive) set(s);
      })
      .catch(() => {
        if (alive) status(true);
      });
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        epoch.current++;
        set(empty);
        home("로그인");
      }
      if (event === "SIGNED_IN" && session && !busy.current)
        setTimeout(() => {
          if (alive && !busy.current)
            init()
              .then((s) => {
                if (alive) {
                  set(s);
                  if (!session.user.app_metadata.providers?.includes("kakao"))
                    home();
                }
              })
              .catch(() => status(true));
        }, 0);
    });
    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (!db?.active || form) return;
    let alive = true;
    async function refresh() {
      if (busy.current || document.hidden) return;
      const token = epoch.current;
      try {
        const next = await load();
        if (alive && token === epoch.current) {
          set(next);
          status(false);
          if (id && !next.trips.some((t) => t.id === id)) home();
        }
      } catch {
        if (alive) {
          status(true);
          report("sync");
        }
      }
    }
    const timer = setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [db?.active, form, id]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page, id, tab]);
  useEffect(() => {
    if (!db?.active) return;
    const runtime = () => report("runtime"),
      pending = () => report("promise");
    window.addEventListener("error", runtime);
    window.addEventListener("unhandledrejection", pending);
    return () => {
      window.removeEventListener("error", runtime);
      window.removeEventListener("unhandledrejection", pending);
    };
  }, [db?.active]);
  if (!client || (!db && offline))
    return (
      <div className="auth">
        <h1>Trip Together</h1>
        <p>
          {!client
            ? "Supabase 연결 설정이 필요합니다. README의 환경 변수를 확인해주세요."
            : "서버에 연결할 수 없습니다. 네트워크와 베타 SQL 적용 상태를 확인해주세요."}
        </p>
        <button onClick={() => location.reload()}>다시 시도</button>
      </div>
    );
  if (!db) return <div>Trip Together …</div>;
  const state = db;
  async function run(
    op: string,
    arg: object = {},
    after?: (s: State, value: any) => void,
  ) {
    if (busy.current) return false;
    busy.current = true;
    workingSet(true);
    const token = ++epoch.current;
    try {
      const value = await rpc(op, arg);
      const s = await load();
      if (token !== epoch.current) return false;
      set(s);
      status(false);
      after?.(s, value);
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (
        !["invalid code", "conflict", "restricted", "room full"].includes(msg)
      )
        report("save");
      const message =
        msg === "restricted"
          ? "현재 이 계정은 템플릿을 게시할 수 없습니다."
          : msg === "invalid code"
            ? "초대 코드가 만료됐거나 올바르지 않습니다."
            : msg === "room full"
              ? "이미 10명이 참여했어요."
              : msg === "conflict"
                ? "다른 사람이 먼저 수정했습니다. 최신 내용을 확인하고 다시 시도해주세요."
                : "처리를 완료하지 못했습니다. 연결 상태와 권한을 확인하고 새로고침해주세요.";
      if (msg === "conflict" || msg === "denied") {
        F("");
        try {
          const s = await load();
          if (token === epoch.current) {
            set(s);
            if (!s.trips.some((t) => t.id === id)) home();
          }
        } catch {
          status(true);
        }
      }
      alert(message);
      return false;
    } finally {
      busy.current = false;
      workingSet(false);
    }
  }
  const me = state.users.find((u) => u.id === state.active);
  const trips = state.trips
    .filter((t) => t.members.includes(state.active))
    .sort((a, b) => a.start.localeCompare(b.start));
  const room = trips.find((t) => t.id === id);
  const p = page === "미리보기" ? plan : room;
  const owner = room?.members[0] === state.active;
  function move27(n: number) {
    CV(n === 9);
    themeMode(false);
    if (n === 9 || n === 0) D(-1);
    else if (day < 0 && n !== 0) D(0);
    T(n === 9 ? 0 : n);
    window.scrollTo(0, 0);
  }
  function open(t: Trip) {
    window.scrollTo(0, 0);
    select(t.id);
    themeMode(false);
    go("여행");
    CV(false);
    T(7);
    D(0);
    F("");
  }
  function home(dest = "홈") {
    window.scrollTo(0, 0);
    go(dest);
    F("");
    select("");
    preview(undefined);
    Q("");
    E("");
  }
  function modal(s: string) {
    stepTo(0);
    F(s);
    E("");
  }
  function update(v: Partial<Trip>) {
    if (!room) return Promise.resolve(false);
    const ref = { id, rev: room.rev };
    if (v.members)
      return run("remove", {
        ...ref,
        target: room.members.find((m) => !v.members!.includes(m)),
      });
    return run("edit", { ...ref, doc: { ...room, ...v } });
  }
  function rows(list: Entry[]) {
    return update({ lists: room!.lists.map((l, i) => (i === tab ? list : l)) });
  }
  function create(template?: Plan) {
    preview(template);
    C(template?.currency || "KRW");
    modal("여행 만들기");
  }
  const today = localDay();
  const list = p?.lists[tab] || [];
  const entry = list[idx];
  const total = room?.lists[5].reduce((s, r) => s + krw(r), 0) || 0;
  function field(
    label: string,
    name: string,
    value: string | number = "",
    type = "text",
    required = true,
  ) {
    return (
      <label>
        {label}
        <input
          name={name}
          defaultValue={value}
          type={type}
          required={required}
          min={type === "number" ? 0 : undefined}
          step={type === "number" ? "any" : undefined}
          maxLength={100}
        />
      </label>
    );
  }
  const faces = (
    <div className="faces">
      {animals.map((a, i) => (
        <button
          type="button"
          key={a}
          aria-label={a}
          className={animal === i ? "on" : ""}
          onClick={() => A(i)}
        >
          <Animal type={i} face />
        </button>
      ))}
    </div>
  );
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (form === "여행 만들기" && step < 3) {
      const current = e.currentTarget.querySelectorAll<HTMLInputElement>(
        '[data-active="yes"] input',
      );
      for (const el of current) if (!el.reportValidity()) return;
      const fd = new FormData(e.currentTarget);
      if (
        step === 1 &&
        fd.has("end") &&
        String(fd.get("end")) < String(fd.get("start"))
      )
        return E("종료일을 확인해주세요.");
      stepTo(step + 1);
      E("");
      return;
    }
    const data = new FormData(e.currentTarget);
    const get = (k: string) => String(data.get(k) || "").trim();
    const name = get("name"),
      user = get("user").toLowerCase(),
      pass = String(data.get("password")),
      start = get("start");
    if (data.has("name") && !name) return E("이름을 입력해주세요.");
    if (!me) {
      if (!/^[a-z0-9_]{3,24}$/.test(user))
        return E("아이디는 영문, 숫자, 밑줄로 3~24자를 입력해주세요.");
      if (
        page === "회원가입" &&
        (pass.length < 8 || pass !== data.get("again"))
      )
        return E("비밀번호는 8자 이상, 두 입력이 같아야 해요.");
      if (busy.current) return;
      busy.current = true;
      workingSet(true);
      epoch.current++;
      try {
        await login(
          user,
          pass,
          page === "회원가입" ? { name, animal } : undefined,
        );
        set(await init());
        home();
      } catch (e) {
        E(e instanceof Error ? e.message : "로그인 실패");
      } finally {
        busy.current = false;
        workingSet(false);
      }
      return;
    }
    if (form === "여행 만들기" || form === "여행 설정") {
      const base = form === "여행 설정" ? room : plan;
      const days =
        base?.days ||
        1 + (Date.parse(get("end")) - Date.parse(start)) / 86400000;
      if (!Number.isInteger(days) || days < 1 || days > 365)
        return E("여행 기간은 1~365일로 설정해주세요.");
      const city = get("city"),
        rate = currency === "KRW" ? 1 : +get("rate");
      if (!city || !rate || !/^[A-Z]{3}$/.test(currency))
        return E("여행지와 통화 코드 3자리, 양수 환율을 입력해주세요.");
      const details = {
        name,
        start,
        days,
        city,
        currency,
        rate,
        budget: +get("budget"),
        tags: data.getAll("tags").map(String),
      };
      if (form === "여행 설정") {
        if (!(await update(details))) return;
      } else {
        const t = {
          ...copyPlan(
            plan || {
              ...details,
              cover: "flight",
              author: me.name,
              lists: [[], [], [], []],
            },
            start,
            me.id,
          ),
          ...details,
        };
        if (
          !(await run("create", { id: t.id, doc: t }, (s) =>
            open(s.trips.find((x) => x.id === t.id)!),
          ))
        )
          return;
      }
    } else if (form === "코드로 참여") {
      if (
        !(await run("join", { code: get("code") }, (s, rid) =>
          open(s.trips.find((x) => x.id === rid)!),
        ))
      )
        return;
    } else if (form === "프로필 수정") {
      if (!(await run("profile", { name, animal }))) return;
    } else if (form === "템플릿 공유") {
      const selected = data.getAll("publicStop").map(Number);
      if (!selected.length) return E("공개할 방문 장소를 선택하세요.");
      if (!(await run("publish", { id, rev: room?.rev, name, selected })))
        return;
      home("템플릿");
    } else {
      const r = {
        ...entry,
        name,
        note: get("note"),
        day,
        time: get("time"),
        place: get("place"),
        amount: +get("amount"),
        rate: room?.rate,
      };
      if (tab === 5 && !r.amount) return E("금액을 입력해주세요.");
      if (
        !(await rows(
          entry ? list.map((x, i) => (i === idx ? r : x)) : [...list, r],
        ))
      )
        return;
    }
    F("");
  }
  const notice = <small>v3.1 · {offline ? "동기화 지연" : "Supabase"}</small>;
  if (!me)
    return (
      <div className="auth">
        <h1>✈ Trip Together</h1>
        <form onSubmit={submit}>
          <h2>{page === "회원가입" ? page : "로그인"}</h2>
          {notice}
          <p>
            이메일 없이 아이디로 가입하세요. 비밀번호 찾기는 아직 지원하지
            않습니다.
          </p>
          {field("아이디", "user")}
          {field("비밀번호", "password", "", "password")}
          {page === "회원가입" && (
            <>
              {field("비밀번호 확인", "again", "", "password")}
              {field("닉네임", "name")}
              {faces}
            </>
          )}
          <p role="alert">{err}</p>
          <button className="primary" disabled={working}>
            {page === "회원가입" ? page : "로그인"}
          </button>
          <button
            type="button"
            onClick={() => home(page === "회원가입" ? "로그인" : "회원가입")}
          >
            {page === "회원가입" ? "로그인으로 돌아가기" : "회원가입"}
          </button>
          {page !== "회원가입" && <KakaoAuth />}
        </form>
      </div>
    );
  const base = form === "여행 설정" ? room : plan;
  const cards = (items: Plan[]) => (
    <div className="grid">
      {items.map((a, i) => {
        const t = "start" in a ? (a as Trip) : null;
        return (
          <button
            key={i}
            className="card"
            onClick={() => {
              if (t) open(t);
              else {
                preview(a);
                go("미리보기");
                T(0);
                D(-1);
              }
            }}
          >
            <div
              className="photo"
              style={{ backgroundImage: "url(" + photo(cover(a)) + ")" }}
            >
              <span>
                {t
                  ? t.start > today
                    ? "D-" +
                      (Date.parse(t.start) - Date.parse(today)) / 86400000
                    : dateAt(t.start, t.days - 1) < today
                      ? "여행 완료"
                      : "여행 중"
                  : a.days + "일 코스"}
              </span>
            </div>
            <div className="pad">
              <small>{a.city}</small>
              <h3>{a.name}</h3>
              <div className="line">
                <small>
                  {t
                    ? t.start +
                      " ~ " +
                      dateAt(t.start, t.days - 1) +
                      " · " +
                      t.members.length +
                      "명"
                    : a.author + " · 일정 " + a.lists[0].length + "개"}
                </small>
                <ChevronRight size={17} />
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
  function download(a: Plan) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify({
            ...a,
            pid: undefined,
            publisher: undefined,
            version: 1,
          }),
        ],
        {
          type: "application/json",
        },
      ),
    );
    link.download = "Trip-Together-" + a.name + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }
  const nav = ["홈", "템플릿", "MY"];
  return (
    <>
      <header className={room ? "inTrip27" : ""}>
        <div className="line">
          <button className="logo" onClick={() => home()}>
            <Plane fill="currentColor" /> Trip Together
          </button>
          <nav>
            {nav.map((s, i) => {
              const Icon = [House, BookOpen, UserRound][i];
              return (
                <button
                  className={page === s ? "active" : ""}
                  key={s}
                  onClick={() => home(s)}
                >
                  <Icon size={18} />
                  {s}
                </button>
              );
            })}
          </nav>
          <Inbox
            state={state}
            run={run}
            jump={(t, n) => {
              open(t);
              T(n === 9 ? 0 : n);
              CV(n === 9);
              if (n === 9 || n === 0) D(-1);
            }}
          />
          <button
            className="avatar"
            onClick={() => home("MY")}
            aria-label="내 프로필"
          >
            <Animal type={me.animal} face />
          </button>
        </div>
      </header>
      {working && (
        <div className="saving" role="status">
          변경 사항 저장 중…
        </div>
      )}
      {room && <Dock key={room.id} tab={tab} move={move27} />}
      <main className={room ? (tab === 7 ? "room27" : "room27 compact27") : ""}>
        {page === "홈" && (
          <>
            <div className="hero">
              <div>
                <small>TRIP TOGETHER　/　나의 여행</small>
                <h1>{me.name}님, 어디로 떠날까요?</h1>
                <div className="actions">
                  <button className="primary" onClick={() => create()}>
                    <Plus />
                    여행 만들기
                  </button>
                  <button onClick={() => modal("코드로 참여")}>
                    <Ticket />
                    코드로 참여
                  </button>
                </div>
              </div>
              <div className="mascot">
                <Animal type={me.animal} travel />
              </div>
            </div>
            <h2>
              내 여행 <em>{trips.length}</em>
            </h2>
            {!trips.length && (
              <p>새 여행을 만들거나 마음에 드는 템플릿을 복사해 보세요.</p>
            )}
            {cards([
              ...trips.filter((t) => dateAt(t.start, t.days - 1) >= today),
              ...trips
                .filter((t) => dateAt(t.start, t.days - 1) < today)
                .reverse(),
            ])}
            <div className="line">
              <h2>여행자들의 템플릿</h2>
              <button onClick={() => home("템플릿")}>
                전체 보기 <ChevronRight size={16} />
              </button>
            </div>
            {cards(state.plans.slice(0, 3))}
          </>
        )}
        {page === "템플릿" && (
          <>
            <h1>여행 템플릿</h1>
            <label className="upload">
              ＋ 템플릿 파일 가져오기
              <input
                type="file"
                accept=".json,application/json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  try {
                    if (file.size > 500000) throw Error();
                    const a = {
                      ...readPlan(await file.text()),
                    };

                    preview(a);
                    go("미리보기");
                    T(0);
                    D(-1);
                  } catch {
                    alert(
                      "Trip Together 템플릿 JSON 파일을 선택해주세요. (최대 500KB)",
                    );
                  }
                }}
              />
            </label>
            <p>
              마음에 드는 일정을 복사해서 우리만의 여행을 만들어 보세요. 예시와
              회원들이 공유한 여행이 표시됩니다.
            </p>
            <input
              type="search"
              placeholder="여행지, 제목, 작성자 검색"
              value={q}
              onChange={(e) => Q(e.target.value)}
            />
            <div className="days">
              {[
                "전체",
                "첫 여행",
                "아이",
                "부모님",
                "친구",
                "혼자",
                "제주",
                "오사카",
              ].map((tag) => (
                <button
                  key={tag}
                  className={q === (tag === "전체" ? "" : tag) ? "on" : ""}
                  onClick={() => Q(tag === "전체" ? "" : tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
            {cards(
              state.plans.filter((a) =>
                (a.city + a.name + a.author + (a.tags || []).join("")).includes(
                  q.trim(),
                ),
              ),
            )}
          </>
        )}
        {page === "관리" &&
          (state.admin ? (
            <Admin key={me.id} back={() => home("MY")} />
          ) : (
            <button onClick={() => home("MY")}>MY로 돌아가기</button>
          ))}
        {page === "MY" && (
          <div className="panel">
            <div className="portrait">
              <Animal type={me.animal} />
            </div>
            <h2>{me.name}</h2>
            {state.admin && (
              <button className="primary" onClick={() => home("관리")}>
                관리자 대시보드
              </button>
            )}
            <Preferences />
            <KakaoAuth link />
            <details className="mine30">
              <summary>내 여행 문서 관리</summary>
              <Documents key={me.id} me={me.id} />
            </details>
            <p>
              {me.name} · 여행 {trips.length}개
            </p>
            <div className="actions">
              <button
                onClick={() => {
                  A(me.animal);
                  modal("프로필 수정");
                }}
              >
                프로필 수정
              </button>
              <button
                onClick={() => {
                  void stopPush()
                    .catch(() => {})
                    .then(() => client!.auth.signOut({ scope: "local" }))
                    .then(({ error }) => {
                      if (error) alert(error.message);
                    });
                  home("로그인");
                }}
              >
                로그아웃
              </button>
            </div>
          </div>
        )}
        {p && (
          <>
            <button onClick={() => home(room ? "홈" : "템플릿")}>
              <ArrowLeft size={17} />
              {room ? "내 여행" : "템플릿 목록"}
            </button>
            <div
              className="banner"
              style={{
                backgroundImage:
                  "linear-gradient(90deg,#161324dd,#16132425),url(" +
                  photo(cover(p)) +
                  ")",
              }}
            >
              <strong>
                {p.city} · {p.days}일
              </strong>
              <h1>{p.name}</h1>
              {room
                ? room.start +
                  " ~ " +
                  dateAt(room.start, p.days - 1) +
                  " · " +
                  room.members.length +
                  "명"
                : p.author + "님의 템플릿"}
            </div>
            {!room && (
              <p>
                방문 시간과 위치는 예시입니다. 복사 후 출발지, 항공편, 숙소를 내
                일정에 맞게 추가하세요.
              </p>
            )}
            <div className="actions">
              {!room ? (
                <>
                  <button className="primary" onClick={() => create(p)}>
                    <Copy />내 여행으로 복사
                  </button>
                  <button onClick={() => download(p)}>파일로 저장</button>
                  {p.publisher === me.id && (
                    <button
                      onClick={() => {
                        if (
                          confirm(
                            "목록에서 이 템플릿을 삭제할까요? 기존 여행은 유지됩니다.",
                          )
                        ) {
                          void run("unpublish", { id: p.pid });
                          home("템플릿");
                        }
                      }}
                    >
                      공유 취소
                    </button>
                  )}
                </>
              ) : owner ? (
                <>
                  <button onClick={() => modal("여행 설정")}>여행 설정</button>
                  <button onClick={() => modal("템플릿 공유")}>
                    템플릿 공유
                  </button>
                  <button className="primary" onClick={() => T(6)}>
                    동행 초대
                  </button>
                </>
              ) : null}
            </div>
            {p.tags?.length ? (
              <p>{p.tags.map((t) => "#" + t).join("　")}</p>
            ) : null}
            {room && tab === 7 && <Quick move={move27} />}
            {room && tab !== 7 && (
              <div className="context27">
                <small>{p.name}</small>
                <h2>
                  {tab === 8
                    ? "스크랩북"
                    : tab === 3
                      ? "코디 · 짐싸기"
                      : sections[tab]}
                </h2>
              </div>
            )}
            <div className="tabs">
              {room && (
                <button className={tab === 7 ? "on" : ""} onClick={() => T(7)}>
                  여행 홈
                </button>
              )}
              {room && (
                <button className={tab === 8 ? "on" : ""} onClick={() => T(8)}>
                  스크랩북
                </button>
              )}
              {room && (
                <button
                  className={tab === 3 ? "on" : ""}
                  onClick={() => {
                    if (day < 0) D(0);
                    themeMode(false);
                    T(3);
                  }}
                >
                  코디 · 짐싸기
                </button>
              )}
              {sections.slice(0, room ? 7 : 4).map((s, i) =>
                room && i === 3 ? null : (
                  <button
                    key={s}
                    className={tab === i ? "on" : ""}
                    onClick={() => {
                      if (i === 0) D(-1);
                      else if (day < 0) D(0);
                      CV(false);
                      themeMode(false);
                      T(i);
                    }}
                  >
                    {s}
                  </button>
                ),
              )}
            </div>
            {tab === 3 && room && themeOnly && (
              <button className="on" onClick={() => themeMode(false)}>
                〈 동행자 코디 보기
              </button>
            )}
            {tab === 3 && (!room || themeOnly) && (
              <div className="days">
                {Array.from({ length: p.days }, (_, i) => (
                  <button
                    className={day === i ? "on" : ""}
                    key={i}
                    onClick={() => D(i)}
                  >
                    Day {i + 1}
                    {room && " · " + dateAt(room.start, i).slice(5)}
                  </button>
                ))}
              </div>
            )}
            {room && tab === 5 ? (
              <Ledger
                key={room.id}
                room={room}
                state={state}
                run={run}
                save={rows}
              />
            ) : room && tab === 3 && !themeOnly ? (
              <Wardrobe
                key={room.id}
                room={room}
                users={state.users}
                me={me}
                day={Math.max(day, 0)}
                choose={D}
                theme={(d) => {
                  D(d);
                  themeMode(true);
                }}
              />
            ) : room && tab === 8 ? (
              <Scrapbook
                key={room.id}
                room={room}
                user={me.id}
                add={async (r) => {
                  const ok = await update({
                    lists: room.lists.map((l, i) => (i === 0 ? [...l, r] : l)),
                  });
                  if (ok) {
                    CV(!!r.scope);
                    D(r.scope === "trip" ? -1 : r.day);
                    T(0);
                  }
                  return ok;
                }}
              />
            ) : room && tab === 7 ? (
              <Dashboard
                t={room}
                total={total}
                go={(i, d) => {
                  D(d);
                  themeMode(false);
                  T(i);
                }}
              />
            ) : tab === 0 ? (
              <Planner
                key={id + String(candidateView)}
                votes={state.group?.votes.filter((v) => v.rid === id) || []}
                me={me.id}
                vote={(sid, on) =>
                  run(on ? "group:vote" : "group:unvote", {
                    room: id,
                    rev: room?.rev,
                    sid,
                  })
                }
                plan={p}
                room={room}
                day={day}
                initialCandidates={candidateView}
                setDay={D}
                save={rows}
              />
            ) : room && tab === 6 ? (
              <div className="panel">
                <Live
                  key={room.id + state.active}
                  room={room}
                  me={state.active}
                  people={state.users}
                />
                {room.members.map((m, i) => {
                  const u = state.users.find((u) => u.id === m)!;
                  return (
                    <div className="line" key={m}>
                      <div className="avatar">
                        <Animal type={u.animal} face />
                      </div>
                      {u.name} {i === 0 ? "· 방장" : ""}
                      {owner && i > 0 ? (
                        <button
                          onClick={() => {
                            if (confirm("동행자를 내보낼까요?"))
                              update({
                                members: room.members.filter((x) => x !== m),
                              });
                          }}
                        >
                          내보내기
                        </button>
                      ) : (
                        <span />
                      )}
                    </div>
                  );
                })}
                {owner && (
                  <>
                    <p>
                      동행자에게 코드를 보내주세요. 코드는 24시간 유효합니다.
                    </p>
                    {room.code && (room.until || 0) > Date.now() && (
                      <KakaoShare room={room} invite />
                    )}
                    {room.code && (room.until || 0) > Date.now() && (
                      <button
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(room.code!);
                            alert("복사했어요.");
                          } catch {
                            alert(room.code);
                          }
                        }}
                      >
                        <Copy />
                        <b>{room.code}</b>
                      </button>
                    )}
                    <button
                      className="primary"
                      onClick={() => run("invite", { id, rev: room.rev })}
                    >
                      {room.code ? "코드 재발급" : "초대 코드 생성"}
                    </button>
                  </>
                )}
                <button
                  className="danger"
                  onClick={() => {
                    if (
                      confirm(
                        owner
                          ? "모두의 여행방을 삭제할까요?"
                          : "여행방에서 나갈까요?",
                      )
                    ) {
                      if (owner) void run("delete", { id, rev: room.rev });
                      else
                        update({
                          members: room.members.filter((m) => m !== me.id),
                        });
                      home();
                    }
                  }}
                >
                  {owner ? "여행방 삭제" : "여행방 나가기"}
                </button>
              </div>
            ) : (
              <>
                {room && tab === 4 && (
                  <Documents key={room.id + me.id} room={room} me={me.id} />
                )}
                <div className="line">
                  <h2>{tab === 3 ? "공동 드레스코드" : sections[tab]}</h2>
                  {room && (
                    <button
                      onClick={() => {
                        I(-1);
                        modal(sections[tab] + " 추가");
                      }}
                    >
                      <Plus size={17} />
                      추가
                    </button>
                  )}
                </div>
                {!list.some((r) => ![0, 3].includes(tab) || r.day === day) && (
                  <p>등록된 항목이 없어요.</p>
                )}
                {list
                  .map((r, i) => ({ r, i }))
                  .filter(({ r }) => ![0, 3].includes(tab) || r.day === day)
                  .sort((a, b) =>
                    (a.r.time || "").localeCompare(b.r.time || ""),
                  )
                  .map(({ r, i }) => (
                    <div key={i} className="row">
                      {room && tab !== 5 && (
                        <input
                          aria-label="완료"
                          type="checkbox"
                          checked={!!r.done}
                          onChange={() =>
                            rows(
                              list.map((x) =>
                                x === r ? { ...x, done: !r.done } : x,
                              ),
                            )
                          }
                        />
                      )}
                      {r.img && <img alt="" src={photo(r.img)} />}
                      <div className="body">
                        {r.time && <em>{r.time}</em>}
                        <h3
                          style={{
                            textDecoration: r.done ? "line-through" : "",
                          }}
                        >
                          {r.name}
                        </h3>
                        {r.note && <small>{r.note}</small>}
                        {tab === 5 && (
                          <p>
                            {r.amount} {room?.currency} ·{" "}
                            {won(r.amount! * r.rate!)}
                          </p>
                        )}
                        {tab < 2 && (
                          <a
                            href={
                              "https://www.google.com/maps/search/?api=1&query=" +
                              encodeURIComponent(
                                r.place || p.city + " " + r.name,
                              )
                            }
                            target="_blank"
                            rel="noreferrer"
                          >
                            <MapPin size={14} />
                            지도
                          </a>
                        )}
                      </div>
                      {room && (
                        <button
                          aria-label="수정"
                          onClick={() => {
                            I(i);
                            modal(sections[tab] + " 수정");
                          }}
                        >
                          <PenLine size={16} />
                        </button>
                      )}
                    </div>
                  ))}
              </>
            )}
          </>
        )}
        <footer>
          {notice} · <a href="/photos.html">사진 출처</a>
        </footer>
      </main>
      {form && (
        <div className="shade">
          <form
            role="dialog"
            aria-label={form}
            onSubmit={submit}
            noValidate={form === "여행 만들기" && step < 3}
          >
            <div className="line">
              <h2>{form}</h2>
              <button type="button" onClick={() => F("")}>
                닫기
              </button>
            </div>
            {form === "여행 만들기" || form === "여행 설정" ? (
              <>
                {base && (
                  <p>
                    {base.days}일 코스 ·{" "}
                    {room
                      ? "시작일을 바꾸면 모든 일정이 이동합니다."
                      : "일정, 맛집, 준비물, 공동 드레스코드만 복사합니다."}
                  </p>
                )}
                {!room && (
                  <div className="steps">
                    {["여행지", "날짜", "스타일", "예산"].map((x, i) => (
                      <b key={x} className={step === i ? "on" : ""}>
                        {i + 1} {x}
                      </b>
                    ))}
                  </div>
                )}
                <div
                  hidden={!room && step !== 0}
                  data-active={step === 0 ? "yes" : "no"}
                >
                  {field("여행 이름", "name", base?.name)}
                  {field("여행지 · 국가와 도시", "city", base?.city)}
                  <small>여러 도시는 쉼표로 구분하세요.</small>
                </div>
                <div
                  hidden={!room && step !== 1}
                  data-active={step === 1 ? "yes" : "no"}
                >
                  {field("시작일", "start", room?.start || today, "date")}
                  {!base && field("종료일", "end", today, "date")}
                </div>
                <div hidden={!room && step !== 2}>
                  {[
                    [
                      "혼자",
                      "친구",
                      "연인",
                      "부부",
                      "가족",
                      "아이와",
                      "부모님과",
                    ],
                    [
                      "먹방",
                      "여유롭게",
                      "알차게",
                      "쇼핑",
                      "자연",
                      "문화·예술",
                      "액티비티",
                      "사진",
                      "카페",
                      "휴양",
                    ],
                  ].map((tags, i) => (
                    <section key={i}>
                      <h3>
                        {i ? "어떤 여행을 원하세요?" : "누구와 떠나세요?"}
                      </h3>
                      <div className="tagGrid">
                        {tags.map((t) => (
                          <label key={t}>
                            <input
                              name="tags"
                              type="checkbox"
                              value={t}
                              defaultChecked={base?.tags?.includes(t)}
                            />
                            {t}
                          </label>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
                <div hidden={!room && step !== 3}>
                  <p>
                    초대받은 동행자와만 공유됩니다. 방장이 나중에 템플릿을 따로
                    공개할 수 있어요.
                  </p>
                  {field("총 예산 (원)", "budget", room?.budget || 0, "number")}
                  <label>
                    현지 통화 (3자리 코드)
                    <input
                      list="codes"
                      value={currency}
                      maxLength={3}
                      required
                      disabled={!!room?.lists[5].length}
                      onChange={(e) => C(e.target.value.toUpperCase())}
                    />
                  </label>
                  <datalist id="codes">
                    {Object.keys(rates).map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </datalist>
                  {currency !== "KRW" && (
                    <div key={currency}>
                      {field(
                        "1 " + currency + "당 원화 · 예시 환율을 확인하세요",
                        "rate",
                        room?.currency === currency
                          ? room.rate
                          : rates[currency] || 1,
                        "number",
                      )}
                    </div>
                  )}
                </div>
                {!room && step > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      stepTo(step - 1);
                      E("");
                    }}
                  >
                    이전
                  </button>
                )}
              </>
            ) : form === "프로필 수정" ? (
              <>
                {field("닉네임", "name", me.name)}
                {faces}
              </>
            ) : form === "코드로 참여" ? (
              field("초대 코드 12자리", "code", invitation)
            ) : form === "템플릿 공유" ? (
              <>
                <p>
                  닉네임, 여행지, 일수, 아래에서 선택한 방문 장소와
                  시간·위치·유형·체류 시간이 공개됩니다. 개인 메모, 항공편,
                  숙소, 후보와 다른 목록은 제외됩니다.
                </p>
                {field(
                  "템플릿 제목",
                  "name",
                  room?.city + " " + room?.days + "일 코스",
                )}
                <p>
                  공개할 장소를 직접 선택하세요. 주소나 이름에 개인정보가 없는지
                  확인하세요.
                </p>
                {room?.lists[0].map(
                  (r, i) =>
                    shareable(r) && (
                      <label className="review29" key={i}>
                        <input type="checkbox" name="publicStop" value={i} />
                        <span>
                          Day {r.day + 1} · {r.time} {r.name}
                          <small>{r.place}</small>
                        </span>
                      </label>
                    ),
                )}
              </>
            ) : (
              <>
                {field("이름", "name", entry?.name)}
                {tab === 0 && field("시간", "time", entry?.time, "time", false)}
                {tab < 2 &&
                  field("지도 검색어", "place", entry?.place, "text", false)}
                {tab === 5 &&
                  field(
                    "금액 (" + room?.currency + ")",
                    "amount",
                    entry?.amount,
                    "number",
                  )}
                <label>
                  메모
                  <textarea name="note" defaultValue={entry?.note} />
                </label>
                {entry && (
                  <button
                    type="button"
                    className="danger"
                    onClick={() => {
                      if (confirm("이 항목을 삭제할까요?")) {
                        rows(list.filter((x) => x !== entry));
                        F("");
                      }
                    }}
                  >
                    <Trash2 size={15} />
                    삭제
                  </button>
                )}
              </>
            )}
            <p role="alert">{err}</p>
            <button className="primary">
              {form === "여행 만들기"
                ? step < 3
                  ? "다음"
                  : plan
                    ? "복사해서 시작"
                    : "여행 만들기"
                : form === "코드로 참여"
                  ? "참여하기"
                  : form === "템플릿 공유"
                    ? "공유하기"
                    : "저장"}
            </button>
          </form>
        </div>
      )}
    </>
  );
}
