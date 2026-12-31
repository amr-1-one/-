import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdmin } from "@supabase/supabase-js";

export const runtime = "nodejs";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const gatewayUrl = process.env.PAYMENT_GATEWAY_URL;
  const gatewaySecret = process.env.PAYMENT_GATEWAY_SECRET;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;

  if (!gatewayUrl || !gatewaySecret || !serviceKey || !supabaseUrl || !appUrl) {
    return NextResponse.json(
      { error: "لم يتم ربط بوابة الدفع بعد. لم يتم خصم أي مبلغ." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Reject cross-origin browser submissions to this cookie-authenticated endpoint.
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) {
        return NextResponse.json({ error: "طلب غير مسموح." }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "مصدر الطلب غير صالح." }, { status: 403 });
    }
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "يجب تسجيل الدخول أولاً." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "بيانات الطلب غير صالحة." }, { status: 400 });
  }

  const input = body as { store_id?: unknown; plan?: unknown };
  if (typeof input.store_id !== "string" || !UUID_RE.test(input.store_id)) {
    return NextResponse.json({ error: "معرّف المتجر غير صالح." }, { status: 400 });
  }
  if (input.plan !== "pro" && input.plan !== "premium") {
    return NextResponse.json({ error: "اختر باقة صحيحة." }, { status: 400 });
  }

  const plan = input.plan;
  const amount = Number(
    plan === "premium"
      ? (process.env.PAYMENT_PREMIUM_AMOUNT || process.env.PAYMENT_PLUS_AMOUNT || 300)
      : (process.env.PAYMENT_PRO_AMOUNT || process.env.PAYMENT_BASIC_AMOUNT || 100)
  );
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: "سعر الباقة غير مضبوط في إعدادات الخادم." }, { status: 503 });
  }

  const { data: store, error: storeError } = await supabase
    .from("stores")
    .select("id,owner_id,is_paid,payment_ref")
    .eq("id", input.store_id)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (storeError || !store || store.is_paid) {
    return NextResponse.json({ error: "المتجر غير موجود أو مفعّل بالفعل." }, { status: 404 });
  }
  if (store.payment_ref) {
    return NextResponse.json(
      { error: "يوجد طلب دفع سابق قيد المعالجة لهذا المتجر. لا تنشئ عملية جديدة حتى تتأكد من حالة العملية الحالية." },
      { status: 409 }
    );
  }

  const reference = randomUUID();
  const admin = createAdmin(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  // The NULL predicate makes payment-reference reservation atomic: two simultaneous
  // requests cannot both replace the reference and leave a successful charge orphaned.
  const { data: reserved, error: updateError } = await admin
    .from("stores")
    .update({
      payment_ref: reference,
      plan,
      max_products: plan === "premium" ? 200 : 50
    })
    .eq("id", store.id)
    .eq("owner_id", user.id)
    .eq("is_paid", false)
    .is("payment_ref", null)
    .select("id")
    .maybeSingle();

  if (updateError) {
    return NextResponse.json({ error: "تعذر إنشاء عملية الدفع." }, { status: 500 });
  }
  if (!reserved) {
    return NextResponse.json(
      { error: "هناك عملية دفع أخرى قيد الإنشاء لهذا المتجر. حدّث الصفحة وتحقق من حالة الدفع." },
      { status: 409 }
    );
  }

  try {
    const response = await fetch(gatewayUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${gatewaySecret}`
      },
      body: JSON.stringify({
        amount,
        currency: "EGP",
        merchant_reference: reference,
        description: plan === "premium" ? "باقة Premium لمتجري" : "باقة Pro لمتجري",
        callback_url: `${appUrl}/api/payments/webhook`,
        return_url: `${appUrl}/dashboard`,
        metadata: { store_id: store.id, plan }
      }),
      cache: "no-store"
    });

    const result: unknown = await response.json();
    const checkoutUrl = result && typeof result === "object" && "checkout_url" in result
      ? (result as { checkout_url?: unknown }).checkout_url
      : null;

    if (!response.ok || typeof checkoutUrl !== "string") {
      throw new Error("Gateway did not return checkout_url");
    }

    const parsedCheckoutUrl = new URL(checkoutUrl);
    if (parsedCheckoutUrl.protocol !== "https:") {
      throw new Error("Payment gateway returned a non-HTTPS checkout URL");
    }

    return NextResponse.json(
      { checkout_url: parsedCheckoutUrl.toString() },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    // Do not clear the reference here: a network timeout can happen after the
    // provider created a payable session. Clearing it could orphan a real payment.
    return NextResponse.json(
      { error: "تعذر تأكيد إنشاء رابط الدفع. لا تحاول الدفع مرة أخرى قبل مراجعة حالة العملية الحالية." },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
