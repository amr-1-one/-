import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const raw = await request.text();
  const signature = request.headers.get("x-payment-signature") || "";
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!secret || !serviceKey || !supabaseUrl) return NextResponse.json({error:"Webhook is not configured"},{status:503});
  const expected = createHmac("sha256",secret).update(raw).digest();
  let received: Buffer;
  try { received = Buffer.from(signature.replace(/^sha256=/,""),"hex"); } catch { return NextResponse.json({error:"Invalid signature"},{status:401}); }
  if (received.length !== expected.length || !timingSafeEqual(received,expected)) return NextResponse.json({error:"Invalid signature"},{status:401});
  let event: any;
  try { event = JSON.parse(raw); } catch { return NextResponse.json({error:"Invalid JSON"},{status:400}); }
  if (event.status !== "paid") return NextResponse.json({received:true,ignored:true});
  const {store_id,payment_ref,amount,plan} = event;
  const expectedAmount = Number(plan === "premium" ? (process.env.PAYMENT_PREMIUM_AMOUNT || process.env.PAYMENT_PLUS_AMOUNT || 300) : (process.env.PAYMENT_PRO_AMOUNT || process.env.PAYMENT_BASIC_AMOUNT || 100));
  const maxProducts = plan === "premium" ? 200 : 50;
  if (!store_id || !payment_ref || event.currency !== "EGP" || !["pro","premium"].includes(plan) || !Number.isFinite(expectedAmount) || Number(amount) !== expectedAmount) return NextResponse.json({error:"Payment details mismatch"},{status:400});
  const admin = createClient(supabaseUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error} = await admin.from("stores").update({is_paid:true,paid_at:new Date().toISOString(),max_products:maxProducts,plan,is_published:true}).eq("id",store_id).eq("payment_ref",payment_ref).eq("plan",plan).eq("is_paid",false).select("id").maybeSingle();
  if(error) return NextResponse.json({error:"Could not activate store"},{status:500});
  if(!data) return NextResponse.json({error:"Payment reference not found or already processed"},{status:409});
  return NextResponse.json({received:true,activated:true});
}