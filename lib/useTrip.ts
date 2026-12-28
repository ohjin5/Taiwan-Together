import { useState, useRef, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";
import { seed, DB, Change, Member, change } from "./model";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const client = url && key ? createClient(url, key) : null;
type Snapshot = { db: DB; rev: number; people: Member[] };
const sample: Snapshot = {
  db: seed(true),
  rev: 0,
  people: [
    { id: "a", name: "오진", animal: 0 },
    { id: "b", name: "유니", animal: 1 },
  ],
};
export function useTrip() {
  const [state, setState] = useState<Snapshot>(sample);
  const [stage, setStage] = useState(client ? "loading" : "ready");
  const [uid, setUid] = useState("");
  const [room, setRoom] = useState("");
  const [me, setMe] = useState("a");
  const [offline, setOffline] = useState(false);
  const [message, tell] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const latest = useRef(-1);
  const snapshotKey = "together:" + uid + ":" + room;
  const fail = (e: any) => {
    tell(e.message || String(e));
    return false;
  };
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (!client) {
      try {
        const cached = localStorage.getItem("sample1");
        if (cached) setState(JSON.parse(cached));
      } catch {}
      return () => {
        window.removeEventListener("online", sync);
        window.removeEventListener("offline", sync);
      };
    }
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      setUid(session?.user.id || "");
      if (!session) {
        setStage("login");
        setRoom("");
        latest.current = -1;
        setState(sample);
      }
    });
    return () => {
      data.subscription.unsubscribe();
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  useEffect(() => {
    if (!client || !uid) return;
    const api = client;
    let disposed = false;
    async function load() {
      try {
        let t = room;
        if (!navigator.onLine) throw Error("오프라인");
        if (!t) {
          const { data, error } = await api
            .from("trip_members")
            .select("trip_id,slot")
            .eq("user_id", uid)
            .maybeSingle();
          if (disposed) return;
          if (error) throw error;
          if (!data) {
            setStage("profile");
            return;
          }
          setMe(data.slot);
          setRoom(data.trip_id);
          return;
        }
        if (!navigator.onLine) throw Error("오프라인");
        const { data, error } = await api.rpc("read_trip", { t });
        if (disposed) return;
        if (error) throw error;
        if (data.rev > latest.current) {
          latest.current = data.rev;
          setState(data);
          setStage("ready");
          try {
            localStorage.setItem(snapshotKey, JSON.stringify(clean(data)));
            localStorage.setItem("last:" + uid, JSON.stringify([room, me]));
          } catch {}
        }
      } catch (e) {
        if (disposed) return;
        if (!navigator.onLine) {
          setOffline(true);
          const info = localStorage.getItem("last:" + uid);
          if (!room && info) {
            const [r, m] = JSON.parse(info);
            setRoom(r);
            setMe(m);
            return;
          }
          const copy = localStorage.getItem(snapshotKey);
          if (copy && latest.current < 0) {
            setState(JSON.parse(copy));
            setStage("ready");
            return;
          }
          if (latest.current >= 0) return;
        }
        fail(e);
        setStage((prev) => (prev === "ready" ? prev : "error"));
      }
    }
    load();
    const channel = room
      ? api
          .channel("trip-" + room)
          .on(
            "postgres_changes",
            {
              event: "UPDATE",
              schema: "public",
              table: "trips",
              filter: "id=eq." + room,
            },
            () => load(),
          )
          .subscribe((status) => {
            if (status === "SUBSCRIBED") load();
          })
      : null;
    const poll = setInterval(() => {
      if (!document.hidden && navigator.onLine) load();
    }, 30000);
    window.addEventListener("online", load);
    window.addEventListener("focus", load);
    return () => {
      disposed = true;
      clearInterval(poll);
      window.removeEventListener("online", load);
      window.removeEventListener("focus", load);
      if (channel) api.removeChannel(channel);
    };
  }, [uid, room, me]);
  async function save(changes: Change[], expected = state.rev) {
    if (offline || !navigator.onLine)
      return fail("오프라인에서는 읽기만 가능해요.");
    if (saving.current) return false;
    if (expected !== state.rev)
      return fail("내용이 변경됐어요. 창을 닫고 다시 확인해 주세요.");
    saving.current = true;
    setBusy(true);
    try {
      let next = { ...state, rev: expected + 1, db: change(state.db, changes) };
      if (client) {
        const { error } = await client.rpc("save_trip", {
          t: room,
          expected,
          changes,
        });
        if (error) {
          const fresh = await client.rpc("read_trip", { t: room });
          if (fresh.data && fresh.data.rev >= latest.current) {
            latest.current = fresh.data.rev;
            setState(fresh.data);
          }
          throw error;
        }
      } else localStorage.setItem("sample1", JSON.stringify(clean(next)));
      if (next.rev >= latest.current) {
        latest.current = next.rev;
        setState(next);
        if (client)
          try {
            localStorage.setItem(snapshotKey, JSON.stringify(clean(next)));
          } catch {}
      }
      return true;
    } catch (e) {
      return fail(e);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  async function logout() {
    if (!client) {
      setStage("login");
      return;
    }
    localStorage.removeItem(snapshotKey);
    localStorage.removeItem("last:" + uid);
    await client.auth.signOut({ scope: "local" });
  }
  async function upload(file: File) {
    if (!client)
      throw Error("사진과 바우처는 Supabase 연결 후 저장할 수 있어요.");
    const path = room + "/" + uid + "/" + crypto.randomUUID();
    let blob: Blob = file;
    if (file.type.startsWith("image/")) {
      const bitmap = await createImageBitmap(file);
      const ratio = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * ratio);
      canvas.height = Math.round(bitmap.height * ratio);
      canvas
        .getContext("2d")!
        .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(Error("사진 처리 실패"))),
          "image/jpeg",
          0.87,
        ),
      );
    }
    const { error } = await client.storage
      .from("trip-private")
      .upload(path, blob, { contentType: blob.type, upsert: false });
    if (error) throw error;
    return path;
  }
  return {
    ...state,
    me,
    room,
    stage,
    setStage,
    setRoom,
    setMe,
    offline,
    message,
    tell,
    busy,
    save,
    logout,
    upload,
    fail,
  };
}
export type Trip = ReturnType<typeof useTrip>;
function clean(state: Snapshot) {
  const copy = structuredClone(state);
  for (const rows of Object.values(copy.db))
    for (const row of rows) {
      for (const prop of ["file", "number", "flight", "note", "link"])
        delete row[prop];
    }
  return copy;
}
