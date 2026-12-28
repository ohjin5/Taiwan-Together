import { createClient } from "npm:@supabase/supabase-js@2.90.0";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number) =>
  Response.json({ ok: status === 200 }, { headers, status });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return reply(200);
  if (req.method !== "POST") return reply(405);
  try {
    const { user, password, name, animal } = await req.json();
    if (
      typeof user !== "string" ||
      !/^[a-z0-9_]{3,24}$/.test(user) ||
      typeof password !== "string" ||
      password.length < 8 ||
      new TextEncoder().encode(password).length > 72 ||
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 100 ||
      !Number.isInteger(animal) ||
      animal < 0 ||
      animal > 7
    )
      return reply(400);
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const ip =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
      "unknown";
    const bucket_id = Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(key + ip),
        ),
      ),
    ).join("-");
    const { data: allowed, error } = await admin.rpc("tt_signup_limit", {
      bucket_id,
    });
    if (error) return reply(503);
    if (!allowed) return reply(429);
    const { error: failed } = await admin.auth.admin.createUser({
      email: user + "@members.trip-together.invalid",
      password,
      email_confirm: true,
      user_metadata: { name, animal },
    });
    return reply(failed ? 409 : 200);
  } catch {
    return reply(400);
  }
});
