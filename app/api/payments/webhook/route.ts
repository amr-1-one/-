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

  if (!secret || !serviceKey || !supabaseUrl) {
    return NextResponse.json({ error: "Webhook is not configured" }, { status: 503 });
  }

  const expected = createHmac("sha256", secret).update(raw).digest();
  let received: Buffer;
  try {
    const value = signature.replace(/^sha256=/, "");
    if (!/^[a-f0-9]{64}$/i.test(value)) throw new Error("Malformed signature");
    received = Buffer.from(value, "hex");
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event: any;
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!event || typeof event !== "object" || Array.isArray(event)) {
    return NextResponse.json({ error: "Invalid event" }, { status: 400 });
  }
  if (event.status !== "paid") {
    return NextResponse.json({ received: true, ignored: true });
  }

  const { store_id, payment_ref, amount, plan } = event;
  if (
    typeof store_id !== "string" ||
    typeof payment_ref !== "string" ||
    !payment_ref ||
    event.currency !== "EGP" ||
    !["pro", "premium"].includes(plan) ||
    (typeof amount !== "number" && typeof amount !== "string")
  ) {
    return NextResponse.json({ error: "Payment details mismatch" }, { status: 400 });
  }

  const expectedAmount = Number(
    plan === "premium"
      ? (process.env.PAYMENT_PREMIUM_AMOUNT || process.env.PAYMENT_PLUS_AMOUNT || 800)
      : (process.env.PAYMENT_PRO_AMOUNT || process.env.PAYMENT_BASIC_AMOUNT || 500)
  );
  const paidAmount = Number(amount);
  if (!Number.isFinite(expectedAmount) || expectedAmount <= 0 || !Number.isFinite(paidAmount) || paidAmount !== expectedAmount) {
    return NextResponse.json({ error: "Payment details mismatch" }, { status: 400 });
  }

  const maxProducts = plan === "premium" ? 200 : 50;
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { data, error } = await admin
    .from("stores")
    .update({
      is_paid: true,
      paid_at: new Date().toISOString(),
      max_products: maxProducts,
      plan,
      is_published: true
    })
    .eq("id", store_id)
    .eq("payment_ref", payment_ref)
    .eq("plan", plan)
    .eq("max_products", maxProducts)
    .eq("is_paid", false)
    .select("id")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "Could not activate store" }, { status: 500 });
  }
  if (data) {
    return NextResponse.json({ received: true, activated: true });
  }

  // Payment gateways may retry a successfully processed webhook.
  // Confirm the exact reference is already activated before acknowledging the retry.
  const { data: alreadyActivated, error: lookupError } = await admin
    .from("stores")
    .select("id")
    .eq("id", store_id)
    .eq("payment_ref", payment_ref)
    .eq("plan", plan)
    .eq("max_products", maxProducts)
    .eq("is_paid", true)
    .maybeSingle();

  if (lookupError) {
    return NextResponse.json({ error: "Could not verify payment state" }, { status: 500 });
  }
  if (alreadyActivated) {
    return NextResponse.json({ received: true, activated: true, duplicate: true });
  }

  return NextResponse.json({ error: "Payment reference not found or does not match" }, { status: 409 });
}
