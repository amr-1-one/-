import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Storefront from "./storefront";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export default async function PublicStore({ params }: { params: Promise<{slug:string}> }) {
  const { slug } = await params;
  const fields = "id,name,slug,description,logo_url,primary_color,whatsapp,opening_hours,delivery_areas";
  const supabase = await createClient();

  // Any published store is public, including free stores.
  const { data: publicStore } = await supabase.from("stores").select(fields).eq("slug",slug).eq("is_published",true).maybeSingle();
  if (publicStore) {
    const { data: products } = await supabase.from("products").select("id,name,description,price,image_url,category,is_available").eq("store_id",publicStore.id).eq("is_available",true).order("sort_order");
    return <Storefront store={publicStore} products={products ?? []}/>;
  }

  // Keep the private, signed-in owner preview available without a shared token.
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const { data: ownedStore } = await supabase.from("stores").select(fields).eq("slug",slug).eq("owner_id",user.id).maybeSingle();
    if (ownedStore) {
      const { data: products } = await supabase.from("products").select("id,name,description,price,image_url,category,is_available").eq("store_id",ownedStore.id).eq("is_available",true).order("sort_order");
      return <Storefront store={ownedStore} products={products ?? []} isPreview/>;
    }
  }
  notFound();
}