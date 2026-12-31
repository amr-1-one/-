import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

async function requireAdmin() {
  const authClient = await createClient();
  const { data: { user }, error } = await authClient.auth.getUser();
  if (error || !user) return { error: jsonError("يجب تسجيل الدخول أولاً.", 401) } as const;

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEmail || !user.email || user.email.toLowerCase() !== adminEmail) {
    return { error: jsonError("ليس لديك صلاحية إدارة الآراء.", 403) } as const;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return { error: jsonError("إعدادات إدارة الآراء غير مكتملة على الخادم.", 500) } as const;
  }

  const adminClient = createSupabaseClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return { adminClient } as const;
}

export async function GET() {
  const access = await requireAdmin();
  if ("error" in access) return access.error;

  const { data, error } = await access.adminClient
    .from("platform_feedback")
    .select("id,display_name,rating,message,status,created_at")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    console.error("[admin/feedback] GET query failed", { code: error.code, message: error.message, details: error.details, hint: error.hint });
    return jsonError("تعذر تحميل الآراء.", 500);
  }
  return NextResponse.json({ feedback: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const access = await requireAdmin();
  if ("error" in access) return access.error;

  let body: unknown;
  try { body = await request.json(); } catch { return jsonError("الطلب غير صالح.", 400); }
  if (!body || typeof body !== "object") return jsonError("الطلب غير صالح.", 400);

  const { id, status } = body as { id?: unknown; status?: unknown };
  if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return jsonError("معرّف الرأي غير صالح.", 400);
  }
  if (status !== "approved" && status !== "rejected" && status !== "pending") {
    return jsonError("حالة الرأي غير صالحة.", 400);
  }

  const { data, error } = await access.adminClient
    .from("platform_feedback")
    .update({ status })
    .eq("id", id)
    .select("id,status")
    .maybeSingle();

  if (error) {
    console.error("[admin/feedback] PATCH update failed", { code: error.code, message: error.message, details: error.details, hint: error.hint });
    return jsonError("تعذر تحديث حالة الرأي.", 500);
  }
  if (!data) return jsonError("الرأي غير موجود.", 404);
  return NextResponse.json({ success: true, feedback: data }, { headers: { "Cache-Control": "no-store" } });
}
