// supabase/functions/admin-tasks/index.ts
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type TaskInput = {
  title: string;
  duration: number;
  interest: string;
  is_active?: boolean;
};

function json(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization, content-type",
      "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    },
    ...init,
  });
}

function bad(msg: string, status = 400) {
  return json({ error: msg }, { status });
}

function validateTaskInput(input: any): { ok: boolean; data?: TaskInput; msg?: string } {
  if (!input || typeof input !== "object") return { ok: false, msg: "invalid body" };
  const { title, duration, interest, is_active } = input;
  if (typeof title !== "string" || !title.trim()) return { ok: false, msg: "title required" };
  if (typeof duration !== "number" || duration <= 0) return { ok: false, msg: "duration must be > 0" };
  if (typeof interest !== "string" || !interest.trim()) return { ok: false, msg: "interest required" };
  if (typeof is_active !== "undefined" && typeof is_active !== "boolean") return { ok: false, msg: "is_active must be boolean" };
  return { ok: true, data: { title: title.trim(), duration, interest: interest.trim(), is_active } };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return json({ ok: true });

  const url = new URL(req.url);
  const idStr = url.pathname.split("/").filter(Boolean).at(-1);
  const maybeId = Number(idStr);
  const pathHasId = Number.isFinite(maybeId);

  // 기존:
// const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
// const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
// const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

// 변경: SB_* 우선, 없으면 기존 키도 시도(양쪽 호환)
// SB_* 우선, 없으면 기존 이름도 시도 (배포/로컬 양쪽 호환)
const SUPABASE_URL =
  Deno.env.get("SB_URL") ?? Deno.env.get("SUPABASE_URL")!;
const ANON_KEY =
  Deno.env.get("SB_ANON_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_ROLE_KEY =
  Deno.env.get("SB_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  // 사용자 토큰 전달된 anon 클라이언트 (관리자 검증용)
  const anon = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });

  // 관리자 확인
  const { data: userRes, error: userErr } = await anon.auth.getUser();
  if (userErr || !userRes.user) return bad("unauthorized", 401);

  const me = userRes.user;
  const { data: rows, error: admErr } = await anon
    .from("admins")
    .select("user_id")
    .eq("user_id", me.id)
    .limit(1);
  if (admErr) return bad(admErr.message, 500);
  if (!rows || rows.length === 0) return bad("admin only", 403);

  // 쓰기 작업은 service_role 키로만
  if (!SERVICE_ROLE_KEY) return bad("missing service role key", 500);
  const svc = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  try {
    if (req.method === "GET") {
      const q = url.searchParams.get("q")?.trim();
      let query = svc.from("tasks").select("*").order("id", { ascending: true });
      if (q) query = query.ilike("title", `%${q}%`);
      const { data, error } = await query;
      if (error) return bad(error.message, 500);
      return json({ data });
    }

    if (req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const v = validateTaskInput(body);
      if (!v.ok) return bad(v.msg!);
      const { data, error } = await svc.from("tasks").insert(v.data!).select("*").single();
      if (error) return bad(error.message, 500);
      return json({ data }, { status: 201 });
    }

    if (req.method === "PUT") {
      if (!pathHasId) return bad("id required in path: /admin-tasks/<id>");
      const body = await req.json().catch(() => ({}));
      const v = validateTaskInput(body);
      if (!v.ok) return bad(v.msg!);
      const { data, error } = await svc.from("tasks").update(v.data!).eq("id", maybeId).select("*").single();
      if (error) return bad(error.message, 500);
      return json({ data });
    }

    if (req.method === "DELETE") {
      if (!pathHasId) return bad("id required in path: /admin-tasks/<id>");
      const { error } = await svc.from("tasks").delete().eq("id", maybeId);
      if (error) return bad(error.message, 500);
      return json({ ok: true });
    }

    return bad("method not allowed", 405);
  } catch (e) {
    return bad((e as Error).message ?? "unknown error", 500);
  }
});