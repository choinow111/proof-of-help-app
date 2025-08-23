// supabase/functions/admin-tasks/index.ts
// GET
//  - 기본: 공개 목록(is_active=true만, RLS 따라감)
//  - ?all=true: 사용자 토큰 확인 → admins에 있으면 service role로 전체 반환
// POST/PATCH/DELETE
//  - 사용자 토큰 + service role 사용(보안)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
} as const;

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS, "content-type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey     = Deno.env.get("SUPABASE_ANON_KEY")!;
  const svcKey      = Deno.env.get("SERVICE_ROLE_KEY") ?? "";

  try {
    const { pathname, searchParams } = new URL(req.url);
    if (pathname.endsWith("/health")) return json({ ok: true, t: Date.now() }, 200);

    // ── GET ────────────────────────────────────────────────────────────────
    if (req.method === "GET") {
      const q = searchParams.get("q")?.trim();
      const includeInactive = searchParams.get("all") === "true";

      if (!includeInactive) {
        // 공개 목록: anon 컨텍스트 (RLS로 is_active=true만)
        const pub = createClient(supabaseUrl, anonKey);
        let query = pub.from("tasks").select("*").eq("is_active", true);
        if (q) query = query.ilike("title", `%${q}%`);
        const { data, error } = await query.order("id", { ascending: false });
        if (error) throw error;
        return json(data ?? [], 200);
      }

      // includeInactive=true → 관리자 전용
      if (!svcKey) return json({ error: "SERVICE_ROLE_KEY missing" }, 500);

      // 1) 사용자 토큰 요구
      const auth = req.headers.get("authorization") ?? "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
      if (!token) return json({ error: "missing token" }, 401);

      // 2) 사용자 컨텍스트(asUser)로 토큰 검증 + uid 추출
      const asUser = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: `Bearer ${token}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: ures, error: uerr } = await asUser.auth.getUser();
      if (uerr || !ures?.user) return json({ error: "invalid token" }, 401);
      const userId = ures.user.id;

      // 3) ✅ 관리자 확인을 "asUser" 컨텍스트로 실행 (RLS 충족: authenticated + auth.uid() = user_id)
      const { data: adminRow, error: adminErr } = await asUser
        .from("admins")
        .select("user_id")
        .eq("user_id", userId)
        .maybeSingle();
      if (adminErr) return json({ error: adminErr.message }, 500);
      if (!adminRow) return json({ error: "forbidden (not an admin)" }, 403);

      // 4) service role로 전체 조회 (RLS 우회)
      const admin = createClient(supabaseUrl, svcKey);
      let full = admin.from("tasks").select("*");
      if (q) full = full.ilike("title", `%${q}%`);
      const { data, error } = await full.order("id", { ascending: false });
      if (error) throw error;
      return json(data ?? [], 200);
    }
    // ──────────────────────────────────────────────────────────────────────

    // ── 쓰기(POST/PATCH/DELETE): 토큰 + service role 필요 ────────────────
    if (!svcKey) return json({ error: "SERVICE_ROLE_KEY missing" }, 500);
    const admin = createClient(supabaseUrl, svcKey);

    const auth = req.headers.get("authorization") ?? "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!token) return json({ error: "missing token" }, 401);

    if (req.method === "POST") {
      const body = await req.json();
      const { title, duration, interest, is_active = true } = body ?? {};
      if (!title || !duration || !interest) return json({ error: "missing required fields" }, 400);
      const { error } = await admin.from("tasks").insert({ title, duration, interest, is_active });
      if (error) throw error;
      return json({ ok: true }, 200);
    }

    if (req.method === "PATCH") {
      const body = await req.json();
      const { id, ...rest } = body ?? {};
      if (!id) return json({ error: "id required" }, 400);
      const { error } = await admin.from("tasks").update(rest).eq("id", id);
      if (error) throw error;
      return json({ ok: true }, 200);
    }

    if (req.method === "DELETE") {
      const body = await req.json().catch(() => ({}));
      const id = body?.id ?? new URL(req.url).searchParams.get("id");
      if (!id) return json({ error: "id required" }, 400);
      const { error } = await admin.from("tasks").delete().eq("id", id);
      if (error) throw error;
      return json({ ok: true }, 200);
    }

    return json({ error: "method not allowed" }, 405);
  } catch (e) {
    return json({ error: e?.message ?? String(e) }, 500);
  }
});