import { useState } from "react";
async function saveTicket(blobUrl: string, title: string, password: string) {
  if (
    !navigator.serviceWorker?.controller ||
    !(await caches.match("/tickets.html")) ||
    !(await caches.match("/tickets.js"))
  )
    throw Error("worker");
  const file = await (await fetch(blobUrl)).blob();
  const clear = await new Blob([
    JSON.stringify({ title, type: file.type }) + "\n",
    file,
  ]).arrayBuffer();
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"],
  );
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, clear);
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open("tt-offline-1", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("tickets", { keyPath: "id" });
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction("tickets", "readwrite");
      tx.objectStore("tickets").add({
        id: crypto.randomUUID(),
        salt,
        iv,
        data,
      });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
export function TicketSave({ url, title }: { url: string; title: string }) {
  const [open, O] = useState(false),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  return (
    <section className="save31">
      {!open ? (
        <button onClick={() => O(true)}>오프라인 보관</button>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (f.get("pass") !== f.get("again"))
              return M("암호가 일치하지 않아요.");
            B(true);
            M("");
            try {
              await saveTicket(url, title, String(f.get("pass")));
              O(false);
              M(
                "이 기기에 암호화해 저장했어요. 출발 전 비행기 모드에서 확인하세요.",
              );
            } catch (e) {
              M(
                e instanceof Error && e.message === "worker"
                  ? "앱을 새로고침한 후 다시 저장하세요."
                  : "저장하지 못했어요. 기기 저장 공간과 HTTPS 연결을 확인하세요.",
              );
            } finally {
              B(false);
            }
          }}
        >
          <p>
            기기 전용 암호는 복구할 수 없습니다. 로그아웃과 원본 삭제 뒤에도
            사본이 남습니다. 공용 기기에는 저장하지 마세요.
          </p>
          <label>
            보관 암호 (12자 이상)
            <input
              name="pass"
              type="password"
              required
              minLength={12}
              autoComplete="new-password"
            />
          </label>
          <label>
            암호 확인
            <input
              type="password"
              required
              name="again"
              autoComplete="new-password"
            />
          </label>
          <button disabled={busy} className="primary">
            {busy ? "저장 중…" : "암호화 저장"}
          </button>
        </form>
      )}
      <p role="status">{msg}</p>
      <a href="/tickets.html">오프라인 보관함 열기 →</a>
    </section>
  );
}
