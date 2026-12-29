import { TicketSave } from "./ticket";
import { useState, useEffect, useRef } from "react";
import { client } from "../lib/beta";
import { dateAt, type Trip } from "../lib/alpha";
import { FileText, LockKeyhole, Users, Paperclip } from "lucide-react";
type Doc = {
  title: string;
  category: string;
  rid: string;
  path: string;
  uploader: string;
  day_no: number | null;
  shared: boolean;
};
const categories = ["교통", "숙소", "입장권", "예약", "기타"];
const formats: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
export function Documents({ room, me }: { room?: Trip; me: string }) {
  const [list, L] = useState<Doc[]>([]),
    [edit, E] = useState<Doc | null>(),
    [busy, B] = useState(false),
    [msg, M] = useState(""),
    [filter, F] = useState(""),
    [query, Q] = useState(""),
    [view, V] = useState<{ url: string; doc: Doc }>();
  const token = useRef(0);
  const bucket = client!.storage.from("tt-documents");
  async function call(op: string, arg: object = {}) {
    const { data, error } = await client!.rpc("tt_documents", {
      op,
      arg: { room: room?.id, ...arg },
    });
    if (error) throw error;
    return data as Doc[];
  }
  async function run(task: () => Promise<Doc[]>) {
    const n = ++token.current;
    B(true);
    M("");
    try {
      const rows = await task();
      if (token.current === n) {
        L(rows);
        E(undefined);
      }
    } catch {
      if (token.current === n)
        M("처리하지 못했어요. 파일 형식, 연결과 접근 권한을 확인하세요.");
    } finally {
      if (token.current === n) B(false);
    }
  }
  useEffect(() => {
    void run(() => call("list"));
    return () => {
      token.current++;
    };
  }, [room?.id]);
  useEffect(
    () => () => {
      if (view) URL.revokeObjectURL(view.url);
    },
    [view],
  );
  async function upload(form: HTMLFormElement) {
    const fd = new FormData(form),
      title = String(fd.get("title")).trim(),
      day = fd.get("day"),
      file = fd.get("file") as File;
    const meta = {
      title,
      category: fd.get("category"),
      day: day === "" ? null : Number(day),
    };
    if (!title) return M("문서 이름을 입력하세요.");
    if (edit) {
      const shared = fd.has("shared");
      if (
        shared &&
        !edit.shared &&
        !confirm(
          "이 파일 전체를 현재와 이후 여행방 동행자가 열고 내려받을 수 있습니다. 공유할까요?",
        )
      )
        return;
      return run(() => call("edit", { ...meta, shared, path: edit.path }));
    }
    if (!file?.size || !formats[file.type] || file.size > 10485760)
      return M("10MB 이하의 JPG, PNG, WebP 또는 PDF를 선택하세요.");
    await run(async () => {
      const path =
        me +
        "/" +
        room!.id +
        "/" +
        crypto.randomUUID() +
        "." +
        formats[file.type];
      const { error } = await bucket.upload(path, file, {
        contentType: file.type,
        cacheControl: "0",
      });
      if (error) throw error;
      try {
        return await call("add", { ...meta, path });
      } catch (err) {
        const rows = await call("list").catch(() => null);
        if (rows?.some((x) => x.path === path)) return rows;
        if (rows) await bucket.remove([path]);
        throw err;
      }
    });
  }
  async function open(d: Doc) {
    B(true);
    M("");
    try {
      const { data, error } = await bucket.download(d.path);
      if (error || !data) throw error;
      const ext = d.path.split(".").pop();
      const type = Object.keys(formats).find((k) => formats[k] === ext);
      if (!type || !data.size) throw Error();
      const url = URL.createObjectURL(new Blob([data], { type }));
      V({ doc: d, url });
    } catch {
      M("파일을 열 수 없어요. 공유 상태를 새로고침하세요.");
    } finally {
      B(false);
    }
  }
  function remove(d: Doc) {
    if (!confirm(d.title + " 파일을 삭제할까요? 복구할 수 없습니다.")) return;
    void run(async () => {
      const { error } = await bucket.remove([d.path]);
      if (error) throw error;
      return call("remove", { path: d.path });
    });
  }
  const shown = list.filter(
    (x) =>
      (!filter || filter === x.category) &&
      x.title.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <section className="docs30 panel">
      <div className="line">
        <h2>
          <Paperclip size={18} /> {room ? "여행 문서함" : "내 문서"} ·{" "}
          {list.length}
        </h2>
        {room && (
          <button
            className="primary"
            disabled={busy}
            onClick={() => {
              M("");
              E(null);
            }}
          >
            파일 추가
          </button>
        )}
      </div>
      <p>
        {room
          ? "예약 캡처, 교통편, e-ticket을 모아두세요. 새 파일은 나만 볼 수 있어요."
          : "모든 여행에서 내가 올린 파일입니다. 여행방을 나간 뒤에도 여기서 삭제할 수 있어요."}
      </p>
      {list.length > 0 && (
        <>
          <input
            type="search"
            aria-label="문서 검색"
            placeholder="문서 이름 검색"
            value={query}
            onChange={(e) => Q(e.target.value)}
          />
          <div className="days">
            {["", ...categories].map((x) => (
              <button
                className={filter === x ? "on" : ""}
                key={x}
                onClick={() => F(x)}
              >
                {x || "전체"}
              </button>
            ))}
          </div>
        </>
      )}
      {shown.map((d) => (
        <article key={d.path}>
          <button className="open30" disabled={busy} onClick={() => open(d)}>
            <FileText size={22} />
            <span>
              {d.title}
              <small>
                {d.category} ·{" "}
                {d.day_no === null ? "여행 전체" : "Day " + (d.day_no + 1)} ·{" "}
                {d.path.split(".").pop()?.toUpperCase()}
              </small>
            </span>
          </button>
          <div className="tools">
            {d.shared ? (
              <>
                <Users size={14} />
                동행자 공유
              </>
            ) : (
              <>
                <LockKeyhole size={14} />
                나만 보기
              </>
            )}
            {d.uploader === me && (
              <>
                {room && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      M("");
                      E(d);
                    }}
                  >
                    수정·공유
                  </button>
                )}
                <button disabled={busy} onClick={() => remove(d)}>
                  삭제
                </button>
              </>
            )}
          </div>
        </article>
      ))}
      {!shown.length && list.length > 0 && <p>조건에 맞는 파일이 없습니다.</p>}
      <button disabled={busy} onClick={() => run(() => call("list"))}>
        {busy ? "처리 중…" : "문서 새로고침"}
      </button>
      {msg && edit === undefined && <p role="alert">{msg}</p>}
      {room && edit !== undefined && (
        <div className="shade modal30">
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              void upload(e.currentTarget);
            }}
          >
            <div className="line">
              <h2>{edit ? "문서 수정" : "파일 추가"}</h2>
              <button
                type="button"
                disabled={busy}
                onClick={() => E(undefined)}
              >
                닫기
              </button>
            </div>
            {!edit && (
              <label>
                캡처 · 사진 · PDF (최대 10MB)
                <input
                  name="file"
                  type="file"
                  required
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                />
              </label>
            )}
            <label>
              문서 이름
              <input
                name="title"
                required
                maxLength={100}
                defaultValue={edit?.title}
                placeholder="예) 공항철도 승차권"
              />
            </label>
            <label>
              분류
              <select name="category" defaultValue={edit?.category}>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              사용일
              <select name="day" defaultValue={edit?.day_no ?? ""}>
                <option value="">여행 전체</option>
                {Array.from({ length: room.days }, (_, i) => (
                  <option key={i} value={i}>
                    Day {i + 1} · {dateAt(room.start, i)}
                  </option>
                ))}
              </select>
            </label>
            {edit ? (
              <label className="review29">
                <input
                  name="shared"
                  type="checkbox"
                  defaultChecked={edit.shared}
                />
                여행방 동행자와 파일 공유
              </label>
            ) : (
              <p>
                비공개로 저장됩니다. 저장 후 수정·공유에서 공개 범위를
                변경하세요.
              </p>
            )}
            <p>
              신분증과 카드 정보는 가려주세요. 내려받은 사본은 공유를 해제해도
              회수할 수 없습니다.
            </p>
            {msg && <p role="alert">{msg}</p>}
            <button className="primary" disabled={busy}>
              {busy ? "저장 중…" : "문서 저장"}
            </button>
          </form>
        </div>
      )}
      {view && (
        <div className="shade modal30">
          <section className="panel preview30" role="dialog">
            <div className="line">
              <b>{view.doc.title}</b>
              <button onClick={() => V(undefined)}>닫기</button>
            </div>
            {view.doc.path.endsWith(".pdf") ? (
              <iframe title="PDF 미리보기" src={view.url} />
            ) : (
              <img alt={view.doc.title} src={view.url} />
            )}
            <TicketSave url={view.url} title={view.doc.title} />{" "}
            <a
              download={view.doc.title + "." + view.doc.path.split(".").pop()}
              href={view.url}
            >
              원본 내려받기
            </a>
          </section>
        </div>
      )}
    </section>
  );
}
