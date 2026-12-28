"use client";
import { sources } from "../lib/sources";
import { useState, useEffect, useRef } from "react";
import {
  House,
  MapPinned,
  Luggage,
  Utensils,
  Wallet,
  CalendarDays,
  Plane,
  Settings,
  Bell,
  ChevronRight,
  Check,
  Plus,
  Heart,
  MapPin,
  ArrowUpRight,
  Shirt,
  Ticket,
  Hotel,
  Camera,
  ArrowUp,
  ArrowDown,
  GripVertical,
  ChevronLeft,
  Star,
  ArrowRight,
  SlidersHorizontal,
  BookMarked,
  PenLine,
  Compass,
  NotebookPen,
  CloudOff,
  CheckCheck,
  Clock,
  Bookmark,
  Search,
  Sparkles,
  PlaneTakeoff,
  PlaneLanding,
  CircleCheckBig,
  PiggyBank,
  ReceiptText,
  Copy,
  Download,
  Send,
  ExternalLink,
  Trash2,
  Menu,
  ImagePlus,
} from "lucide-react";
import { Animal, Pair } from "./animals";
import {
  Brand,
  Faces,
  Head,
  Dialog,
  Login,
  Link,
  MapLinks,
  FileLink,
  Tick,
  Add,
  Field,
  Flag,
} from "./ui";
import { useTrip, client } from "../lib/useTrip";
import { dates, days, tours, hotel, codes } from "../lib/seed";
import {
  Row,
  Change,
  look,
  today,
  won,
  totals,
  money,
  exportData,
  parts,
  styles,
  palette,
  shareA,
} from "../lib/model";

const nav = ["홈", "일정", "준비물", "먹방", "가계부", "예약", "데일리 코디"];
const icons = [House, MapPinned, Luggage, Utensils, Wallet, Ticket, Shirt];
const titles = [
  "",
  "여행 일정",
  "준비물",
  "먹방 도장깨기",
  "우리 가계부",
  "예약 관리",
  "데일리 코디",
];
const uid = () => crypto.randomUUID();
const sorted = (list: Row[]) => [...list].sort((a, b) => a.order - b.order);
const photo = (x: Row) => "/" + x.img + ".webp";
const valid = (url: string) => /^https?:\/\//.test(url);
const category = ["식비", "교통", "쇼핑", "관광", "숙박", "항공", "기타"];
const confirmed = (x: Row) =>
  ["예약 완료", "발권 완료", "이용 완료", "불필요", "취소"].includes(x.status);
