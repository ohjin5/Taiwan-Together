export async function POST(req: Request) {
  const auth = req.headers.get("authorization");
  if (
    process.env.NEXT_PUBLIC_KAKAO_CALENDAR !== "true" ||
    !auth?.startsWith("Bearer ") ||
    req.headers.get("content-type") !== "application/json"
  )
    return new Response(null, { status: 403 });
  try {
    const { title, time } = await req.json();
    if (
      typeof title !== "string" ||
      title.length > 255 ||
      !time?.start_at ||
      !time.end_at ||
      !time.time_zone
    )
      throw Error();
    const res = await fetch(
      "https://kapi.kakao.com/v2/api/calendar/create/event",
      {
        method: "POST",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
        headers: { Authorization: auth },
        body: new URLSearchParams({
          calendar_id: "primary",
          event: JSON.stringify({
            title,
            time: {
              start_at: time.start_at,
              end_at: time.end_at,
              time_zone: time.time_zone,
              all_day: false,
            },
          }),
        }),
      },
    );
    return new Response(null, { status: res.ok ? 204 : 400 });
  } catch {
    return new Response(null, { status: 400 });
  }
}
