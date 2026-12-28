"use client";
import { useState, useEffect, FormEvent } from "react";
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
  publish,
  dateAt,
  sections,
  uid,
  State,
  Trip,
  Plan,
  Entry,
} from "../lib/alpha";
const key = "trip-together-alpha-1";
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
async function digest(password: string, salt: string) {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return btoa(
    String.fromCharCode(
      ...new Uint8Array(
        await crypto.subtle.deriveBits(
          {
            name: "PBKDF2",
            salt: enc.encode(salt),
            iterations: 600000,
            hash: "SHA-256",
          },
          k,
          256,
        ),
      ),
    ),
  );
}
export default function Page() {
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
  useEffect(() => {
    const saved = localStorage.getItem(key);
    const state = saved ? JSON.parse(saved) : initial(localDay());
    set(state);
    localStorage.setItem(key, JSON.stringify(state));
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page, id, tab]);
  if (!db) return <div>Trip Together …</div>;
  const state = db;
  function save(next: Partial<State>) {
    const s = { ...state, ...next };
    try {
      localStorage.setItem(key, JSON.stringify(s));
      set(s);
    } catch {
      alert("브라우저 저장 공간이 부족해 변경 사항을 저장하지 못했습니다.");
    }
  }
  const me = state.users.find((u) => u.id === state.active);
  const trips = state.trips
    .filter((t) => t.members.includes(state.active))
    .sort((a, b) => a.start.localeCompare(b.start));
  const room = trips.find((t) => t.id === id);
  const p = page === "미리보기" ? plan : room;
  const owner = room?.members[0] === state.active;
  function open(t: Trip) {
    select(t.id);
    go("여행");
    T(0);
    D(0);
    F("");
  }
  function home(dest = "홈") {
    go(dest);
    F("");
    select("");
    preview(undefined);
    Q("");
    E("");
  }
  function modal(s: string) {
    F(s);
    E("");
  }
  function update(v: Partial<Trip>) {
    save({ trips: state.trips.map((t) => (t.id === id ? { ...t, ...v } : t)) });
  }
  function rows(list: Entry[]) {
    update({ lists: room!.lists.map((l, i) => (i === tab ? list : l)) });
  }
  function create(template?: Plan) {
    preview(template);
    C(template?.currency || "KRW");
    modal("여행 만들기");
  }
  const today = localDay();
  const list = p?.lists[tab] || [];
  const entry = list[idx];
  const total =
    room?.lists[5].reduce((s, r) => s + (r.amount || 0) * (r.rate || 1), 0) ||
    0;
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
    const data = new FormData(e.currentTarget);
    const get = (k: string) => String(data.get(k) || "").trim();
    const name = get("name"),
      user = get("user").toLowerCase(),
      pass = String(data.get("password")),
      start = get("start");
    if (data.has("name") && !name) return E("이름을 입력해주세요.");
    if (!me) {
      const u = state.users.find((u) => u.id === user);
      if (page === "회원가입") {
        if (!/^[a-z0-9_]{3,24}$/.test(user) || u)
          return E(
            "사용 가능한 영문, 숫자, 밑줄 조합의 아이디를 입력하세요. (3~24자)",
          );
        if (pass.length < 8 || pass !== data.get("again"))
          return E("비밀번호는 8자 이상, 두 입력이 같아야 해요.");
        const salt = uid();
        save({
          active: user,
          users: [
            ...state.users,
            { name, id: user, animal, salt, hash: await digest(pass, salt) },
          ],
        });
      } else {
        if (!u?.salt || u.hash !== (await digest(pass, u.salt)))
          return E("아이디 또는 비밀번호를 확인해주세요.");
        save({ active: user });
      }
      home();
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
      };
      if (form === "여행 설정") update(details);
      else {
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
        save({ trips: [...state.trips, t] });
        open(t);
      }
    } else if (form === "코드로 참여") {
      const t = state.trips.find(
        (t) =>
          t.code === get("code").toUpperCase() && (t.until || 0) > Date.now(),
      );
      if (!t) return E("코드가 만료되었거나 일치하지 않아요.");
      if (!t.members.includes(me.id)) {
        if (t.members.length >= 10) return E("이미 10명이 참여하고 있어요.");
        save({
          trips: state.trips.map((x) =>
            x === t ? { ...x, members: [...x.members, me.id] } : x,
          ),
        });
      }
      open(t);
    } else if (form === "프로필 수정") {
      save({
        users: state.users.map((u) => (u === me ? { ...u, name, animal } : u)),
      });
    } else if (form === "템플릿 공유") {
      save({
        plans: [
          { ...publish(room!, me.name), publisher: me.id, name },
          ...state.plans,
        ],
      });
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
      rows(entry ? list.map((x, i) => (i === idx ? r : x)) : [...list, r]);
    }
    F("");
  }
  const notice = <small>v2.0 알파 · 이 브라우저에만 저장됩니다</small>;
  if (!me)
    return (
      <div className="auth">
        <h1>✈ Trip Together</h1>
        <form onSubmit={submit}>
          <h2>{page === "회원가입" ? page : "로그인"}</h2>
          {notice}
          <p>체험용 비밀번호를 사용하세요.</p>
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
          <button className="primary">
            {page === "회원가입" ? page : "로그인"}
          </button>
          <button
            type="button"
            onClick={() => home(page === "회원가입" ? "로그인" : "회원가입")}
          >
            {page === "회원가입" ? "로그인으로 돌아가기" : "회원가입"}
          </button>
          <button
            type="button"
            onClick={() => {
              save({ active: "demo0" });
              home();
            }}
          >
            체험 계정으로 입장
          </button>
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
                D(0);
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
      new Blob([JSON.stringify({ ...a, publisher: undefined, version: 1 })], {
        type: "application/json",
      }),
    );
    link.download = "Trip-Together-" + a.name + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }
  const nav = ["홈", "템플릿", "MY"];
  return (
    <>
      <header>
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
          <button
            className="avatar"
            onClick={() => home("MY")}
            aria-label="내 프로필"
          >
            <Animal type={me.animal} face />
          </button>
        </div>
      </header>
      <main>
        {page === "홈" && (
          <>
            <div className="hero">
              <div>
                <small>MY TRIPS</small>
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
                      publisher: me.id,
                    };
                    save({ plans: [a, ...state.plans] });
                    preview(a);
                    go("미리보기");
                    T(0);
                    D(0);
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
              이 브라우저에서 공유한 여행이 표시됩니다.
            </p>
            <input
              type="search"
              placeholder="여행지, 제목, 작성자 검색"
              value={q}
              onChange={(e) => Q(e.target.value)}
            />
            {cards(
              state.plans.filter((a) =>
                (a.city + a.name + a.author).includes(q.trim()),
              ),
            )}
          </>
        )}
        {page === "MY" && (
          <div className="panel">
            <div className="portrait">
              <Animal type={me.animal} />
            </div>
            <h2>{me.name}</h2>
            <p>
              @{me.id} · 여행 {trips.length}개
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
                  save({ active: "" });
                  home("로그인");
                }}
              >
                로그아웃
              </button>
              {me.id === "demo0" && (
                <button
                  className="primary"
                  onClick={() => {
                    save({ active: "" });
                    home("회원가입");
                  }}
                >
                  회원가입
                </button>
              )}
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
                          save({ plans: state.plans.filter((a) => a !== p) });
                          home("템플릿");
                        }
                      }}
                    >
                      목록에서 삭제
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
            <div className="tabs">
              {sections.slice(0, room ? 7 : 4).map((s, i) => (
                <button
                  key={s}
                  className={tab === i ? "on" : ""}
                  onClick={() => T(i)}
                >
                  {s}
                </button>
              ))}
            </div>
            {(tab === 0 || tab === 3) && (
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
            {room && tab === 5 && (
              <div className="panel">
                <small>총 지출 / 예산</small>
                <h2>
                  {won(total)} / {won(room.budget)}
                </h2>
                1 {room.currency} = {room.rate}원
              </div>
            )}
            {room && tab === 6 ? (
              <div className="panel">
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
                      같은 브라우저의 다른 계정에서 사용할 수 있어요. 코드는
                      24시간 유효합니다.
                    </p>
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
                      onClick={() =>
                        update({
                          code: Array.from(
                            crypto.getRandomValues(new Uint8Array(6)),
                            (n) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 32],
                          ).join(""),
                          until: Date.now() + 86400000,
                        })
                      }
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
                      if (owner)
                        save({ trips: state.trips.filter((t) => t !== room) });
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
                <div className="line">
                  <h2>{sections[tab]}</h2>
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
          <form role="dialog" aria-label={form} onSubmit={submit}>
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
                      : "일정, 맛집, 준비물, 코디만 복사합니다."}
                  </p>
                )}
                {field("여행 이름", "name", base?.name)}
                {field("여행지 · 국가와 도시", "city", base?.city)}
                {field("시작일", "start", room?.start || today, "date")}
                {!base && field("종료일", "end", today, "date")}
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
              </>
            ) : form === "프로필 수정" ? (
              <>
                {field("닉네임", "name", me.name)}
                {faces}
              </>
            ) : form === "코드로 참여" ? (
              field("초대 코드 6자리", "code")
            ) : form === "템플릿 공유" ? (
              <>
                <p>
                  이 브라우저의 모든 계정에 닉네임과 여행지, 일정, 맛집, 준비물,
                  코디가 공개됩니다. 메모에 개인정보가 없는지 확인하세요. 예약과
                  가계부, 완료 표시는 제외됩니다.
                </p>
                {field("템플릿 제목", "name", room?.name)}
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
                ? plan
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