const download = (name: string, value: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([value], {
      type: name.endsWith("csv") ? "text/csv" : "application/json",
    }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
function Label({ children }: { children: React.ReactNode }) {
  return <span className="tag">{children}</span>;
}
export default function Page() {
  const t = useTrip();
  const { db, people, me, tell } = t;
  const [tab, setTab] = useState(0),
    [day, setDay] = useState(0),
    [part, select] = useState(0),
    [date, setDate] = useState(dates[0]);
  const [filter, filterBy] = useState("전체"),
    [area, chooseArea] = useState(""),
    [search, query] = useState("");
  const [modal, open] = useState(""),
    [x, set] = useState<Row>({ id: "" }),
    [file, attach] = useState<File>(),
    [rev, version] = useState(0);
  const [token, invite] = useState(""),
    [uploading, spin] = useState(false);
  const drag = useRef("");
  useEffect(() => {
    const update = () => setDate(today());
    update();
    const id = setInterval(update, 30000);
    return () => clearInterval(id);
  }, []);
  const active = Math.min(
    3,
    Math.max(
      0,
      Math.round((Date.parse(date) - Date.parse(dates[0])) / 86400000),
    ),
  );
  useEffect(() => {
    setDay(active);
  }, [active]);
  useEffect(() => {
    if (!t.message) return;
    const tm = setTimeout(() => tell(""), 4800);
    return () => clearTimeout(tm);
  }, [t.message]);
  const go = (i: number) => {
    tell("");
    setTab(i);
    open("");
    filterBy("전체");
    query("");
    chooseArea("");
    window.scrollTo({ top: 0 });
  };
  const edit = (k: string, row: Row = { id: uid() }) => {
    tell("");
    set({ ...row });
    version(t.rev);
    attach(undefined);
    open(k);
  };
  const find = (k: string, id: string) => db[k].find((r) => r.id === id);
  const save = (kind: string, row: Row, del = false) =>
    t.save([{ kind, row, del }]);
  const member = (id: string) => people.find((p) => p.id === id);
  const who = (id: string) => member(id)?.name || (id ? "메이트" : "미지정");
  const owners = [["", "미지정"], ...people.map((p) => [p.id, p.name])];
  const checks = sorted(db.checklist_items),
    left = checks.filter((a) => !a.done);
  const percent = checks.length
    ? Math.round((100 * (checks.length - left.length)) / checks.length)
    : 0;
  const stamps = new Set(db.food_logs.filter((r) => r.done).map((r) => r.food));
  const needed = db.bookings.filter(
    (r) => r.status === "예약 필요" || r.status === "진행 중",
  );
  const settings = db.trip_settings[0],
    expenses = [...db.expenses].sort((a, b) =>
      String(b.time).localeCompare(a.time),
    ),
    summary = totals(expenses);
  const balance = settings.budget - summary.total;
  const totalFoods = db.foods.length;
  const plans = sorted(db.itinerary_items.filter((a) => a.day === day));
  const visited = (r: Row) => find("itinerary_visits", r.id);
  const next = plans.find((a) => !visited(a));
  const until = Math.round(
    (Date.parse(dates[0]) - Date.parse(date)) / 86400000,
  );
  const dDay =
    until > 0
      ? "D-" + until
      : until === 0
        ? "D-Day"
        : until >= -3
          ? "DAY " + (1 - until)
          : "D+" + -until;
  const dress = find("daily_dress_codes", String(day))!;
  const outfit = (id: string) =>
    find("daily_outfits", id + "_" + day) || look(day, id, Number(id === "b"));
  const matches =
    people.length === 2
      ? Array.from(
          new Set<string>(
            outfit("a")
              .items.filter(
                (a: any, i: number) => a.type || [0, 1, 3].includes(i),
              )
              .map((a: any) => a.color)
              .filter((c: string) =>
                outfit("b").items.some(
                  (a: any, i: number) =>
                    (a.type || [0, 1, 3].includes(i)) && a.color === c,
                ),
              ),
          ),
        )
      : [];
  const pairDone =
    people.length === 2 && people.every((p) => outfit(p.id).done);
  const addExpense = (row: Partial<Row> = {}) =>
    edit("expenses", {
      id: uid(),
      time:
        today() +
        "T" +
        new Date()
          .toLocaleTimeString("sv-SE", { timeZone: "Asia/Taipei" })
          .slice(0, 5),
      payer: me,
      mode: "%",
      share: 50,
      category: "식비",
      currency: "TWD",
      rate: settings.rate,
      ...row,
    });
  const addTask = (name = "", category = "기타") =>
    edit("checklist_items", {
      id: uid(),
      name,
      qty: 1,
      category,
      order: Math.max(0, ...checks.map((r) => r.order)) + 1,
    });
  const toggleTask = (r: Row) =>
    save("checklist_items", { ...r, done: !r.done, by: r.done ? "" : me });
  const toggleVisit = (r: Row) =>
    save("itinerary_visits", { id: r.id, item: r.id, by: me }, !!visited(r));
  function reorder(list: Row[], kind: string, id: string, idx: number) {
    const a = list.findIndex((r) => r.id === id);
    if (a < 0 || idx < 0 || idx >= list.length || a === idx) return;
    if (kind === "checklist_items" && list[a].owner && list[a].owner !== me)
      return tell("개인 준비물은 본인이 정렬할 수 있어요.");
    if (kind === "checklist_items") {
      const others = list.filter((r) => r.id !== id);
      const after = others[idx]?.order ?? (others.at(-1)?.order ?? -1) + 2;
      const before = others[idx - 1]?.order ?? after - 2;
      return save(kind, { ...list[a], order: (before + after) / 2 });
    }
    const rows = [...list];
    rows.splice(idx, 0, ...rows.splice(a, 1));
    t.save(
      rows
        .map((r, order) => ({ kind, row: { ...r, order } }))
        .filter(
          (op) => list.find((r) => r.id === op.row.id)?.order !== op.row.order,
        ),
    );
  }
  function sortProps(kind: string, list: Row[], id: string, i: number) {
    return {
      draggable: true,
      onDragStart: () => (drag.current = id),
      onDragOver: (e: any) => e.preventDefault(),
      onDrop: () => reorder(list, kind, drag.current, i),
    };
  }
  function arrows(kind: string, list: Row[], id: string, i: number) {
    return (
      <div className="sort">
        <button
          disabled={!i}
          aria-label="위로"
          onClick={() => reorder(list, kind, id, i - 1)}
        >
          <ArrowUp />
        </button>
        <button
          disabled={i === list.length - 1}
          aria-label="아래로"
          onClick={() => reorder(list, kind, id, i + 1)}
        >
          <ArrowDown />
        </button>
      </div>
    );
  }
  const tabs = (
    <div className="daytabs">
      {days.map((s, i) => (
        <button
          key={s}
          className={day === i ? "active" : ""}
          onClick={() => {
            setDay(i);
            select(0);
          }}
        >
          <b>DAY {i + 1}</b>
          {s}
        </button>
      ))}
    </div>
  );
  function quickLook() {
    return (
      <button className="mini line" onClick={() => go(6)}>
        <Shirt />
        <b>{dress.name}</b>
        <span>{dress.code}</span>
        <div className="ml-auto flex">
          {people.map((p) => (
            <Animal type={p.animal} key={p.id} outfit={outfit(p.id)} />
          ))}
        </div>
        <ChevronRight />
      </button>
    );
  }
  function looks() {
    return (
      <div className={"looks " + (pairDone ? "dance" : "")}>
        {people.map((p) => (
          <div key={p.id}>
            <Animal
              type={p.animal}
              outfit={
                modal === "daily_outfits" && p.id === me ? x : outfit(p.id)
              }
            />
            <b>
              {p.name}
              {outfit(p.id).done && <Check size={15} />}
            </b>
          </div>
        ))}
        {people.length === 1 && (
          <button className="empty" onClick={() => edit("settings")}>
            <Plus />
            메이트 초대
          </button>
        )}
        <Heart fill="currentColor" strokeWidth={0} />
      </div>
    );
  }
  function timeline(home = false) {
    return (
      <div className={home ? "timeline compact" : "timeline"}>
        {(home ? plans.filter((r) => !visited(r)).slice(0, 3) : plans).map(
          (r, i) => (
            <article
              key={r.id}
              {...(home ? {} : sortProps("itinerary_items", plans, r.id, i))}
            >
              <div className="clock">
                {r.time}
                <small>
                  {r.img === "flight" || r.id === "i0_1" || r.id === "i3_9"
                    ? "현지"
                    : "제안"}
                </small>
              </div>
              <div className="track">
                <Tick
                  done={!!visited(r)}
                  label={r.name + " 방문 완료"}
                  action={() => toggleVisit(r)}
                />
              </div>
              <button
                className="stop"
                onClick={() => edit("itinerary_items", r)}
              >
                <img
                  loading="lazy"
                  decoding="async"
                  src={photo(r)}
                  alt={r.name}
                />
                <div>
                  <strong className={visited(r) ? "strike" : ""}>
                    {r.name}
                  </strong>
                  <small>
                    {home
                      ? r.desc
                      : r.move +
                        " · " +
                        r.duration +
                        "분" +
                        (r.reserved ? " · 예약" : "")}
                  </small>
                  {!home && <p>{r.desc}</p>}
                </div>
                {home && <ChevronRight />}
              </button>
              {!home && (
                <>
                  <div className="detail">
                    <MapLinks place={r.place || r.name} />
                    {r.cost > 0 && <small>NT$ {r.cost}</small>}
                    {r.food && <span>{r.food}</span>}
                    {r.note && <p>{r.note}</p>}
                    {visited(r) && (
                      <Faces
                        people={people.filter((p) => p.id === visited(r)?.by)}
                      />
                    )}
                  </div>
                  {arrows("itinerary_items", plans, r.id, i)}
                </>
              )}
            </article>
          ),
        )}
        {!plans.length ? (
          <p>새 일정을 추가해 보세요.</p>
        ) : (
          home && !next && <p>오늘 일정 완료!</p>
        )}
      </div>
    );
  }
  const pop = t.message && (
    <button role="status" className="toast" onClick={() => tell("")}>
      {t.message}
    </button>
  );
  if (t.stage !== "ready")
    return (
      <>
        <Login trip={t} />
        {pop}
      </>
    );
  const navButtons = nav.slice(0, 5).map((name, i) => {
    const Icon = icons[i];
    return (
      <button
        key={name}
        className={tab === i ? "active" : ""}
        onClick={() => go(i)}
      >
        <Icon size={20} />
        {name}
      </button>
    );
  });
  const newItem = () =>
    edit("itinerary_items", {
      id: uid(),
      day,
      order: Math.max(-1, ...plans.map((r) => r.order)) + 1,
      img: "hero",
      time: "12:00",
      duration: 60,
      move: "도보",
    });
  const rate = (stamps.size / totalFoods) * 100;
  const taskList = checks.filter(
    (r) =>
      (filter === "전체" ||
        (filter === "미완료" && !r.done) ||
        filter === r.category ||
        (filter === "내 준비물" && r.owner === me)) &&
      r.name.includes(search),
  );
  const foodList = db.foods.filter(
    (f) =>
      (filter === "전체" ||
        f.category === filter ||
        (filter === "필수 추천" && f.must) ||
        (filter === "미완료" && !stamps.has(f.id)) ||
        (filter === "즐겨찾기" && find("favorites", me + "_" + f.id))) &&
      (!area || f.stores.some(([a]: string[]) => a === area)) &&
      JSON.stringify(f).toLowerCase().includes(search.toLowerCase()),
  );
  const field = (
    k: string,
    label: string,
    type = "text",
    options?: (string | string[])[],
    required = false,
    min?: number,
    max?: number,
  ) => <Field {...{ label, k, x, set, type, options, required, min, max }} />;
  const flag = (k: string, label: string) => <Flag {...{ label, k, x, set }} />;
  const expense = find("expenses", x.id);
  const codeRow = outfit(me);
  const linked = find("bookings", x.id);
  const log = find("food_logs", me + "_" + x.id);
  const filePick = (
    <>
      <FileLink path={x.file} />
      <label>
        <span className="line">
          <ImagePlus />{" "}
          {modal === "bookings"
            ? "비공개 바우처 · PDF 또는 사진"
            : modal === "expenses"
              ? "영수증 사진"
              : "사진 첨부"}
        </span>
        <input
          type="file"
          accept={
            "image/png,image/jpeg,image/webp" +
            (modal === "bookings" ? ",application/pdf" : "")
          }
          onChange={(e) => attach(e.target.files?.[0])}
        />
      </label>
      {x.file && (
        <button
          type="button"
          className="more"
          onClick={() => set({ ...x, file: null })}
        >
          첨부 해제
        </button>
      )}
    </>
  );
  async function submit(del = false) {
    if (t.busy || uploading) return;
    if (t.rev !== rev)
      return tell("다른 변경이 있어요. 닫고 다시 확인해 주세요.");
    tell("");
    if (del && !window.confirm("이 항목을 삭제할까요?")) return;
    const row = { ...x };
    if (!del && typeof row.name === "string" && !row.name.trim())
      return tell("이름을 입력해 주세요.");
    const changes: Change[] = [{ kind: modal, row, del }];
    if (modal === "checklist_items") {
      if (row.owner && row.owner !== me)
        return tell("개인 준비물은 본인만 지정할 수 있어요.");
      if (!row.qty || !Number.isInteger(row.qty))
        return tell("수량은 정수로 입력해 주세요.");
    }
    if (modal === "expenses") {
      if (!del && row.mode === "원" && !Number.isInteger(row.share))
        return tell("원화 부담금은 정수로 입력해 주세요.");
      if (!del && row.payer && !member(row.payer))
        return tell("여행방에 참여한 결제자를 선택해 주세요.");
      if (row.currency === "KRW") row.rate = 1;
      if (!del && row.personal && !row.payer)
        return tell("개인 지출 결제자를 선택해 주세요.");
      if (
        !del &&
        (won(row) < 1 ||
          row.share < 0 ||
          row.share > (row.mode === "원" ? won(row) : 100) ||
          (row.personal && !row.payer))
      )
        return tell("결제자와 부담 금액을 확인해 주세요.");
      if (linked && del) return tell("예약의 금액을 0원으로 변경해 주세요.");
      for (const s of db.settlements)
        changes.push({ kind: "settlements", row: s, del: true });
    }
    if (modal === "bookings") {
      if (row.link && !valid(row.link))
        return tell("https:// 로 시작하는 링크를 입력해 주세요.");
      if (del && expense)
        return tell("먼저 예약의 금액을 0원으로 저장해 주세요.");
      if (!del && row.amount !== undefined) {
        const { amount } = row;
        delete row.amount;
        if (
          amount &&
          expense?.mode === "원" &&
          expense.share > won({ ...expense, amount })
        )
          return tell(
            "기존 부담금보다 금액이 작아요. 지출에서 부담금을 먼저 조정해 주세요.",
          );
        if (amount || expense) {
          if (amount)
            changes.push({
              kind: "expenses",
              row: expense
                ? { ...expense, amount, name: row.name }
                : {
                    id: row.id,
                    name: row.name,
                    amount,
                    category: "기타",
                    pre: true,
                    currency: "KRW",
                    rate: 1,
                    payer: "",
                    mode: "%",
                    share: 50,
                  },
            });
          else if (!["b0", "b1", "b2"].includes(row.id))
            changes.push({ kind: "expenses", row: expense!, del: true });
          else return tell("초기 예약 금액은 1원 이상이어야 해요.");
          for (const s of db.settlements)
            changes.push({ kind: "settlements", row: s, del: true });
        }
      }
    }
    if (modal === "daily_outfits" && row.pack) {
      row.items.forEach((v: any, i: number) => {
        if (v.type || [0, 1, 3].includes(i)) {
          const id = "wear_" + row.id + "_" + i;
          changes.push({
            kind: "checklist_items",
            row: {
              order: checks.length + i,
              qty: 1,
              category: "의류",
              owner: me,
              ...find("checklist_items", id),
              name: days[day] + " " + styles[i][v.type] + " " + v.color,
              id,
            },
          });
        }
      });
      delete row.pack;
    }
    if (modal === "itinerary_items" && del && visited(row))
      changes.unshift({
        kind: "itinerary_visits",
        row: visited(row)!,
        del: true,
      });
    spin(true);
    try {
      if (file && !del) {
        if (t.offline || !navigator.onLine)
          return tell("다시 연결한 후 저장해 주세요.");
        if (file.size > 8388608) throw Error("8MB 이하 파일을 선택해 주세요.");
        row.file = await t.upload(file);
      }
      if (await t.save(changes, rev)) {
        open("");
        set({ id: "" });
        attach(undefined);
        tell(del ? "삭제했어요" : "저장했어요");
      }
    } catch (e) {
      t.fail(e);
    } finally {
      spin(false);
    }
  }
  function chips(opts: string[]) {
    return (
      <div className="chips">
        {opts.map((o) => (
          <button
            key={o}
            className={filter === o ? "active" : ""}
            onClick={() => filterBy(o)}
          >
            {o}
          </button>
        ))}
      </div>
    );
  }
  const progress = (n: number) => (
    <div className="bar">
      <i style={{ width: n + "%" }} />
    </div>
  );
  const budgetCard = (
    <section className="card pad stack">
      <Head>
        총 지출
        <button
          type="button"
          className="icon ml-auto"
          onClick={() => edit("trip_settings", settings)}
        >
          <SlidersHorizontal />
        </button>
      </Head>
      <strong className="big">{money(summary.total)}</strong>
      {progress((summary.total / settings.budget || 0) * 100)}
      <div className="line between">
        <span>예산 {money(settings.budget)}</span>
        <b>
          {money(Math.abs(balance))} {balance < 0 ? "초과" : "남음"}
        </b>
      </div>
      <div className="line between">
        <small>항공 · 숙박 등 사전 결제</small>
        {money(summary.pre)}
      </div>
      <div className="line between">
        <small>현지 경비</small>
        {money(summary.total - summary.pre)}
      </div>
    </section>
  );
  const preview = (
    <section className="card pad stack lookCard">
      <Head go={() => go(6)} action="코디 보기">
        <Shirt />
        데일리 코디
      </Head>
      <div className="lookbg">
        <div className="text-center">
          <Label>DAY {day + 1}</Label>
          <h3>{dress.name}</h3>
          <small>{dress.code}</small>
        </div>
        {looks()}
      </div>
      <button className="soft" onClick={() => edit("daily_outfits", codeRow)}>
        <PenLine />내 코디 꾸미기
      </button>
    </section>
  );
  const homePlan = (
    <section className="card pad stack agenda">
      <Head go={() => go(1)}>
        <MapPinned />
        {until > 0
          ? "첫날 일정"
          : until < -3
            ? "마지막 날 일정"
            : "오늘의 일정"}
        <small>{days[day]}</small>
      </Head>
      {until <= 0 && until >= -3 && next && (
        <Label>다음 장소 · {next.name}</Label>
      )}
      {timeline(true)}
    </section>
  );
  const editBooking = (r: Row) =>
    edit("bookings", { ...r, amount: find("expenses", r.id)?.amount });
  const bookingsBlock = (
    <section className="card pad stack">
      <Head go={() => go(5)} action="예약 관리">
        <Ticket />
        항공권과 숙소
      </Head>
      <div className="trio">
        {["출국", "귀국", "숙소"].map((name, i) => {
          const b = find("bookings", "b" + i)!;
          return (
            <button key={name} className="tile" onClick={() => editBooking(b)}>
              {i === 0 ? (
                <PlaneTakeoff />
              ) : i === 1 ? (
                <PlaneLanding />
              ) : (
                <Hotel />
              )}
              <small>{b.status}</small>
              <h3>{i === 0 ? "CJJ → TPE" : i === 1 ? "TPE → CJJ" : b.name}</h3>
              <p>{b.time}</p>
              <small>
                {i === 2
                  ? "디럭스 트윈 · 조식 불포함"
                  : "에어로케이 · " + (b.flight || "편명 미확인")}
              </small>
            </button>
          );
        })}
      </div>
    </section>
  );
  const fast = (
    <section className="duo">
      {[needed, left].map((list, i) => (
        <div className="card pad stack" key={i}>
          <Head go={() => go(i ? 2 : 5)}>
            {i ? <Luggage /> : <BookMarked />}
            {i ? "남은 준비물" : "예약이 필요해요"}
            <Label>{list.length}</Label>
          </Head>
          {list.slice(0, 3).map((r) => (
            <div className="line" key={r.id}>
              {i ? (
                <Tick
                  done={r.done}
                  action={() => toggleTask(r)}
                  label={r.name}
                />
              ) : (
                <Ticket size={18} />
              )}
              <button
                className="line between grow"
                onClick={() =>
                  i ? edit("checklist_items", r) : editBooking(r)
                }
              >
                {r.name}
                <ChevronRight size={16} />
              </button>
            </div>
          ))}
          {!list.length && <p>모두 완료했어요!</p>}
        </div>
      ))}
    </section>
  );
  const hero = (
    <section className="hero">
      <div className="heroText">
        <div className="line">
          <b className="dday">{dDay}</b>
          <strong className="nights">3박 4일</strong>
        </div>
        <h1>
          우리 둘의 <br className="mobile" />
          타이베이 여행
        </h1>
        <div className="line date">
          <CalendarDays />
          2026.12.30 (수) <span>–</span> 2027.01.02 (토)
        </div>
        <button onClick={() => edit("settings")}>
          <Faces names people={people} />
          {people.length === 1 && (
            <span className="invite">
              <Plus size={17} />
              초대
            </span>
          )}
        </button>
      </div>
      <svg className="route" viewBox="0 0 220 90" fill="none" aria-hidden>
        <path
          d="M2 70Q44 26 88 59C143 99 148 24 117 38C89 51 140 105 190 22"
          stroke="white"
          strokeWidth="2.3"
          strokeDasharray="6 7"
          strokeLinecap="round"
        />
        <path
          fill="white"
          d="M185 12L193 12L204 0Q212 -2 208 7L199 19L205 37L200 42L190 26L180 34L179 42L175 44L169 33L160 28L164 24L172 25L182 18L165 10L170 6Z"
        />
      </svg>
      <div className="heroPair">
        <Pair />
        <i>✦</i>
        <i>✦</i>
        <i>✦</i>
      </div>
    </section>
  );
  const metrics = (
    <section className="metrics">
      <button className="card metric" onClick={() => go(2)}>
        <div className="line">
          <span className="miniIcon">
            <Luggage />
          </span>
          여행 준비
          <ChevronRight />
        </div>
        <div className="line between">
          <strong>
            {percent}
            <em>%</em>
          </strong>
          <small>
            {checks.length - left.length} / {checks.length}개 완료
          </small>
        </div>
        {progress(percent)}
      </button>
      <button className="card metric" onClick={() => go(3)}>
        <div className="line">
          <span className="miniIcon">
            <Utensils />
          </span>
          먹방 도장깨기
          <ChevronRight />
        </div>
        <div className="line between">
          <strong>
            {stamps.size}
            <em> / {totalFoods}</em>
          </strong>
          <div className="prints">
            {["bao", "noodle", "tea"].map((z) => (
              <img key={z} alt="" src={"/" + z + ".webp"} />
            ))}
          </div>
        </div>
        {progress(rate)}
      </button>
      <div className="card metric cash">
        <button className="line" onClick={() => go(4)}>
          <span className="miniIcon">
            <Wallet />
          </span>
          여행 경비
          <ChevronRight />
        </button>
        <div className="line between">
          <button onClick={() => go(4)}>
            <strong>
              {summary.total.toLocaleString("ko-KR")}
              <em>원</em>
            </strong>
          </button>
          <button
            className="quick"
            onClick={() => addExpense()}
            aria-label="지출 추가"
          >
            <Plus />
          </button>
        </div>
        <small>
          {balance < 0 ? "예산 초과" : "남은 예산"}{" "}
          <b>{money(Math.abs(balance))}</b>
        </small>
      </div>
    </section>
  );
  const tools = (
    <div className="line">
      <button className="icon" aria-label="알림" onClick={() => edit("alerts")}>
        <Bell />
        {needed.length > 0 && <i />}
      </button>
      <button
        aria-label="여행 설정"
        className="icon"
        onClick={() => edit("settings")}
      >
        <Settings />
      </button>
      <button
        className="user"
        aria-label="내 프로필"
        onClick={() => edit("settings")}
      >
        <Faces people={people.filter((p) => p.id === me)} />
      </button>
    </div>
  );
  return (
    <>
      <header>
        <div className="wrap">
          <button onClick={() => go(0)}>
            <Brand />
          </button>
          <nav>{navButtons}</nav>
          {tools}
        </div>
      </header>
      {(t.offline || t.busy) && (
        <div className="notice">
          {t.offline ? "오프라인 · 저장된 내용만 볼 수 있어요" : "저장 중…"}
        </div>
      )}
      <main className="wrap" key={tab}>
        {tab !== 0 && (
          <div className="line between title">
            <h1>{titles[tab]}</h1>
            {tab === 1 ? (
              <Add onClick={newItem}>일정 추가</Add>
            ) : tab === 2 ? (
              <Add onClick={() => addTask()}>준비물 추가</Add>
            ) : tab === 4 ? (
              <Add onClick={() => addExpense()}>지출 추가</Add>
            ) : tab === 5 ? (
              <Add
                onClick={() =>
                  edit("bookings", { id: uid(), status: "예약 필요" })
                }
              >
                예약 추가
              </Add>
            ) : tab === 6 ? (
              <button
                className="soft"
                onClick={() => edit("daily_dress_codes", dress)}
              >
                <PenLine />
                테마 수정
              </button>
            ) : (
              <Label>
                {stamps.size} / {totalFoods} 완료
              </Label>
            )}
          </div>
        )}
        {tab === 0 && (
          <>
            {hero}
            {metrics}
            <div className="dashboard">
              {homePlan}
              {preview}
            </div>
            {until > 0 ? bookingsBlock : fast}
            {until > 0 ? fast : bookingsBlock}
          </>
        )}
        {tab === 1 && (
          <>
            {tabs}
            {quickLook()}
            <section className="card pad stack">
              <Head>
                DAY {day + 1}{" "}
                <small>{days[day]}요일 · 항공편 외 시간은 제안</small>
              </Head>
              {next && (
                <Label>
                  다음 장소 · {next.time} {next.name}
                </Label>
              )}
              {timeline()}
              <Add onClick={newItem}>일정 추가</Add>
            </section>
          </>
        )}
        {tab === 2 && (
          <>
            <section className="card pad stack">
              <Head>
                준비 완료율 <b className="ml-auto pink">{percent}%</b>
              </Head>
              {progress(percent)}
              <small>
                {checks.length - left.length}개 완료 · {left.length}개 남음
              </small>
            </section>
            {chips([
              "전체",
              "미완료",
              "내 준비물",
              ...Array.from(new Set<string>(checks.map((r) => r.category))),
            ])}
            <input
              placeholder="준비물 찾기"
              value={search}
              onChange={(e) => query(e.target.value)}
            />
            <section className="card pad rows">
              {taskList.map((r, i) => {
                const lock = r.owner && me !== r.owner;
                return (
                  <div
                    key={r.id}
                    className="line"
                    {...sortProps(
                      "checklist_items",
                      checks,
                      r.id,
                      checks.indexOf(r),
                    )}
                  >
                    {lock ? (
                      <Faces people={people.filter((m) => m.id === r.owner)} />
                    ) : (
                      <Tick
                        label={r.name}
                        done={r.done}
                        action={() => toggleTask(r)}
                      />
                    )}
                    <button
                      className="grow text-left"
                      disabled={!!lock}
                      onClick={() => edit("checklist_items", r)}
                    >
                      <b className={r.done ? "strike" : ""}>
                        {r.name} × {r.qty}
                      </b>
                      <small>
                        {r.category} · {r.owner ? "개인" : "공동"} ·{" "}
                        {who(r.owner || r.assignee)} {r.note}
                      </small>
                    </button>
                    {r.done && r.by && (
                      <Faces people={people.filter((p) => p.id === r.by)} />
                    )}
                    {arrows("checklist_items", checks, r.id, checks.indexOf(r))}
                  </div>
                );
              })}
              {!taskList.length && <p>조건에 맞는 준비물이 없어요.</p>}
            </section>
          </>
        )}
        {tab === 3 && (
          <>
            <section className="card pad stack">
              <Head>
                함께 먹은 메뉴{" "}
                <span className="ml-auto pink">{Math.round(rate)}%</span>
              </Head>
              {progress(rate)}
              <div className="line">
                {people.map((p) => (
                  <span key={p.id} className="line">
                    <Faces people={[p]} />
                    {p.name}{" "}
                    {
                      db.food_logs.filter((r) => r.user === p.id && r.done)
                        .length
                    }
                    개
                  </span>
                ))}
              </div>
            </section>
            <div className="line">
              <input
                placeholder="메뉴 또는 식당 찾기"
                value={search}
                onChange={(e) => query(e.target.value)}
              />
              <select
                className="area"
                aria-label="지역"
                value={area}
                onChange={(e) => chooseArea(e.target.value)}
              >
                <option value="">모든 지역</option>
                {Array.from(
                  new Set<string>(db.restaurants.map((r) => r.area)),
                ).map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </div>
            {chips([
              "전체",
              "필수 추천",
              "미완료",
              "즐겨찾기",
              "식사",
              "간식",
              "디저트",
              "음료",
              "기념품",
            ])}
            <div className="foods">
              {foodList.map((f) => {
                const id = me + "_" + f.id,
                  star = find("favorites", id);
                return (
                  <article className="card" key={f.id}>
                    <button
                      className="foodBtn"
                      onClick={() => edit("foods", f)}
                    >
                      <img
                        loading="lazy"
                        src={photo(f)}
                        alt={f.name + " 관련 예시 사진"}
                      />
                      <div className="stack">
                        <div className="line between">
                          <h3>{f.name}</h3>
                          {stamps.has(f.id) && (
                            <CircleCheckBig className="pink" />
                          )}
                        </div>
                        <small>
                          {f.local} · NT$ {f.price}
                        </small>
                        <div className="line">
                          {f.must && <Label>필수 추천</Label>}
                          <small>{f.stores[0][0]}</small>
                          <Faces
                            people={people.filter(
                              (p) => find("food_logs", p.id + "_" + f.id)?.done,
                            )}
                          />
                        </div>
                      </div>
                    </button>
                    <button
                      className="icon fav"
                      aria-label="즐겨찾기"
                      aria-pressed={!!star}
                      onClick={() =>
                        save("favorites", { id, user: me, food: f.id }, !!star)
                      }
                    >
                      <Heart fill={star ? "#ff6ba8" : "none"} />
                    </button>
                  </article>
                );
              })}
            </div>
            {!foodList.length && <p>선택한 조건에 맞는 메뉴가 없어요.</p>}
            <small>
              가격은 TWD 기준 계획용 추정치예요. 매장별 연휴 영업과 재고는 방문
              전에 확인하세요. 음식 사진은 유사 메뉴 및 지역 예시를 포함해요.
            </small>
          </>
        )}
        {tab === 4 && (
          <>
            <div className="duo">
              {budgetCard}
              <section className="card pad stack">
                <Head>
                  정산 {find("settlements", "pair") && <Label>송금 완료</Label>}
                </Head>
                {summary.pending > 0 && (
                  <p>결제자 지정 대기 {money(summary.pending)}</p>
                )}
                <h3>
                  {summary.net
                    ? who(summary.net > 0 ? "b" : "a") +
                      " → " +
                      who(summary.net > 0 ? "a" : "b") +
                      " " +
                      money(Math.abs(summary.net))
                    : "서로 보낼 금액이 없어요"}
                </h3>
                {["a", "b"].map((id, i) => (
                  <div key={id} className="line between">
                    <Faces names people={people.filter((p) => p.id === id)} />
                    <div>
                      결제 {money(summary.paid[i])}
                      <small>최종 부담 {money(summary.burden[i])}</small>
                    </div>
                  </div>
                ))}
                <button
                  className="soft"
                  disabled={!!summary.pending || people.length < 2}
                  onClick={() =>
                    save(
                      "settlements",
                      { id: "pair", by: me, net: summary.net },
                      !!find("settlements", "pair"),
                    )
                  }
                >
                  {find("settlements", "pair") ? "정산 완료 취소" : "정산 완료"}
                </button>
                <small>공동경비만 정산 · 지출 변경 시 완료 표시 초기화</small>
              </section>
            </div>
            <div className="duo">
              {["카테고리별", "날짜별"].map((name, i) => {
                const group = (r: Row) =>
                  i ? r.time?.slice(0, 10) || "날짜 미입력" : r.category;
                return (
                  <section key={name} className="card pad stack">
                    <Head>{name} 지출</Head>
                    {Array.from(new Set<string>(expenses.map(group)))
                      .sort()
                      .map((k) => {
                        const sum = totals(
                          expenses.filter((r) => group(r) === k),
                        ).total;
                        return (
                          <div key={k}>
                            <div className="line between">
                              <b>{k}</b>
                              {money(sum)}
                            </div>
                            {progress((sum / summary.total) * 100)}
                          </div>
                        );
                      })}
                  </section>
                );
              })}
            </div>
            <section className="card pad stack">
              <Head>
                지출 내역 <small>{expenses.length}건</small>
              </Head>
              {chips(["전체", "공동", "개인", "결제자 미정", ...category])}
              <div className="rows">
                {expenses
                  .filter(
                    (r) =>
                      filter === "전체" ||
                      filter === r.category ||
                      (filter === "개인" && r.personal) ||
                      (filter === "공동" && !r.personal) ||
                      (filter === "결제자 미정" && !r.payer),
                  )
                  .map((r) => (
                    <button
                      key={r.id}
                      className="line"
                      onClick={() => edit("expenses", r)}
                    >
                      {r.payer ? (
                        <Faces
                          people={people.filter((m) => m.id === r.payer)}
                        />
                      ) : (
                        <span className="miniIcon">
                          <ReceiptText />
                        </span>
                      )}
                      <div className="grow text-left">
                        <b>{r.name}</b>
                        <small>
                          {r.time?.replace("T", " ") || "사전 예약"} ·{" "}
                          {r.personal ? "개인" : "공동"} · {who(r.payer)}
                        </small>
                      </div>
                      <div className="text-right">
                        <b>{money(won(r))}</b>
                        <small>
                          {r.currency === "TWD"
                            ? "NT$ " + r.amount + " × " + r.rate
                            : r.category}
                        </small>
                      </div>
                      <ChevronRight />
                    </button>
                  ))}
              </div>
              <div className="line">
                {["CSV", "JSON"].map((format, i) => (
                  <button
                    key={format}
                    className="soft grow"
                    onClick={() =>
                      download(
                        "Taiwan." + format.toLowerCase(),
                        exportData(expenses, !i),
                      )
                    }
                  >
                    <Download />
                    {format} 저장
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
        {tab === 5 && (
          <>
            <section className="card pad stack">
              <Head>
                예약 현황 <small>{needed.length}건 남음</small>
              </Head>
              {chips(["전체", "예약 필요", "확정"])}
              <div className="rows">
                {[...db.bookings]
                  .sort((a, b) =>
                    a.id.localeCompare(b.id, "en", { numeric: true }),
                  )
                  .filter(
                    (r) =>
                      filter === "전체" ||
                      (filter === "확정" ? confirmed(r) : !confirmed(r)),
                  )
                  .map((r) => (
                    <button
                      className="line"
                      key={r.id}
                      onClick={() => editBooking(r)}
                    >
                      <span className="miniIcon">
                        {r.id === "b2" ? (
                          <Hotel />
                        ) : r.id === "b1" || r.id === "b0" ? (
                          <Plane />
                        ) : (
                          <Ticket />
                        )}
                      </span>
                      <div className="grow text-left">
                        <b>{r.name}</b>
                        <small>
                          {r.time} {r.assignee && " · " + who(r.assignee)}{" "}
                          {find("expenses", r.id) &&
                            money(won(find("expenses", r.id)!))}
                        </small>
                      </div>
                      <Label>{r.status}</Label>
                      <ChevronRight />
                    </button>
                  ))}
              </div>
            </section>
            <section className="card pad stack">
              <Head>한국어 예스폭지 투어 비교</Head>
              <p>
                2027.01.01 잔여석과 요금 미확인 · 예스지와 예스진지는 폭포 포함
                여부를 확인하세요.
              </p>
              {tours.map(([name, s, href]) => (
                <Link key={name} href={href}>
                  <b>{name}</b>
                  {s}
                  <ArrowUpRight />
                </Link>
              ))}
              <Link href={sources[1][1]}>
                연말 교통 통제 및 행사 공지
                <ExternalLink />
              </Link>
            </section>
          </>
        )}
        {tab === 6 && (
          <>
            {tabs}
            <div className="duo">
              <section className="card pad stack">
                <Head>
                  {dress.name} <small>{dress.code}</small>
                </Head>
                <div className="lookbg">{looks()}</div>
                <div className="line">
                  <b>공통 컬러</b>
                  {matches.length ? (
                    <>
                      <Label>매칭 성공</Label>
                      {matches.map((c) => (
                        <i className="dot" key={c} style={{ background: c }} />
                      ))}
                    </>
                  ) : (
                    <small>자유롭게 골라보세요</small>
                  )}
                </div>
                <button
                  className="primary"
                  onClick={() => edit("daily_outfits", codeRow)}
                >
                  <Shirt />내 코디 꾸미기
                </button>
              </section>
              <section className="card pad stack">
                <Head>{pairDone ? "둘 다 코디 확정!" : "우리의 옷장"}</Head>
                {people.map((p) => (
                  <div className="stack" key={p.id}>
                    <div className="line between">
                      <Faces people={[p]} names />
                      <Label>{outfit(p.id).done ? "확정" : "계획 중"}</Label>
                    </div>
                    <div className="chips wrapChips">
                      {outfit(p.id).items.map((v: any, i: number) =>
                        !v.type && [2, 4, 5].includes(i) ? null : (
                          <span key={i} className="line">
                            <i
                              style={{ background: v.color }}
                              className="dot"
                            />
                            {styles[i][v.type]}
                          </span>
                        ),
                      )}
                    </div>
                    <p>{outfit(p.id).note}</p>
                    <FileLink path={outfit(p.id).file} />
                  </div>
                ))}
                <small>추천 조합 · {codes[day]}</small>
                <button className="soft" onClick={() => go(1)}>
                  DAY {day + 1} 일정 보기
                  <ArrowRight />
                </button>
              </section>
            </div>
          </>
        )}
        <footer>
          Taiwan Together <span>·</span>
          <button onClick={() => edit("credits")}>
            사진 및 여행 정보 출처
          </button>
          <span>·</span>
          <button onClick={() => edit("settings")}>
            {client ? "여행방 설정" : "체험 모드"}
          </button>
        </footer>
      </main>
      {modal && (
        <Dialog
          key={modal}
          title={
            (
              {
                settings: "우리 여행방",
                alerts: "여행 알림",
                itinerary_items: "일정 상세",
                checklist_items: "준비물 관리",
                expenses: "지출 기록",
                trip_settings: "예산과 환율",
                bookings: "비공개 예약 정보",
                foods: x.name,
                food_logs: x.name + " 기록",
                daily_dress_codes: "우리의 드레스코드",
                daily_outfits: "내 코디 꾸미기",
                credits: "사진 및 여행 정보",
              } as Record<string, string>
            )[modal]
          }
          close={() => open("")}
        >
          {modal === "settings" ? (
            <>
              <div className="line between">
                <Faces people={people} names />
                <Label>{people.length} / 2명</Label>
              </div>
              {!client ? (
                <>
                  <p>
                    체험 모드 · 이 브라우저에만 저장돼요. 예시 이름과 진행 상황,
                    예산 및 환율이 포함돼요.
                  </p>
                  <button
                    className="soft"
                    onClick={() => {
                      t.setMe(me === "a" ? "b" : "a");
                      open("");
                    }}
                  >
                    체험 사용자 전환 · {who(me === "a" ? "b" : "a")}
                  </button>
                </>
              ) : (
                people.length === 1 &&
                me === "a" && (
                  <>
                    <button
                      className="primary"
                      onClick={async () => {
                        const { data, error } = await client!.rpc(
                          "issue_invite",
                          { t: t.room },
                        );
                        if (!data || error)
                          return t.fail(
                            error || "초대 횟수 제한 또는 인원 마감",
                          );
                        invite(data);
                      }}
                    >
                      <Send />
                      {token ? "초대 코드 재발급" : "메이트 초대하기"}
                    </button>
                    {token && (
                      <>
                        <p>일회용 · 24시간 유효 · 재발급 시 이전 코드 만료</p>
                        <input
                          readOnly
                          value={token}
                          onFocus={(e) => e.target.select()}
                        />
                        <button
                          className="soft"
                          onClick={async () => {
                            const url = location.origin + "/#invite=" + token;
                            try {
                              if (navigator.share)
                                await navigator.share({
                                  title: "Taiwan Together",
                                  url,
                                });
                              else {
                                await navigator.clipboard.writeText(url);
                                tell("링크를 복사했어요");
                              }
                            } catch {
                              tell("공유를 취소했어요");
                            }
                          }}
                        >
                          <Copy />
                          초대 링크 공유
                        </button>
                      </>
                    )}
                  </>
                )
              )}
              <button
                className="tile"
                onClick={() => edit("trip_settings", settings)}
              >
                예산 · 환율 설정 <ChevronRight />
              </button>
              <button className="tile" onClick={() => go(5)}>
                예약 관리 <ChevronRight />
              </button>
              <button className="tile" onClick={() => go(6)}>
                데일리 코디 <ChevronRight />
              </button>
              <button
                className="soft"
                onClick={() => {
                  open("");
                  set({ id: "" });
                  attach(undefined);
                  invite("");
                  t.logout();
                }}
              >
                {client ? "로그아웃" : "시작 화면"}
              </button>
            </>
          ) : modal === "alerts" ? (
            <>
              <Head>예약 필요 · {needed.length}건</Head>
              {needed.map((r) => (
                <button
                  className="line between"
                  key={r.id}
                  onClick={() => editBooking(r)}
                >
                  {r.name}
                  <ChevronRight />
                </button>
              ))}
              <button className="soft" onClick={() => go(2)}>
                미완료 준비물 {left.length}개 확인
              </button>
            </>
          ) : modal === "credits" ? (
            <>
              <p>
                타이베이 실사와 유사 메뉴·지역 예시 사진을 사용했어요. Unsplash
                사진은 해당 사이트의 라이선스, Wikimedia Commons 사진은 작가별
                CC 라이선스를 따라요. 앱에 맞춰 크기와 형식을 바꿨어요. 캐릭터와
                의상은 직접 만든 SVG예요.
              </p>
              <Link href="/photos.html">사진별 작가와 원본</Link>
              <Link href="https://unsplash.com/license">
                Unsplash 이용 조건
              </Link>
              {sources.map(([title, href]) => (
                <Link key={title} href={href}>
                  {title}
                  <ExternalLink />
                </Link>
              ))}
            </>
          ) : modal === "foods" ? (
            <>
              <img
                className="cover"
                src={photo(x)}
                alt={x.name + " 관련 예시 사진"}
              />
              <div className="line between">
                <h3>{x.local}</h3>
                <Label>NT$ {x.price}</Label>
              </div>
              <p>{x.desc}</p>
              <small>
                가격은 TWD 기준 1회 예상 예산이에요. 방문일 특별영업과 실제
                판매가는 미확인이에요.
              </small>
              {[0, 1, 3, 4, 5, 9, 19, 20, 21, 24].includes(+x.id.slice(1)) && (
                <a
                  href={
                    sources[
                      (
                        {
                          0: 5,
                          1: 4,
                          3: 10,
                          4: 7,
                          5: 7,
                          9: 8,
                          19: 3,
                          20: 3,
                          21: 3,
                          24: 6,
                        } as Record<number, number>
                      )[+x.id.slice(1)]
                    ][1]
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  관광청 · 매장 자료 보기
                </a>
              )}
              {x.stores.map(([area, name]: string[]) => (
                <div key={name} className="stack">
                  <b>
                    {area} · {name}
                  </b>
                  <small>추천 메뉴 · {x.local} / 방문일 영업 미확인</small>
                  <MapLinks place={area + " " + name} />
                </div>
              ))}
              {people.map((m) => {
                const record = find("food_logs", m.id + "_" + x.id);
                return (
                  <div key={m.id}>
                    <div className="line between">
                      <Faces people={[m]} names />
                      {record?.done ? "먹었어요!" : "아직이에요"}{" "}
                      {record?.rating && "★ " + record.rating}
                    </div>
                    <p>{record?.note}</p>
                    <FileLink path={record?.file} />
                  </div>
                );
              })}
              <button
                className="primary"
                onClick={() =>
                  edit("food_logs", {
                    id: me + "_" + x.id,
                    food: x.id,
                    user: me,
                    name: x.name,
                    done: true,
                    ...log,
                  })
                }
              >
                내 먹방 기록하기
              </button>
              <button
                className="soft"
                onClick={() => addExpense({ name: x.name, related: x.id })}
              >
                <Plus />
                가계부에 추가
              </button>
            </>
          ) : (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              {rev !== t.rev && (
                <p role="alert">
                  다른 내용이 저장됐어요. 창을 닫고 최신 내용에서 다시 시작해
                  주세요.
                </p>
              )}
              {[
                "itinerary_items",
                "checklist_items",
                "expenses",
                "bookings",
                "daily_dress_codes",
              ].includes(modal) &&
                field(
                  "name",
                  modal === "daily_dress_codes" ? "코디 테마" : "이름",
                  "text",
                  undefined,
                  true,
                )}
              {modal === "itinerary_items" && (
                <>
                  <div className="duo fixedGrid">
                    {field("time", "시간", "time", undefined, true)}
                    {field(
                      "duration",
                      "체류 시간 (분)",
                      "number",
                      undefined,
                      true,
                      0,
                      1440,
                    )}
                  </div>
                  {field("place", "지도 검색어 · 주소")}
                  <MapLinks place={x.place || x.name || "Taipei"} />
                  {field("desc", "방문 내용", "textarea")}
                  {field("move", "이동 방법")}
                  {field("food", "추천 먹거리")}
                  {field(
                    "cost",
                    "예상 비용 (TWD)",
                    "number",
                    undefined,
                    false,
                    0,
                  )}
                  <img className="cover" alt="" src={photo(x)} />
                  {field("img", "대표 사진", "text", [
                    ["taoyuan", "타오위안 공항"],
                    ["hero", "타이베이"],
                    ["city", "101"],
                    ["square", "자유광장"],
                    ["street", "거리"],
                    ["flight", "비행기"],
                    ["airport", "공항"],
                    ["hotel", "호텔"],
                    ["market", "야시장"],
                    ["train", "MRT"],
                    ["bao", "샤오롱바오"],
                    ["noodle", "우육면"],
                    ["jiufen", "지우펀"],
                    ["night", "야경"],
                  ])}
                  {flag("reserved", "예약 완료")}
                  <button
                    type="button"
                    className="soft"
                    onClick={() =>
                      addExpense({
                        name: x.name,
                        related: x.id,
                        amount: x.cost || undefined,
                      })
                    }
                  >
                    관련 지출 추가
                  </button>
                </>
              )}
              {modal === "checklist_items" && (
                <>
                  <datalist id="cats">
                    {Array.from(
                      new Set<string>(checks.map((r) => r.category)),
                    ).map((a) => (
                      <option key={a}>{a}</option>
                    ))}
                  </datalist>
                  <label>
                    카테고리
                    <input
                      required
                      list="cats"
                      value={x.category}
                      onChange={(e) => set({ ...x, category: e.target.value })}
                    />
                  </label>
                  {field("qty", "수량", "number", undefined, true, 1, 9999)}
                  {field("owner", "공유 범위", "text", [
                    ["", "공동 준비물"],
                    [me, "나만 체크"],
                  ])}
                  {!x.owner && field("assignee", "담당자", "text", owners)}
                </>
              )}
              {modal === "trip_settings" && (
                <>
                  {field("budget", "총예산 (원)", "number", undefined, true, 0)}
                  {field(
                    "rate",
                    "1 TWD당 원화 · 수동 입력",
                    "number",
                    undefined,
                    true,
                    0.001,
                    10000,
                  )}
                  <small>
                    예산과 환율은 예시로 시작해요. 새 환율은 이후 입력하는
                    지출에 적용돼요.
                  </small>
                </>
              )}
              {modal === "expenses" && (
                <>
                  {field("time", "결제 일시 (대만 기준)", "datetime-local")}
                  <div className="duo fixedGrid">
                    {field("amount", "금액", "number", undefined, true, 0.01)}
                    {field("currency", "통화", "text", ["KRW", "TWD"])}
                  </div>
                  {x.currency === "TWD" &&
                    field(
                      "rate",
                      "1 TWD당 원화",
                      "number",
                      undefined,
                      true,
                      0.001,
                      10000,
                    )}
                  <div className="line between">
                    <Label>원화 환산</Label>
                    <h3>{money(won(x) || 0)}</h3>
                  </div>
                  {field("category", "카테고리", "text", category)}
                  {field("method", "결제 수단", "text", [
                    "",
                    "카드",
                    "현금",
                    "이지카드",
                    "계좌이체",
                    "기타",
                  ])}
                  {field("payer", "결제자", "text", owners)}
                  <Faces
                    people={people.filter((m) => m.id === x.payer)}
                    names
                  />
                  {flag("pre", "사전 지출")}
                  {flag("personal", "개인경비 · 정산 제외")}
                  {!x.personal && (
                    <>
                      <div className="duo fixedGrid">
                        {field("mode", "부담 기준", "text", ["%", "원"])}
                        {field(
                          "share",
                          who("a") + " 부담 (" + x.mode + ")",
                          "number",
                          undefined,
                          true,
                          0,
                          x.mode === "원" ? won(x) || 0 : 100,
                        )}
                      </div>
                      <small>
                        {who("a")} {money(shareA(x) || 0)} · {who("b")}{" "}
                        {money(won(x) - shareA(x) || 0)}
                      </small>
                    </>
                  )}
                  {field("related", "관련 일정 또는 맛집", "text", [
                    ["", "연결 안 함"],
                    ...[...db.itinerary_items, ...db.foods].map((r) => [
                      r.id,
                      r.name,
                    ]),
                  ])}
                  {filePick}
                </>
              )}
              {modal === "bookings" && (
                <>
                  {field("status", "예약 상태", "text", [
                    "예약 필요",
                    "진행 중",
                    "예약 완료",
                    "발권 완료",
                    "이용 완료",
                    "불필요",
                    "취소",
                  ])}
                  {field("booked", "예약일", "date")}
                  {field("time", "이용 시간")}
                  {field("assignee", "담당자", "text", owners)}
                  {!client && (
                    <small>
                      체험 모드에서는 예약번호와 항공편명을 새로고침 후 복원할
                      수 없어요.
                    </small>
                  )}
                  {field("number", "비공개 예약번호")}
                  {field("flight", "항공편명 · 미입력 시 미확인")}
                  {field("link", "예약 링크", "url")}
                  <Link href={x.link}>
                    예약 페이지 열기
                    <ExternalLink />
                  </Link>
                  {field(
                    "amount",
                    "가계부 연결 금액 (" + (expense?.currency || "KRW") + ")",
                    "number",
                    undefined,
                    false,
                    0,
                  )}
                  {expense && (
                    <button
                      type="button"
                      className="soft"
                      onClick={() => edit("expenses", expense)}
                    >
                      결제자 · 부담 비율 지정
                    </button>
                  )}
                  {filePick}
                </>
              )}
              {modal === "food_logs" && (
                <>
                  {flag("done", "먹었어요")}
                  {field("rating", "나의 평가", "text", [
                    ["", "평가 전"],
                    "5",
                    "4",
                    "3",
                    "2",
                    "1",
                  ])}
                  {filePick}
                </>
              )}
              {modal === "daily_dress_codes" &&
                field("code", "공통 드레스코드", "text", undefined, true)}
              {modal === "daily_outfits" && (
                <>
                  <div className="stickyLook">{looks()}</div>
                  <div className="chips wrapChips">
                    {parts.map((s, i) => (
                      <button
                        type="button"
                        className={part === i ? "active" : ""}
                        key={s}
                        onClick={() => select(i)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  <div className="chips wrapChips">
                    {styles[part].map((s, i) => (
                      <button
                        type="button"
                        key={s}
                        className={x.items[part].type === i ? "active" : ""}
                        onClick={() =>
                          set({
                            ...x,
                            items: x.items.map((v: any, j: number) =>
                              j === part ? { ...v, type: i } : v,
                            ),
                            done: false,
                          })
                        }
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  <div className="colors">
                    {palette.map((c) => (
                      <button
                        type="button"
                        key={c}
                        aria-label={c}
                        className={c === x.items[part].color ? "selected" : ""}
                        style={{ background: c }}
                        onClick={() =>
                          set({
                            ...x,
                            items: x.items.map((v: any, j: number) =>
                              j === part ? { ...v, color: c } : v,
                            ),
                            done: false,
                          })
                        }
                      />
                    ))}
                  </div>
                  <div className="line">
                    <input
                      type="color"
                      aria-label="직접 색상 선택"
                      value={x.items[part].color}
                      onChange={(e) =>
                        set({
                          ...x,
                          items: x.items.map((v: any, j: number) =>
                            j === part ? { ...v, color: e.target.value } : v,
                          ),
                          done: false,
                        })
                      }
                    />
                    <input
                      key={x.items[part].color + part}
                      aria-label="HEX"
                      required
                      pattern="#[0-9a-fA-F]{6}"
                      defaultValue={x.items[part].color}
                      onChange={(e) => {
                        if (e.target.validity.valid)
                          set({
                            ...x,
                            items: x.items.map((v: any, j: number) =>
                              j === part ? { ...v, color: e.target.value } : v,
                            ),
                            done: false,
                          });
                      }}
                    />
                  </div>
                  {flag("done", "내 코디 확정")}
                  {flag("pack", "이 코디를 내 준비물에 추가")}
                  {filePick}
                </>
              )}
              {!["trip_settings", "daily_dress_codes"].includes(modal) &&
                field("note", "메모", "textarea")}
              <div className="line stickySave">
                {find(modal, x.id) &&
                  !["trip_settings", "daily_dress_codes"].includes(modal) &&
                  !(
                    ["bookings", "expenses"].includes(modal) &&
                    ["b0", "b1", "b2"].includes(x.id)
                  ) && (
                    <button
                      aria-label="삭제"
                      type="button"
                      className="soft"
                      onClick={() => submit(true)}
                    >
                      <Trash2 />
                    </button>
                  )}
                <button
                  className="primary grow"
                  disabled={t.busy || t.offline || uploading || t.rev !== rev}
                >
                  {uploading ? "저장 중…" : "저장하기"}
                </button>
              </div>
            </form>
          )}
          {pop}
        </Dialog>
      )}
      {!modal && pop}
      <nav className="bottom">{navButtons}</nav>
    </>
  );
}
