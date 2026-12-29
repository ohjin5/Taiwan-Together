"use strict";
const el = (id) => document.getElementById(id);
let urls = [],
  epoch = 0,
  timer;
function lock() {
  epoch++;
  clearTimeout(timer);
  el("pass").value = "";
  el("unlock").hidden = false;
  el("unlock").querySelector("button").disabled = false;
  el("list").replaceChildren();
  el("lock").hidden = true;
  el("status").textContent = "";
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = [];
}
el("lock").onclick = lock;
window.addEventListener("pagehide", lock);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) lock();
});
async function store(remove) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("tt-offline-1", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("tickets", { keyPath: "id" });
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction("tickets", remove ? "readwrite" : "readonly"),
        table = tx.objectStore("tickets");
      const action = remove ? table.delete(remove) : table.getAll();
      tx.oncomplete = () => {
        db.close();
        resolve(action.result);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
function display(row, clear) {
  const b = new Uint8Array(clear),
    i = b.indexOf(10);
  const { title, type } = JSON.parse(
    new TextDecoder().decode(b.subarray(0, i)),
  );
  const ext = {
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "image/png": "png",
    "application/pdf": "pdf",
  }[type];
  if (!ext) return;
  const box = document.createElement("article"),
    name = document.createElement("b"),
    preview = document.createElement(
      type === "application/pdf" ? "iframe" : "img",
    ),
    link = document.createElement("a"),
    del = document.createElement("button");
  const url = URL.createObjectURL(new Blob([b.subarray(i + 1)], { type }));
  urls.push(url);
  name.textContent = title;
  preview.src = url;
  preview.title = title;
  link.href = url;
  link.download = title + "." + ext;
  link.textContent = "사본 내려받기";
  del.textContent = "기기에서 삭제";
  del.onclick = async () => {
    if (confirm("기기에 저장된 이 사본을 삭제할까요?")) {
      try {
        await store(row.id);
        URL.revokeObjectURL(url);
        box.remove();
        if (!el("list").children.length) lock();
      } catch {
        el("status").textContent = "삭제하지 못했습니다.";
      }
    }
  };
  box.append(name, preview, link, del);
  el("list").append(box);
}
el("unlock").onsubmit = async (e) => {
  e.preventDefault();
  const n = ++epoch;
  const password = el("pass").value;
  el("pass").value = "";
  el("unlock").querySelector("button").disabled = true;
  el("status").textContent = "암호 확인 중…";
  try {
    const material = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveKey"],
    );
    const rows = await store();
    for (const row of rows) {
      if (n !== epoch) return;
      const key = await crypto.subtle.deriveKey(
        { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt: row.salt },
        material,
        { name: "AES-GCM", length: 256 },
        false,
        ["decrypt"],
      );
      try {
        const clear = await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: row.iv },
          key,
          row.data,
        );
        if (n !== epoch) return;
        display(row, clear);
      } catch {}
    }
    if (n !== epoch) return;
    if (el("list").children.length) {
      el("lock").hidden = false;
      el("unlock").hidden = true;
      el("status").textContent =
        "암호가 일치하는 문서만 열었습니다. 5분 뒤 또는 화면을 떠나면 잠겨요.";
      timer = setTimeout(lock, 300000);
    } else
      el("status").textContent = rows.length
        ? "일치하는 문서가 없습니다. 암호를 확인하세요."
        : "저장된 문서가 없습니다.";
  } catch {
    lock();
    el("status").textContent = "브라우저 저장소를 열 수 없습니다.";
  } finally {
    el("unlock").querySelector("button").disabled = false;
  }
};
