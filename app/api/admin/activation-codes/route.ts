import { NextResponse } from "next/server";
import { randomBytes, createHash } from "node:crypto";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}
function hashCode(code: string) {
  return createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
}
async function clients() {
  const auth = await createClient();
  const { data: { user }, error } = await auth.auth.getUser();
  if (error || !user) return { error: fail("يجب تسجيل الدخول أولاً.", 401) } as const;
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEmail || !user.email || user.email.toLowerCase() !== adminEmail) {
    return { error: fail("ليس لديك صلاحية إدارة الباقات.", 403) } as const;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { error: fail("إعدادات الإدارة غير مكتملة على الخادم.", 500) } as const;
  const admin = createSupabaseClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return { admin } as const;
}

export async function GET() {
  const access = await clients();
  if ("error" in access) return access.error;
  const [{ data: stores, error: storesError }, { data: codes, error: codesError }] = await Promise.all([
    access.admin.from("stores").select("id,owner_id,name,slug,plan,is_paid,max_products,paid_at").order("created_at", { ascending: false }).limit(300),
    access.admin.from("store_activation_codes").select("id,plan,created_at,expires_at,used_at,used_by,store_id,revoked_at").order("created_at", { ascending: false }).limit(300)
  ]);
  if (storesError || codesError) return fail("تعذر تحميل بيانات الباقات والأكواد. تأكد من تشغيل ملف SQL أولاً.", 500);
  const ownerIds = [...new Set((stores || []).map(s => s.owner_id))];
  const users = await Promise.all(ownerIds.map(async id => {
    const { data } = await access.admin.auth.admin.getUserById(id);
    return [id, data.user?.email || "—"] as const;
  }));
  const emails = Object.fromEntries(users);
  return NextResponse.json({ stores: (stores || []).map(s => ({ ...s, email: emails[s.owner_id] || "—" })), codes: codes || [] }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const access = await clients();
  if ("error" in access) return access.error;
  let body: any;
  try { body = await request.json(); } catch { return fail("الطلب غير صالح.", 400); }
  const plan = body?.plan;
  if (plan !== "pro" && plan !== "premium") return fail("اختر باقة صحيحة.", 400);
  let expiresAt: string | null = null;
  if (body.expires_in_days !== undefined && body.expires_in_days !== null && body.expires_in_days !== "") {
    const days = Number(body.expires_in_days);
    if (!Number.isInteger(days) || days < 1 || days > 365) return fail("مدة صلاحية الكود يجب أن تكون من يوم إلى 365 يومًا.", 400);
    expiresAt = new Date(Date.now() + days * 86400000).toISOString();
  }
  const code = "MAT-" + randomBytes(9).toString("hex").toUpperCase();
  const { data, error } = await access.admin.from("store_activation_codes")
    .insert({ code_hash: hashCode(code), plan, expires_at: expiresAt })
    .select("id,plan,created_at,expires_at")
    .single();
  if (error) return fail("تعذر إنشاء الكود. تأكد من تشغيل ملف SQL.", 500);
  return NextResponse.json({ code, activation: data }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const access = await clients();
  if ("error" in access) return access.error;
  let body: any;
  try { body = await request.json(); } catch { return fail("الطلب غير صالح.", 400); }
  if (body?.action === "revoke-code" && typeof body.id === "string") {
    const { data, error } = await access.admin.from("store_activation_codes").update({ revoked_at: new Date().toISOString() }).eq("id", body.id).is("used_at", null).is("revoked_at", null).select("id").maybeSingle();
    if (error) return fail("تعذر إلغاء الكود.", 500);
    if (!data) return fail("الكود مستخدم أو ملغي بالفعل.", 409);
    return NextResponse.json({ success: true });
  }
  if (body?.action === "cancel-plan" && typeof body.store_id === "string") {
    const { data, error } = await access.admin.from("stores").update({ is_paid: false, plan: "free", max_products: 7, paid_at: null, payment_ref: null }).eq("id", body.store_id).eq("is_paid", true).select("id").maybeSingle();
    if (error) return fail(`تعذر إلغاء الباقة: ${error.message}`, 500);
    if (!data) return fail("المتجر غير موجود أو باقته ملغاة بالفعل.", 404);
    return NextResponse.json({ success: true });
  }
  return fail("الإجراء غير معروف.", 400);
}
