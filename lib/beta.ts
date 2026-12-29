import { createClient } from "@supabase/supabase-js";
import { initial, State } from "./alpha";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const client =
  url && key
    ? createClient(url, key, {
        auth: {
          storageKey: "tt-beta-session",
          flowType: "pkce",
          detectSessionInUrl: true,
        },
      })
    : null;
export const empty: State = { users: [], plans: [], trips: [], active: "" };
export async function rpc(op: string, arg: object = {}) {
  const { data, error } = await client!.rpc(
    op.startsWith("group:") ? "tt_group" : "tt_beta_api",
    { op: op.replace(/^group:/, ""), arg },
  );
  if (error) throw new Error(error.message);
  return data;
}
export async function load(): Promise<State> {
  const data = (await rpc("load")) as State;
  data.group = await rpc("group:list");
  data.plans.push(...initial("2027-05-01").plans);
  return data;
}
export async function login(
  user: string,
  password: string,
  profile?: { name: string; animal: number },
) {
  const email = user + "@members.trip-together.invalid";
  if (profile) {
    const res = await fetch(url + "/functions/v1/tt-register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: key!,
        Authorization: "Bearer " + process.env.NEXT_PUBLIC_REGISTER_ANON_KEY,
      },
      body: JSON.stringify({ user, password, ...profile }),
    });
    if (!res.ok)
      throw new Error(
        res.status === 429
          ? "가입 시도가 많습니다. 한 시간 후 다시 시도해주세요."
          : res.status === 409
            ? "이미 사용 중인 아이디이거나 비밀번호 조건에 맞지 않습니다."
            : "가입 실패 · 입력 내용과 네트워크를 확인해주세요.",
      );
  }
  const { error } = await client!.auth.signInWithPassword({ email, password });
  if (error) throw new Error("아이디 또는 비밀번호를 확인해주세요.");
}
export async function init() {
  const {
    data: { session },
    error,
  } = await client!.auth.getSession();
  if (error) throw error;
  if (!session) return empty;
  try {
    return await load();
  } catch (e) {
    if (!(e instanceof Error) || e.message !== "profile required") throw e;
    const { name, animal } = session.user.user_metadata;
    await rpc("profile", {
      name: String(
        name || session.user.user_metadata.full_name || "여행자",
      ).slice(0, 50),
      animal: animal ?? 0,
    });
    return load();
  }
}
