const version = "together-v2";
const shell = [
  "/",
  "/manifest.webmanifest",
  "/icon192.png",
  "/icon512.png",
  "/font.woff2",
  "/hero.webp",
  "/sky.webp",
];
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(version);
      const home = await fetch("/", { cache: "reload" });
      if (!home.ok || home.redirected) throw Error("shell unavailable");
      const html = await home.clone().text();
      if (
        html.includes("/_next/static/chunks/webpack.js") ||
        html.includes("react-refresh")
      )
        return;
      const paths = [
        ...new Set(
          Array.from(
            html.matchAll(
              /(?:src|href)="(\/_next\/static\/[^"]+\.(?:js|css)(?:\?[^"]*)?)"/g,
            ),
            (m) => m[1].replaceAll("&amp;", "&"),
          ),
        ),
      ];
      await cache.addAll([...shell.slice(1), ...paths]);
      await cache.put("/", home);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const id of await caches.keys())
        if (id.startsWith("together-") && id !== version)
          await caches.delete(id);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const req = e.request,
    u = new URL(req.url);
  if (
    req.method !== "GET" ||
    u.origin !== location.origin ||
    req.headers.has("authorization") ||
    req.headers.has("RSC")
  )
    return;
  if (req.mode === "navigate" && u.pathname === "/" && !u.search) {
    e.respondWith(
      (async () => {
        const cache = await caches.open(version);
        try {
          const res = await fetch(req);
          if (res.ok && !res.redirected && !res.headers.has("set-cookie")) {
            const copy = res.clone();
            const body = await copy.text();
            if (!body.includes("react-refresh")) {
              const paths = Array.from(
                body.matchAll(
                  /(?:src|href)="(\/_next\/static\/[^"]+\.(?:js|css)(?:\?[^"]*)?)"/g,
                ),
                (m) => m[1].replaceAll("&amp;", "&"),
              );
              for(const path of new Set(paths))if(!(await cache.match(path)))await cache.add(path);
              await cache.put("/", res.clone());
            }
          }
          return res;
        } catch {
          return (await cache.match("/")) || Response.error();
        }
      })(),
    );
  } else if (
    u.pathname.startsWith("/_next/static/") ||
    /^\/[a-z0-9]+\.(webp|woff2|png)$/.test(u.pathname) ||
    u.pathname === "/manifest.webmanifest"
  ) {
    e.respondWith(
      (async () => {
        const cache = await caches.open(version);
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok && !res.redirected) await cache.put(req, res.clone());
        return res;
      })(),
    );
  }
});
