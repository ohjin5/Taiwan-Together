import { useState, useEffect, useRef } from "react";
import {
  Shirt,
  Shuffle,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  RotateCcw,
} from "lucide-react";
import { Weather, Packing } from "./tripPrep";
import { Animal } from "./animals";
import { styles, palette } from "../lib/model";
import { dateAt, Profile, Trip } from "../lib/alpha";
import { client } from "../lib/beta";
type Piece = { type: number; color: string };
type Outfit = {
  wearer: string;
  day_no: number;
  items: Piece[];
  memo: string;
  confirmed: boolean;
  revision: string;
};
type Data = {
  outfits: Outfit[];
  closet: { id: string; label: string; items: Piece[] }[];
};
const parts = [
  "상의",
  "하의",
  "아우터",
  "신발",
  "가방",
  "모자",
  "안경",
  "표정",
];
const options = [
  [...styles[0], "스트라이프"],
  ...styles.slice(1),
  ["없음", "동그란 안경", "선글라스", "사각 안경"],
  ["기본", "눈웃음", "윙크", "하트 눈"],
];
const basics = () =>
  [5, 0, 0, 0, 1, 0, 0, 0].map((type, i) => ({
    type,
    color: palette[[0, 7, 4, 2, 5, 6, 1, 1][i]],
  }));
const describe = (items: Piece[]) =>
  items
    .map((p, i) => options[i][p.type])
    .filter((x, i) => x !== "없음" && i < 7)
    .join(" · ");
