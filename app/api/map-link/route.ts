import { googleLink, webURL } from "../../../lib/places";
export async function POST(req: Request) {
  try {
    const input = webURL((await req.json()).url);
    if (
      !input ||
      !googleLink(input.href)?.short ||
      !/^\/(?:maps\/)?[a-zA-Z0-9_-]{3,100}\/?$/.test(input.pathname)
    )
      throw Error();
    // Only request the fixed Google shortener host. Never follow its redirect.
    const res = await fetch(input.origin + input.pathname, {
      redirect: "manual",
      signal: AbortSignal.timeout(4500),
      cache: "no-store",
    });
    const target = res.headers.get("location") || "";
    const info = googleLink(target);
    if (info && !info.short) return Response.json(info);
  } catch {}
  return Response.json({ error: "unresolved" }, { status: 422 });
}
