import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowedStoreFields = ["name", "description", "primary_color", "design_settings", "whatsapp", "opening_hours", "delivery_areas"] as const;
const allowedProductFields = ["name", "description", "price", "category", "is_available"] as const;

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

function cleanChanges(raw: unknown, products: Array<{id:string}>, productLimit: number, currentCount: number) {
  if (!Array.isArray(raw)) return [];
  const validIds = new Set(products.map(p => p.id));
  const changes: Array<Record<string, unknown>> = [];
  let creates = 0;
  for (const item of raw.slice(0, 12)) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const value = item as Record<string, unknown>;
    if (value.type === "store_update" && value.values && typeof value.values === "object" && !Array.isArray(value.values)) {
      const source = value.values as Record<string, unknown>;
      const values: Record<string, unknown> = {};
      for (const key of allowedStoreFields) {
        const v = source[key];
        if (key === "primary_color" && typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)) values[key] = v;
        else if (key === "design_settings" && v && typeof v === "object" && !Array.isArray(v)) {
          const design = v as Record<string, unknown>;
          const clean: Record<string, string> = {};
          for (const part of ["background","header","card","text","button","button_text","footer"]) {
            const color = design[part];
            if (typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color)) clean[part] = color;
          }
          if (Object.keys(clean).length) values[key] = clean;
        }
        else if (key === "delivery_areas" && Array.isArray(v) && v.length <= 30 && v.every(x => typeof x === "string" && x.length <= 80)) values[key] = v;
        else if (["name","description","whatsapp","opening_hours"].includes(key) && typeof v === "string" && v.length <= (key === "description" ? 1200 : 160)) values[key] = v;
      }
      if (Object.keys(values).length) changes.push({ type: "store_update", values });
    } else if (value.type === "product_update" && typeof value.id === "string" && validIds.has(value.id) && value.values && typeof value.values === "object" && !Array.isArray(value.values)) {
      const source = value.values as Record<string, unknown>;
      const values: Record<string, unknown> = {};
      for (const key of allowedProductFields) {
        const v = source[key];
        if (key === "price" && typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100000000) values[key] = v;
        else if (key === "is_available" && typeof v === "boolean") values[key] = v;
        else if (["name","description","category"].includes(key) && typeof v === "string" && v.length <= (key === "description" ? 1200 : 160)) values[key] = v;
      }
      if (Object.keys(values).length) changes.push({ type: "product_update", id: value.id, values });
    } else if (value.type === "product_create" && value.values && typeof value.values === "object" && !Array.isArray(value.values) && currentCount + creates < productLimit) {
      const v = value.values as Record<string, unknown>;
      if (typeof v.name === "string" && v.name.trim() && typeof v.price === "number" && Number.isFinite(v.price) && v.price >= 0 && v.price <= 100000000) {
        creates++;
        changes.push({ type: "product_create", values: { name: v.name.trim().slice(0,160), description: typeof v.description === "string" ? v.description.slice(0,1200) : "", price: v.price, category: typeof v.category === "string" ? v.category.slice(0,160) : "عام", is_available: v.is_available !== false } });
      }
    } else if (value.type === "product_delete" && typeof value.id === "string" && validIds.has(value.id)) {
      changes.push({ type: "product_delete", id: value.id });
    } else if (value.type === "product_reorder" && Array.isArray(value.ids) && value.ids.length === products.length && value.ids.every(id => typeof id === "string" && validIds.has(id)) && new Set(value.ids).size === value.ids.length) {
      changes.push({ type: "product_reorder", ids: value.ids });
    }
  }
  return changes;
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return fail("مفتاح Gemini غير مضبوط في إعدادات Vercel. أضف GEMINI_API_KEY ثم أعد النشر.", 503);

  const origin = request.headers.get("origin");
  if (origin) {
    try { if (new URL(origin).origin !== new URL(request.url).origin) return fail("طلب غير مسموح.", 403); }
    catch { return fail("مصدر الطلب غير صالح.", 403); }
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return fail("سجّل الدخول لإستخدام مساعد المتجر.", 401);

  let body: unknown;
  try { body = await request.json(); } catch { return fail("الطلب غير صالح.", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("الطلب غير صالح.", 400);
  const input = body as { store_id?: unknown; message?: unknown };
  if (typeof input.store_id !== "string" || typeof input.message !== "string" || input.message.trim().length < 2 || input.message.length > 2000) return fail("اكتب طلبًا واضحًا لا يتجاوز 2000 حرف.", 400);

  const { data: store, error: storeError } = await supabase.from("stores").select("id,name,description,primary_color,design_settings,whatsapp,opening_hours,delivery_areas,is_paid,max_products,plan").eq("id", input.store_id).eq("owner_id", user.id).maybeSingle();
  if (storeError) {
    console.error("[store-assistant] Store lookup failed", {
      code: storeError.code,
      message: storeError.message,
      details: storeError.details,
      hint: storeError.hint
    });
    return fail("تعذر قراءة بيانات المتجر من قاعدة البيانات: " + storeError.message.slice(0, 220), 500);
  }
  if (!store) {
    console.error("[store-assistant] No store found for authenticated owner", {
      userId: user.id,
      requestedStoreId: input.store_id
    });
    return fail("لم يتم العثور على متجر مرتبط بهذا الحساب. حدّث لوحة التحكم وسجّل الدخول مرة أخرى.", 404);
  }
  if (store.plan !== "premium") return fail("مساعد الذكاء الاصطناعي متاح في باقة Premium فقط.", 403);
  const { data: products, error: productsError } = await supabase.from("products").select("id,name,description,price,category,is_available,sort_order").eq("store_id", store.id).order("sort_order");
  if (productsError) return fail("تعذر قراءة منتجات المتجر.", 500);

  const limit = store.is_paid ? store.max_products : 7;
  const system = `أنت مساعد إدارة وتصميم لمتجر عربي داخل منصة مَتجري. اقترح تغييرات عملية فقط بناءً على طلب المالك وبيانات متجره.
أعد JSON فقط بهذا الشكل: {"reply":"رد عربي قصير","changes":[...],"alternatives":["..."]}.
أنواع التغييرات المسموحة:
1) {"type":"store_update","values":{"name":"...","description":"...","primary_color":"#RRGGBB","design_settings":{"background":"#RRGGBB","header":"#RRGGBB","card":"#RRGGBB","text":"#RRGGBB","button":"#RRGGBB","button_text":"#RRGGBB","footer":"#RRGGBB"},"whatsapp":"...","opening_hours":"...","delivery_areas":["..."]}}. ضع فقط الحقول التي يريد المستخدم تغييرها. لا تخترع بيانات اتصال أو مواعيد أو مناطق.
2) {"type":"product_update","id":"معرّف موجود من قائمة المنتجات","values":{"name":"...","description":"...","price":12.5,"category":"...","is_available":true}}.
3) {"type":"product_create","values":{"name":"...","description":"...","price":12.5,"category":"...","is_available":true}} فقط إذا قدم المستخدم تفاصيل منتج كافية. لا تخترع سعرًا.
4) {"type":"product_delete","id":"معرّف موجود"} فقط بطلب حذف صريح.
5) {"type":"product_reorder","ids":["كل معرّفات المنتجات الحالية مرة واحدة وبالترتيب الجديد"]} فقط إذا طلب ترتيب المنتجات.
لا تنشئ أي نوع آخر. لا تحاول تعديل الباقات أو الدفع أو المالك أو صلاحيات الحساب أو الطلبات أو سجلات العملاء. لا تضع معرفات غير موجودة.
مهم: لا تدّعِ أنك غيّرت أي شيء؛ أنت تجهز مسودة فقط وسيؤكد المالك تطبيقها. يمكنك التحكم في الخلفية العامة والهيدر وبطاقات المنتجات والنصوص والأزرار والفوتر عبر design_settings. عند طلب تعديل جزء واحد فقط أرسل ذلك المفتاح وحده ولا تغير بقية الألوان. إذا طلب المستخدم تغيير حجم/عرض شبكة المنتجات أو تصميمًا لا تتحكم فيه الحقول المتاحة، وضح ذلك في reply واقترح بدائل واقعية في alternatives بدل اختراع إعداد غير مدعوم. لا تحذف أو تعدل منتجات إلا إذا كان الطلب واضحًا.`;

  const prompt = `بيانات المتجر الحالية:\n${JSON.stringify(store)}\nالمنتجات الحالية:\n${JSON.stringify(products ?? [])}\nطلب المالك:\n${input.message}\nجهز خطة تغييرات آمنة. الحد الأقصى للمنتجات ${limit}.`;
  const models = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];
  let response: Response | null = null;
  let lastError = "";
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", maxOutputTokens: 4096, thinkingConfig: { thinkingLevel: "LOW" } }
          }),
          cache: "no-store",
          signal: AbortSignal.timeout(25000)
        });
        if (response.ok) break;
        const err = await response.json().catch(() => ({}));
        lastError = typeof err?.error?.message === "string" ? err.error.message : `HTTP ${response.status}`;
        console.error("[store-assistant] Gemini model attempt failed", { model, status: response.status, message: lastError });
        if (response.status !== 503 && response.status !== 502 && response.status !== 500) break;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        console.error("[store-assistant] Gemini network/timeout error", { model, attempt, message: lastError });
      }
      response = null;
      if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 900));
    }
    if (response?.ok) break;
    response = null;
  }
  if (!response) {
    return fail("تعذر الحصول على رد من Gemini بعد تجربة الموديل الأساسي والاحتياطي. السبب الأخير: " + lastError.slice(0, 180), 502);
  }
  if (!response.ok) {
    return fail("تعذر الحصول على رد من Gemini. السبب: " + lastError.slice(0, 180), 502);
  }
  const result = await response.json();
  const raw = result?.candidates?.[0]?.content?.parts?.map((p: {text?:string}) => p.text ?? "").join("") ?? "";
  let plan: { reply?: unknown; changes?: unknown; alternatives?: unknown };
  try { plan = JSON.parse(raw); } catch { return fail("وصل رد غير مفهوم من المساعد. أعد صياغة الطلب.", 502); }
  const changes = cleanChanges(plan.changes, products ?? [], limit, (products ?? []).length);
  const alternatives = Array.isArray(plan.alternatives) ? plan.alternatives.filter((x: unknown) => typeof x === "string").slice(0,5).map((x: string) => x.slice(0,240)) : [];
  return NextResponse.json({
    reply: typeof plan.reply === "string" ? plan.reply.slice(0,1200) : "جهزت اقتراحًا لمتجرك.",
    changes,
    alternatives
  }, { headers: { "Cache-Control": "no-store" } });
}