type Draft = {
  day: number;
  items: Piece[];
  confirmed: boolean;
  memo: string;
  revision?: string;
};
export function Wardrobe({
  room,
  me,
  users,
  day,
  choose,
  theme,
}: {
  room: Trip;
  me: Profile;
  users: Profile[];
  day: number;
  choose: (d: number) => void;
  theme: (d: number) => void;
}) {
  const [data, set] = useState<Data>(),
    [draft, edit] = useState<Draft>(),
    [piece, select] = useState(0),
    [busy, B] = useState(false),
    [msg, M] = useState(""),
    [closet, K] = useState(false),
    [label, N] = useState(""),
    [all, A] = useState(false),
    [limit, L] = useState(7),
    [details, view] = useState<Outfit>();
  const serial = useRef(0),
    writing = useRef(false);
  async function call(op = "list", arg: object = {}) {
    if (writing.current) return false;
    if (op !== "list") {
      writing.current = true;
      B(true);
      M("");
    }
    const ticket = ++serial.current;
    try {
      const { data: response, error } = await client!.rpc("tt_wardrobe", {
        rid: room.id,
        op,
        arg,
      });
      if (ticket !== serial.current) return false;
      if (error) {
        M(
          error.message === "conflict" || error.code === "23505"
            ? "다른 기기에서 변경됐어요. 닫은 뒤 다시 열어주세요."
            : error.message === "closet full"
              ? "코디함은 50개까지 보관할 수 있어요."
              : "코디를 불러오거나 저장하지 못했습니다. 연결 상태를 확인하세요.",
        );
        return false;
      }
      set(response);
      return true;
    } finally {
      if (op !== "list") {
        writing.current = false;
        B(false);
      }
    }
  }
  useEffect(() => {
    call();
    const sync = () => {
      if (!document.hidden) void call();
    };
    const t = setInterval(sync, 10000);
    window.addEventListener("focus", sync);
    return () => {
      serial.current++;
      clearInterval(t);
      window.removeEventListener("focus", sync);
    };
  }, [room.id]);
  const people = room.members
    .map((id) => users.find((x) => x.id === id)!)
    .filter(Boolean);
  const find = (d: number, id: string) =>
    data?.outfits.find((o) => o.wearer === id && o.day_no === d);
  const days = Array.from({ length: room.days }, (_, i) => i);
  const title = (d: number) =>
    "Day " + (d + 1) + " · " + dateAt(room.start, d).slice(5).replace("-", ".");
  function start(d: number, copy?: Piece[]) {
    const mine = find(d, me.id);
    edit({
      day: d,
      items: copy || mine?.items || basics(),
      confirmed: copy ? false : mine?.confirmed || false,
      memo: mine?.memo || "",
      revision: mine?.revision,
    });
    M("");
    select(0);
    K(false);
    N("");
    view(undefined);
  }
  function patch(items: Piece[]) {
    edit({ ...draft!, items, confirmed: false });
  }
  function change(value: Partial<Piece>) {
    patch(draft!.items.map((x, i) => (i === piece ? { ...x, ...value } : x)));
  }
  function close() {
    edit(undefined);
    M("");
    call();
  }
  const [packing, showPack] = useState(false);
  const part = draft?.items[piece];
  return (
    <section className="ward">
      <div className="line">
        <h2>우리의 코디</h2>
        <button className="primary" disabled={!data} onClick={() => start(day)}>
          <Shirt size={17} />내 드레스룸
        </button>
      </div>
      <div className="tools">
        <button
          className={!packing ? "on" : ""}
          onClick={() => showPack(false)}
        >
          날씨와 코디
        </button>
        <button className={packing ? "on" : ""} onClick={() => showPack(true)}>
          자동 짐싸기
        </button>
      </div>
      {packing && data && (
        <Packing
          room={room}
          looks={data.outfits.filter((o) => o.wearer === me.id)}
          options={options}
          parts={parts}
        />
      )}
      <div hidden={packing}>
        <div className="days">
          <button className={all ? "on" : ""} onClick={() => A(true)}>
            전체 코디
          </button>
          {days.map((d) => (
            <button
              key={d}
              className={!all && day === d ? "on" : ""}
              onClick={() => {
                choose(d);
                A(false);
              }}
            >
              {title(d)}
            </button>
          ))}
        </div>
        {!all && data && !packing && (
          <Weather
            room={room}
            day={day}
            options={options}
            animal={me.animal}
            base={find(day, me.id)?.items || basics()}
            apply={(items) => start(day, items)}
          />
        )}
      </div>
      {!draft && msg && (
        <p role="alert">
          {msg}{" "}
          <button
            onClick={() => {
              M("");
              call();
            }}
          >
            새로고침
          </button>
        </p>
      )}
      {!data && !msg && <p>동행자의 코디를 불러오는 중…</p>}
      {data &&
        !packing &&
        (all ? days.slice(0, limit) : [day]).map((d) => {
          const themes = room.lists[3].filter((r) => r.day === d);
          return (
            <section key={d} className="runway">
              <div className="line">
                <strong>{title(d)}</strong>
                <em>
                  {people.filter((u) => find(d, u.id)?.confirmed).length}/
                  {people.length} 확정
                </em>
              </div>
              <button className="theme" onClick={() => theme(d)}>
                {themes
                  .map((r) => [r.name, r.note].filter(Boolean).join(" · "))
                  .join(" / ") || "드레스코드 정하기"}{" "}
                <ChevronRight size={15} />
              </button>
              <div className="lineup">
                {people.map((u) => {
                  const o = find(d, u.id),
                    mine = u.id === me.id;
                  return (
                    <button
                      key={u.id}
                      className={"mannequin " + (!o ? "blank" : "")}
                      disabled={!mine && !o}
                      onClick={() => (o ? view(o) : start(d))}
                    >
                      <b>
                        {u.name}
                        {mine ? " · 나" : ""}
                      </b>
                      <Animal
                        type={u.animal}
                        outfit={o && { id: u.id, items: o.items }}
                      />
                      <span className={o?.confirmed ? "ready" : ""}>
                        {o
                          ? o.confirmed
                            ? "✓ 확정"
                            : "고민 중"
                          : mine
                            ? "+ 옷 입히기"
                            : "미등록"}
                      </span>
                      {o && <small>{o.memo || describe(o.items)}</small>}
                    </button>
                  );
                })}
              </div>
              {find(d, me.id) && (
                <button onClick={() => start(d)}>내 코디 수정</button>
              )}
            </section>
          );
        })}
      {!packing && all && room.days > limit && (
        <button onClick={() => L(limit + 7)}>다음 날짜 보기</button>
      )}
      {details && (
        <div className="shade">
          <div role="dialog" className="panel lookDetail">
            <div className="line">
              <b>
                {title(details.day_no)} ·{" "}
                {people.find((u) => u.id === details.wearer)?.name}
              </b>
              <button onClick={() => view(undefined)}>닫기</button>
            </div>
            <Animal
              type={people.find((u) => u.id === details.wearer)?.animal}
              outfit={{ id: "view", items: details.items }}
            />
            <p>{details.memo}</p>
            <div className="chips">
              {details.items.map(
                (x, i) =>
                  options[i][x.type] !== "없음" && (
                    <span key={i}>
                      {i !== 7 && <i style={{ background: x.color }} />}
                      {options[i][x.type]}
                    </span>
                  ),
              )}
            </div>
            <button
              className="primary"
              onClick={() => start(details.day_no, details.items)}
            >
              <Copy size={15} />{" "}
              {details.wearer === me.id
                ? "내 코디 편집"
                : "내 아바타에 입혀보기"}
            </button>
          </div>
        </div>
      )}
      {draft && part && (
        <div className="shade">
          <div role="dialog" aria-label="내 드레스룸" className="studio">
            <div className="line">
              <button disabled={busy} onClick={close}>
                <ChevronLeft size={17} />
                닫기
              </button>
              <b>내 드레스룸</b>
              <button className={closet ? "on" : ""} onClick={() => K(!closet)}>
                <Bookmark size={16} />
                {closet ? "꾸미기" : "코디함"}
              </button>
            </div>
            <div className="fitting">
              <div className="stage">
                <Animal
                  type={me.animal}
                  outfit={{ id: me.id, items: draft.items }}
                />
                <div className="tools">
                  <button
                    onClick={() =>
                      patch(
                        options.map((a, i) => ({
                          type: Math.floor(Math.random() * a.length),
                          color:
                            palette[Math.floor(Math.random() * palette.length)],
                        })),
                      )
                    }
                  >
                    <Shuffle size={15} />
                    랜덤
                  </button>
                  <button onClick={() => patch(basics())}>
                    <RotateCcw size={15} />
                    기본
                  </button>
                </div>
              </div>
              <div className="drawers">
                {closet ? (
                  <>
                    <h3>나만의 코디함</h3>
                    <p>다른 여행에서도 꺼내 입을 수 있어요.</p>
                    <div className="line">
                      <input
                        value={label}
                        onChange={(e) => N(e.target.value)}
                        placeholder="코디 이름"
                        maxLength={32}
                      />
                      <button
                        disabled={!label.trim() || busy}
                        onClick={async () => {
                          if (
                            await call("keep", {
                              label: label.trim(),
                              items: draft.items,
                            })
                          ) {
                            N("");
                            M("코디함에 보관했어요.");
                          }
                        }}
                      >
                        보관
                      </button>
                    </div>
                    {data?.closet.map((x) => (
                      <div className="line stored" key={x.id}>
                        <button
                          onClick={() => {
                            patch(x.items);
                            K(false);
                            M("");
                          }}
                        >
                          <Animal
                            type={me.animal}
                            outfit={{ id: x.id, items: x.items }}
                          />
                          {x.label}
                        </button>
                        <button
                          disabled={busy}
                          onClick={() =>
                            confirm(
                              "코디함에서 삭제할까요? 날짜별 코디는 유지됩니다.",
                            ) && call("forget", { id: x.id })
                          }
                        >
                          삭제
                        </button>
                      </div>
                    ))}
                    <h3>다른 날의 코디</h3>
                    {data?.outfits
                      .filter(
                        (o) => o.wearer === me.id && o.day_no !== draft.day,
                      )
                      .map((o) => (
                        <button
                          className="stored"
                          key={o.day_no}
                          onClick={() => {
                            patch(o.items);
                            K(false);
                          }}
                        >
                          <Animal
                            type={me.animal}
                            outfit={{ id: "past", items: o.items }}
                          />
                          {title(o.day_no)} 불러오기
                        </button>
                      ))}
                  </>
                ) : (
                  <>
                    <div className="garments">
                      {parts.map((p, i) => (
                        <button
                          key={i}
                          className={piece === i ? "on" : ""}
                          onClick={() => select(i)}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                    <div className="choices">
                      {options[piece].map((x, i) => (
                        <button
                          key={x}
                          aria-pressed={part.type === i}
                          className={part.type === i ? "on" : ""}
                          onClick={() => change({ type: i })}
                        >
                          {part.type === i && <Check size={14} />} {x}
                        </button>
                      ))}
                    </div>
                    {piece !== 7 && options[piece][part.type] !== "없음" && (
                      <div className="dyes">
                        {palette.map((c) => (
                          <button
                            key={c}
                            aria-label={"색상 " + c}
                            className={part.color === c ? "chosen" : ""}
                            style={{ background: c }}
                            onClick={() => change({ color: c })}
                          />
                        ))}
                        <input
                          aria-label="직접 색상 선택"
                          type="color"
                          value={part.color}
                          onChange={(e) => change({ color: e.target.value })}
                        />
                      </div>
                    )}
                    <input
                      placeholder="동행자에게 보여줄 코디 메모"
                      value={draft.memo}
                      onChange={(e) => edit({ ...draft, memo: e.target.value })}
                      maxLength={160}
                    />
                    {draft.revision && (
                      <button
                        className="danger"
                        disabled={busy}
                        onClick={async () => {
                          if (
                            confirm("이 날짜의 내 코디를 삭제할까요?") &&
                            (await call("clear", {
                              day: draft.day,
                              revision: draft.revision,
                            }))
                          )
                            close();
                        }}
                      >
                        이날 코디 삭제
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
            <div className="studioFoot">
              {msg && <p role="status">{msg}</p>}
              <small>{title(draft.day)} · 저장하면 동행자에게 보여요.</small>
              <div className="actions">
                {[false, true].map((confirmed) => (
                  <button
                    key={String(confirmed)}
                    className={confirmed ? "primary" : ""}
                    disabled={busy}
                    onClick={async () => {
                      if (await call("save", { ...draft, confirmed })) {
                        choose(draft.day);
                        edit(undefined);
                        M("");
                      }
                    }}
                  >
                    {busy
                      ? "저장 중…"
                      : confirmed
                        ? "코디 확정"
                        : "고민 중으로 저장"}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
