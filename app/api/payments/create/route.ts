import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdmin } from "@supabase/supabase-js";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const gatewayUrl = process.env.PAYMENT_GATEWAY_URL;
  const gatewaySecret = process.env.PAYMENT_GATEWAY_SECRET;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!gatewayUrl || !gatewaySecret || !serviceKey || !supabaseUrl || !appUrl) return NextResponse.json({error:"لم يتم ربط بوابة الدفع بعد. لم يتم خصم أي مبلغ."},{status:503});
  const supabase = await createClient();
  const {data:{user}} = await supabase.auth.getUser();
  if(!user) return NextResponse.json({error:"يجب تسجيل الدخول أولاً."},{status:401});
  let body:any;
  try { body = await request.json(); } catch { return NextResponse.json({error:"طلب غير صالح"},{status:400}); }
  const plan = body.plan === "premium" ? "premium" : "pro";
  const amount = Number(plan === "premium" ? (process.env.PAYMENT_PREMIUM_AMOUNT || process.env.PAYMENT_PLUS_AMOUNT || 300) : (process.env.PAYMENT_PRO_AMOUNT || process.env.PAYMENT_BASIC_AMOUNT || 100));
  if(!Number.isFinite(amount) || amount <= 0) return NextResponse.json({error:"سعر الباقة غير مضبوط في إعدادات الخادم."},{status:503});
  const {data:store,error:storeError} = await supabase.from("stores").select("id,owner_id,is_paid").eq("id",body.store_id).eq("owner_id",user.id).single();
  if(storeError || !store || store.is_paid) return NextResponse.json({error:"المتجر غير موجود أو مفعّل بالفعل."},{status:404});
  const reference = randomUUID();
  const admin = createAdmin(supabaseUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {error:updateError} = await admin.from("stores").update({payment_ref:reference,plan,max_products:plan==="premium"?200:50}).eq("id",store.id).eq("owner_id",user.id).eq("is_paid",false);
  if(updateError) return NextResponse.json({error:"تعذر إنشاء عملية الدفع."},{status:500});
  try {
    const response = await fetch(gatewayUrl,{method:"POST",headers:{"content-type":"application/json","authorization":`Bearer ${gatewaySecret}`},body:JSON.stringify({amount,currency:"EGP",merchant_reference:reference,description:plan==="premium"?"باقة Premium لمتجري":"باقة Pro لمتجري",callback_url:`${appUrl}/api/payments/webhook`,return_url:`${appUrl}/dashboard`,metadata:{store_id:store.id,plan}}),cache:"no-store"});
    const result:any = await response.json();
    if(!response.ok || !result.checkout_url) throw new Error("Gateway did not return checkout_url");
    return NextResponse.json({checkout_url:result.checkout_url});
  } catch {
    return NextResponse.json({error:"تعذر إنشاء رابط الدفع. راجع إعدادات موصل بوابة الدفع."},{status:502});
  }
}