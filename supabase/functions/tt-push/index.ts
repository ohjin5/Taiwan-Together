import webpush from "npm:web-push@3.6.7";

// The body contains only a one-use ticket. No caller-selected destinations.
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  async function rpc(body: object, method = "tt_dispatch") {
    const r = await fetch(
      Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/" + method,
      {
        method: "POST",
        headers: {
          apikey: key,
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    if (!r.ok) {
      await r.body?.cancel();
      throw Error("ticket");
    }
    return r.json();
  }
  try {
    const { token, init } = await req.json();
    if (typeof token !== "string" || !/^[-a-f0-9]{36}$/.test(token))
      return new Response(null, { status: 403 });
    const { config, devices } = await rpc({
      token,
      seed: init === true ? webpush.generateVAPIDKeys() : null,
    });
    if (!devices) {
      // Offline readiness check, no request to a push provider.
      const recipient = webpush.generateVAPIDKeys();
      const sample = webpush.generateRequestDetails(
        {
          endpoint: "https://fcm.googleapis.com/fcm/send/test",
          keys: {
            p256dh: recipient.publicKey,
            auth: recipient.privateKey.slice(0, 22),
          },
        },
        "test",
        {
          vapidDetails: {
            subject: Deno.env.get("SUPABASE_URL")!,
            ...webpush.generateVAPIDKeys(),
          },
        },
      );
      return Response.json({
        ready: !!sample.body && !!sample.headers.Authorization,
      });
    }
    const results = await Promise.allSettled(
      devices.map(
        async (sub: {
          endpoint: string;
          keys: { auth: string; p256dh: string };
        }) => {
          const details = webpush.generateRequestDetails(
            sub,
            JSON.stringify({ type: "activity" }),
            {
              TTL: 1800,
              vapidDetails: {
                subject: Deno.env.get("SUPABASE_URL")!,
                ...config,
              },
            },
          );
          const headers = new Headers(details.headers);
          headers.delete("content-length");
          const r = await fetch(sub.endpoint, {
            method: "POST",
            headers,
            body: details.body,
            redirect: "error",
            signal: AbortSignal.timeout(8000),
          });
          await r.body?.cancel();
          if ([404, 410].includes(r.status)) {
            await rpc({ token, expired: sub.endpoint });
            return "expired";
          } else if (!r.ok) throw Error("delivery");
        },
      ),
    );
    const failed = results.filter((x) => x.status === "rejected").length;
    const gone = results.filter(
      (x) => x.status === "fulfilled" && x.value === "expired",
    ).length;
    await rpc(
      { ok: results.length - failed - gone, fail: failed, gone },
      "tt_delivery",
    ).catch(() => {});
    return Response.json({ failed }, { status: failed ? 502 : 200 });
  } catch {
    return new Response(null, { status: 403 });
  }
});
