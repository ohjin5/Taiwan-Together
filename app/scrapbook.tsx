import { useEffect, useState, useRef, FormEvent } from "react";
import { Heart, MessageCircle, Plus, Link2 } from "lucide-react";
import { client } from "../lib/beta";
import { Trip, Entry, uid, dateAt } from "../lib/alpha";
import { categories } from "../lib/route";
import { webURL, googleLink } from "../lib/places";
import { Animal } from "./animals";
import { SearchPlace } from "./maps";
type Scrap = {
  id: string;
  title: string;
  kind: string;
  writer: string;
  name: string;
  animal: number;
  place: string;
  memo: string;
  links: string[];
  likes: number;
  liked: boolean;
  comments: { id: string; writer: string; name: string; body: string }[];
};
export function Scrapbook({
  room,
  user,
  add,
}: {
  room: Trip;
  user: string;
  add: (r: Entry) => Promise<boolean>;
}) {
  const [items, set] = useState<Scrap[]>(),
    [filter, F] = useState("전체"),
    [q, Q] = useState(""),
    [form, M] = useState(""),
    [current, C] = useState<Scrap>(),
    [error, E] = useState(""),
    [pending, P] = useState(false);
  const sequence = useRef(0);
  async function send(op: string, arg: object = {}) {
    const token = ++sequence.current;
    if (op !== "list") P(true);
    const { data, error } = await client!.rpc("tt_scrapbook", {
      rid: room.id,
      op,
      arg,
    });
    if (token !== sequence.current) return false;
    P(false);
    if (error) {
      E("처리하지 못했습니다. 여행방 참여 상태와 연결을 확인하세요.");
      return false;
    }
    set(data);
    E("");
    return true;
  }
  useEffect(() => {
    if (pending) return;
    void send("list");
    const timer = setInterval(() => {
      if (!document.hidden) void send("list");
    }, 10000);
    return () => clearInterval(timer);
  }, [room.id, pending]);
  function open(mode: string, s?: Scrap) {
    M(mode);
    C(s);
    E("");
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      read = (k: string) => String(f.get(k) || "").trim();
    if (form === "edit") {
      const links = read("links")
        .split(/\n/)
        .map((x) => x.trim())
        .filter(Boolean);
      if (links.length > 10 || links.some((l) => !webURL(l) || l.length > 3000))
        return E("https:// 링크를 한 줄에 하나씩 최대 10개 입력하세요.");
      if (!read("name")) return E("제목을 입력하세요.");
      if (
        await send(current ? "edit" : "add", {
          id: current?.id,
          title: read("name"),
          links,
          place: read("place"),
          memo: read("memo"),
          kind: read("kind"),
        })
      ) {
        open("");
        F("전체");
        Q("");
      }
    } else if (current) {
      const r: Entry = {
        sid: uid(),
        name: current.title,
        place: current.place,
        day: +read("day"),
        time: read("time"),
        kind: current.kind,
        original: current.links.find((l) => googleLink(l)),
        scope:
          form === "candidate" ? (read("scope") as Entry["scope"]) : undefined,
      };
      if (await add(r)) open("");
    }
  }
  const visible = (items || []).filter(
    (s) =>
      (filter === "전체" ||
        filter === s.kind ||
        (filter === "내 스크랩" && s.writer === user) ||
        (filter === "좋아요" && s.liked)) &&
      [s.title, s.place, s.memo, s.name, ...s.links]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <section className="scraps">
      <div className="line">
        <h2>우리의 스크랩북</h2>
        <button className="primary" onClick={() => open("edit")}>
          <Plus size={16} />
          스크랩 추가
        </button>
      </div>
      <small>
        동행자만 볼 수 있어요. 링크와 메모를 모아 함께 갈 곳을 골라보세요.
      </small>
      <input
        type="search"
        placeholder="장소, 작성자, 링크 검색"
        value={q}
        onChange={(e) => Q(e.target.value)}
      />
      <div className="days">
        {["전체", "내 스크랩", "좋아요", ...categories].map((x) => (
          <button
            key={x}
            className={filter === x ? "on" : ""}
            onClick={() => F(x)}
          >
            {x}
          </button>
        ))}
      </div>
      {!form && error && <p role="alert">{error}</p>}
      {!items && !error && <p>스크랩 불러오는 중…</p>}
      {items && !visible.length && (
        <div className="panel">
          {items.length
            ? "조건에 맞는 스크랩이 없어요."
            : "첫 스크랩을 남겨보세요. 지도, 블로그, 영상 링크를 한곳에 모을 수 있어요."}
        </div>
      )}
      {visible.map((s) => (
        <article key={s.id} className="panel">
          <div className="line">
            <div className="actions">
              <div className="avatar">
                <Animal type={s.animal} face />
              </div>
              <b>{s.name}</b>
              <em>{s.kind}</em>
            </div>
            <div className="tools">
              {user === s.writer && (
                <button onClick={() => open("edit", s)}>수정</button>
              )}
              {(user === s.writer || room.members[0] === user) && (
                <button
                  disabled={pending}
                  onClick={() =>
                    confirm(
                      "스크랩과 댓글을 삭제할까요? 이미 추가한 일정은 유지됩니다.",
                    ) && send("delete", { id: s.id })
                  }
                >
                  삭제
                </button>
              )}
            </div>
          </div>
          <h3>{s.title}</h3>
          <small>{s.place}</small>
          <p>{s.memo}</p>
          <div className="tools">
            {s.links.map((l, i) => {
              const u = webURL(l);
              return (
                u && (
                  <a
                    href={u.href}
                    key={i}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Link2 size={14} />
                    {googleLink(l) ? "Google 지도" : u.hostname} ↗
                  </a>
                )
              );
            })}
          </div>
          <div className="tools social">
            <button
              disabled={pending}
              className={s.liked ? "on" : ""}
              aria-pressed={s.liked}
              onClick={() => send(s.liked ? "unlike" : "like", { id: s.id })}
            >
              <Heart size={16} fill={s.liked ? "currentColor" : "none"} />
              좋아요 {s.likes}
            </button>
            <button onClick={() => open("candidate", s)}>후보 등록</button>
            <button onClick={() => open("schedule", s)}>일정 추가</button>
          </div>
          <details>
            <summary>
              <MessageCircle size={14} /> 댓글 {s.comments.length}
            </summary>
            {s.comments.map((r) => (
              <div key={r.id} className="line">
                <p>
                  <b>{r.name}</b>　{r.body}
                </p>
                {(user === r.writer || user === room.members[0]) && (
                  <button
                    disabled={pending}
                    onClick={() => send("erase", { id: s.id, reply: r.id })}
                  >
                    삭제
                  </button>
                )}
              </div>
            ))}
            <form
              className="reply"
              onSubmit={async (e) => {
                e.preventDefault();
                const el = e.currentTarget;
                const body = String(new FormData(el).get("body")).trim();
                if (body && (await send("reply", { id: s.id, body })))
                  el.reset();
              }}
            >
              <input
                required
                name="body"
                maxLength={500}
                placeholder="댓글 남기기"
              />
              <button disabled={pending}>등록</button>
            </form>
          </details>
        </article>
      ))}
      {form && (
        <div className="shade">
          <form role="dialog" onSubmit={save}>
            <div className="line">
              <h2>
                {form === "edit"
                  ? current
                    ? "스크랩 수정"
                    : "새 스크랩"
                  : form === "candidate"
                    ? "후보 등록"
                    : "일정 추가"}
              </h2>
              <button type="button" onClick={() => open("")}>
                닫기
              </button>
            </div>
            {form === "edit" ? (
              <>
                <label>
                  참고 링크 · 한 줄에 하나씩
                  <textarea
                    name="links"
                    placeholder="https://maps.app.goo.gl/…&#10;https://www.instagram.com/…"
                    defaultValue={current?.links.join("\n")}
                  />
                </label>
                <SearchPlace links />
                <label>
                  제목 · 장소 이름
                  <input
                    name="name"
                    maxLength={100}
                    required
                    defaultValue={current?.title}
                  />
                </label>
                <label>
                  주소 또는 좌표
                  <input
                    name="place"
                    maxLength={400}
                    defaultValue={current?.place}
                  />
                </label>
                <label>
                  분류
                  <select name="kind" defaultValue={current?.kind}>
                    {categories.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label>
                  메모
                  <textarea
                    name="memo"
                    maxLength={2000}
                    defaultValue={current?.memo}
                  />
                </label>
              </>
            ) : (
              <>
                <h3>{current?.title}</h3>
                <small>
                  장소와 지도 링크만 복사합니다. 스크랩은 그대로 남아요.
                </small>
                {form === "candidate" && (
                  <label>
                    범위
                    <select name="scope">
                      <option value="day">선택한 날짜</option>
                      <option value="trip">여행 전체</option>
                    </select>
                  </label>
                )}
                <label>
                  날짜
                  <select name="day">
                    {Array.from({ length: room.days }, (_, i) => (
                      <option key={i} value={i}>
                        Day {i + 1} · {dateAt(room.start, i)}
                      </option>
                    ))}
                  </select>
                </label>
                {form === "schedule" && (
                  <label>
                    시간
                    <input type="time" name="time" />
                  </label>
                )}
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={pending}>
              저장
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
