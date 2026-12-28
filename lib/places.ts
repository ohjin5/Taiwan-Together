export type Point = [number, number];
export function coords(value?: string): Point | undefined {
  const m = value?.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180)
    return [+m[1], +m[2]];
}
export function webURL(s: string) {
  try {
    const u = new URL(s.trim());
    if (u.protocol === "https:" && !u.username && !u.password && !u.port)
      return u;
  } catch {}
}
export function googleLink(s: string) {
  const u = webURL(s);
  if (!u) return;
  if (
    u.hostname === "maps.app.goo.gl" ||
    (u.hostname === "goo.gl" && u.pathname.startsWith("/maps/"))
  )
    return { short: true };
  if (
    !/^(?:(?:www|maps)\.)?google\.(?:com|co\.kr|com\.tw|co\.jp|com\.hk|com\.sg|co\.uk)$/.test(
      u.hostname,
    ) ||
    (!u.pathname.startsWith("/maps") && !u.hostname.startsWith("maps."))
  )
    return;
  let path = "";
  try {
    path = decodeURIComponent(u.pathname.replace(/\+/g, " "));
  } catch {
    return;
  }
  const q =
    u.searchParams.get("query") ||
    u.searchParams.get("q") ||
    u.searchParams.get("destination") ||
    "";
  const name = path.match(/\/maps\/(?:place|search)\/([^/]+)/)?.[1] || q;
  const pair = path.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/);
  const point =
    coords(q) ||
    coords(name) ||
    (pair ? coords(pair[1] + "," + pair[2]) : undefined);
  return { short: false, name: coords(name) ? "" : name.slice(0, 100), point };
}
