import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Storefront from "./storefront";
export const dynamic = "force-dynamic";
export default async function PublicStore({ params }: { params: Promise<{slug:string}> }) {
  const { slug } = await params;
  const supabase = await createClient();
  const { data: store } = await supabase.from("stores").select("id,name,slug,description,logo_url,primary_color,whatsapp,opening_hours,delivery_areas").eq("slug",slug).eq("is_paid",true).eq("is_published",true).maybeSingle();
  if (!store) notFound();
  const { data: products } = await supabase.from("products").select("id,name,description,price,image_url,category,is_available").eq("store_id",store.id).eq("is_available",true).order("sort_order");
  return <Storefront store={store} products={products ?? []}/>;
}