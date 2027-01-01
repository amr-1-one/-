import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin) {
    try { if (new URL(origin).origin !== new URL(request.url).origin) return NextResponse.json({ error: "طلب غير مسموح." }, { status: 403 }); }
    catch { return NextResponse.json({ error: "مصدر الطلب غير صالح." }, { status: 403 }); }
  }
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "سجّل الدخول أولاً." }, { status: 401 });
  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "أدخل كود التفعيل." }, { status: 400 }); }
  if (typeof body?.code !== "string" || !/^MAT-[A-F0-9]{18}$/i.test(body.code.trim())) return NextResponse.json({ error: "صيغة كود التفعيل غير صحيحة." }, { status: 400 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return NextResponse.json({ error: "إعدادات التفعيل غير مكتملة على الخادم." }, { status: 503 });
  const admin = createSupabaseClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const codeHash = createHash("sha256").update(body.code.trim().toUpperCase()).digest("hex");
  const { data, error } = await admin.rpc("redeem_store_activation_code", { p_owner_id: user.id, p_code_hash: codeHash });
  if (error) return NextResponse.json({ error: error.message?.includes("كود التفعيل") || error.message?.includes("متجرك") ? error.message : "تعذر تفعيل الكود. حاول مرة أخرى." }, { status: 400 });
  const activated = Array.isArray(data) ? data[0] : data;
  return NextResponse.json({ success: true, plan: activated?.plan, max_products: activated?.max_products }, { headers: { "Cache-Control": "no-store" } });
}
