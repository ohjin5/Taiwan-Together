import { useEffect, useState, useRef, ReactNode } from "react";
import {
  Plane,
  X,
  ChevronRight,
  MapPin,
  Navigation,
  Paperclip,
  ChevronDown,
  Trash2,
  Plus,
  Check,
} from "lucide-react";
import { client, Trip } from "../lib/useTrip";
import { Member, Row } from "../lib/model";
import { Animal, Pair, animals } from "./animals";

export function Brand() {
  return (
    <strong className="brand">
      <span>
        <Plane size={26} strokeWidth={2.6} fill="currentColor" />
      </span>
      Taiwan Together
    </strong>
  );
}
export function Faces({
  people,
  names = false,
}: {
  people: Member[];
  names?: boolean;
}) {
  return (
    <span className={"faces" + (names ? " names" : "")}>
      {people.map((m) => (
        <span key={m.id}>
          <i>
            <Animal face type={m.animal} />
          </i>
          {names && m.name}
        </span>
      ))}
    </span>
  );
}
export function Head({
  children,
  go,
  action = "전체 보기",
}: {
  children: ReactNode;
  go?: () => void;
  action?: string;
}) {
  return (
    <div className="line between">
      <h2>{children}</h2>
      {go && (
        <button className="more" onClick={go}>
          {action} <ChevronRight size={16} />
        </button>
      )}
    </div>
  );
}
export function Dialog({
  children,
  title,
  close,
}: {
  children: ReactNode;
  title: string;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section className="pad stack">
        <Head>
          {title}
          <button
            className="icon ml-auto"
            aria-label="닫기"
            onClick={close}
            type="button"
          >
            <X />
          </button>
        </Head>
        {children}
      </section>
    </dialog>
  );
}
export function Login({ trip: t }: { trip: Trip }) {
  const [email, setEmail] = useState(""),
    [code, setCode] = useState(""),
    [name, setName] = useState(""),
    [animal, setAnimal] = useState(0),
    [step, setStep] = useState(""),
    [sent, setSent] = useState(false),
    [wait, setWait] = useState(false);
  useEffect(() => {
    const token = new URLSearchParams(location.hash.slice(1)).get("invite");
    if (token) {
      sessionStorage.setItem("invite", token);
      history.replaceState(null, "", "/");
    }
    const saved = sessionStorage.getItem("invite");
    if (saved) {
      setStep("join");
      setCode(saved);
    }
  }, []);
  async function proceed() {
    if (!client || wait) return;
    setWait(true);
    try {
      if (t.stage === "login") {
        const { error } = await client.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: location.origin },
        });
        if (error) throw error;
        setSent(true);
      } else {
        const { data, error } = await client.rpc("enter_trip", {
          nickname: name.trim(),
          animal,
          invite: step === "join" ? code.trim() : null,
        });
        if (error) throw error;
        if (!data)
          throw Error(
            "코드가 만료됐거나 참여 제한에 도달했어요. 코드를 확인해 주세요.",
          );
        sessionStorage.removeItem("invite");
        t.setMe(step === "join" ? "b" : "a");
        t.setRoom(data);
      }
    } catch (e) {
      t.fail(e);
    } finally {
      setWait(false);
    }
  }
  return (
    <main className="login">
      <section className="card stack pad">
        <Brand />
        <Pair />
        <h1>우리 둘의 대만 여행</h1>
        {t.stage === "loading" ? (
          <p>여행방을 불러오고 있어요…</p>
        ) : t.stage === "error" ? (
          <>
            <button className="primary" onClick={() => location.reload()}>
              다시 연결
            </button>
            <button onClick={t.logout}>로그아웃</button>
          </>
        ) : !client ? (
          <>
            <p>
              현재 체험 모드예요. 이메일 로그인과 초대는 Supabase 연결 후 이용할
              수 있어요.
            </p>
            <button className="primary" onClick={() => t.setStage("ready")}>
              체험 여행방 열기
            </button>
          </>
        ) : (
          <>
            <div className="tabs">
              {["새 여행방 만들기", "초대받은 방 참여"].map((s, i) => (
                <button
                  key={s}
                  className={step === (i ? "join" : "new") ? "active" : ""}
                  onClick={() => setStep(i ? "join" : "new")}
                >
                  {s}
                </button>
              ))}
            </div>
            {step && (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  proceed();
                }}
              >
                {t.stage === "login" ? (
                  <>
                    <label>
                      이메일
                      <input
                        required
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </label>
                    {sent && (
                      <p>메일의 로그인 링크를 이 기기에서 열어주세요.</p>
                    )}
                  </>
                ) : (
                  <>
                    {step === "join" && (
                      <label>
                        초대 코드
                        <input
                          required
                          value={code}
                          onChange={(e) => setCode(e.target.value)}
                        />
                      </label>
                    )}
                    <label>
                      닉네임
                      <input
                        required
                        maxLength={16}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </label>
                    <div className="grid grid-cols-4 gap-2">
                      {animals.map((s, i) => (
                        <button
                          aria-label={s}
                          type="button"
                          className={animal === i ? "selected" : "soft"}
                          key={s}
                          onClick={() => setAnimal(i)}
                        >
                          <Animal face type={i} />
                        </button>
                      ))}
                    </div>
                  </>
                )}
                <button disabled={wait} className="primary">
                  {t.stage === "login" ? "로그인 링크 받기" : "함께 시작하기"}
                </button>
              </form>
            )}
          </>
        )}
      </section>
    </main>
  );
}
export function Link({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return href === "/photos.html" || /^https?:\/\//i.test(href) ? (
    <a target="_blank" rel="noopener noreferrer" href={href}>
      {children}
    </a>
  ) : null;
}
export function MapLinks({ place }: { place: string }) {
  const q = encodeURIComponent(place + " 台灣");
  return (
    <div className="line">
      <Link href={"https://www.google.com/maps/search/?api=1&query=" + q}>
        <MapPin />
        지도
      </Link>
      <Link href={"https://www.google.com/maps/dir/?api=1&destination=" + q}>
        <Navigation />
        길찾기
      </Link>
    </div>
  );
}
export function FileLink({ path }: { path: string }) {
  const [url, set] = useState("");
  useEffect(() => {
    if (client && path)
      client.storage
        .from("trip-private")
        .createSignedUrl(path, 300)
        .then(({ data }) => set(data?.signedUrl || ""));
  }, [path]);
  return url ? (
    <Link href={url}>
      <Paperclip />
      첨부 열기 (5분)
    </Link>
  ) : null;
}
export function Tick({
  done,
  action,
  label,
}: {
  done: boolean;
  action: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={!!done}
      onClick={action}
      className={"tick " + (done ? "checked" : "")}
    >
      {done && <Check size={16} strokeWidth={3} />}
    </button>
  );
}
export function Field({
  label,
  k,
  x,
  set,
  options,
  type = "text",
  required = false,
  min,
  max,
}: {
  label: string;
  k: string;
  x: Row;
  set: (v: Row) => void;
  options?: (string | string[])[];
  type?: string;
  required?: boolean;
  min?: number;
  max?: number;
}) {
  const props = {
    value: x[k] ?? "",
    required,
    onChange: (e: any) =>
      set({
        ...x,
        [k]: type === "number" ? Number(e.target.value) : e.target.value,
      }),
  };
  return (
    <label>
      {label}
      {options ? (
        <select {...props}>
          {options.map((o) => {
            const [v, s] = typeof o === "string" ? [o, o] : o;
            return (
              <option key={v} value={v}>
                {s}
              </option>
            );
          })}
        </select>
      ) : type === "textarea" ? (
        <textarea {...props} />
      ) : (
        <input
          {...props}
          type={type}
          step={type === "number" ? "any" : undefined}
          min={min}
          max={max}
          maxLength={type === "text" ? 150 : undefined}
        />
      )}
    </label>
  );
}
export function Flag({
  label,
  k,
  x,
  set,
}: {
  label: string;
  k: string;
  x: Row;
  set: (v: Row) => void;
}) {
  return (
    <label className="line">
      <input
        type="checkbox"
        checked={!!x[k]}
        onChange={(e) => set({ ...x, [k]: e.target.checked })}
      />
      {label}
    </label>
  );
}
export function Add({
  onClick,
  children,
}: {
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button className="primary" onClick={onClick}>
      <Plus size={18} />
      {children}
    </button>
  );
}
