const cacheName = "tt-static-3.1.1";
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const c = await caches.open(cacheName);
      await c.addAll([
        "/offline.html",
        "/tickets.html",
        "/tickets.js",
        "/icon192.png",
        "/icon512.png",
        "/font.woff2",
      ]);
      if (!self.registration.active) await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("message", (e) => {
  if (e.data === "update") e.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (
          (k.startsWith("tt-static-") || k === "together-v2") &&
          k !== cacheName
        )
          await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const r = e.request,
    u = new URL(r.url);
  if (
    r.method !== "GET" ||
    u.origin !== self.location.origin ||
    u.pathname.startsWith("/api/")
  )
    return;
  if (["/tickets.html", "/tickets.js"].includes(u.pathname)) {
    e.respondWith(
      caches
        .open(cacheName)
        .then(async (c) => (await c.match(u.pathname)) || fetch(r)),
    );
    return;
  }
  if (r.mode === "navigate") {
    e.respondWith(fetch(r).catch(() => caches.match("/offline.html")));
    return;
  }
  if (
    !u.pathname.startsWith("/_next/static/") &&
    !/^\/[a-z0-9]+\.(webp|woff2|png)$/.test(u.pathname)
  )
    return;
  e.respondWith(
    (async () => {
      const c = await caches.open(cacheName);
      const hit = await c.match(r);
      if (hit) return hit;
      const res = await fetch(r);
      if (res.ok && !res.redirected && res.status === 200)
        await c.put(r, res.clone()).catch(() => {});
      return res;
    })(),
  );
});
self.addEventListener("push", (e) =>
  e.waitUntil(
    self.registration.showNotification("Trip Together", {
      body: "여행방에 새 소식이 있어요. 알림함에서 확인하세요.",
      icon: "/icon192.png",
      tag: "tt-inbox",
    }),
  ),
);
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const w of windows)
        if (new URL(w.url).pathname === "/") {
          await w.focus();
          w.postMessage("inbox");
          return;
        }
      await self.clients.openWindow("/?open=inbox");
    })(),
  );
});
