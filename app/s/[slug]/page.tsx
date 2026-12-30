import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Storefront from "./storefront";
export const dynamic = "force-dynamic";
export default async function PublicStore({ params }: { params: Promise<{slug:string}> }) {
  const { slug } = await params;
  const supabase = await createClient();
  const fields = "id,name,slug,description,logo_url,primary_color,whatsapp,opening_hours,delivery_areas";
  const { data: publicStore } = await supabase.from("stores").select(fields).eq("slug",slug).eq("is_paid",true).eq("is_published",true).maybeSingle();
  let store = publicStore;
  let isPreview = false;

  // Unpublished stores are visible only to their authenticated owner for preview.
  if (!store) {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: ownedStore } = await supabase.from("stores").select(fields).eq("slug",slug).eq("owner_id",user.id).maybeSingle();
      if (ownedStore) {
        store = ownedStore;
        isPreview = true;
      }
    }
  }

  if (!store) notFound();
  const { data: products } = await supabase.from("products").select("id,name,description,price,image_url,category,is_available").eq("store_id",store.id).eq("is_available",true).order("sort_order");
  return <Storefront store={store} products={products ?? []} isPreview={isPreview}/>
}