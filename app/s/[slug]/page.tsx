import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Storefront from "./storefront";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export default async function PublicStore({ params, searchParams }: { params: Promise<{slug:string}>; searchParams: Promise<{preview?:string}> }) {
  const { slug } = await params;
  const { preview } = await searchParams;
  const fields = "id,name,slug,description,logo_url,primary_color,design_settings,whatsapp,opening_hours,delivery_areas";
  const supabase = await createClient();

  // A shareable preview token grants temporary, read-only access without publishing the store.
  if (preview) {
    const { data: previewData, error } = await supabase.rpc("get_store_preview", { p_slug: slug, p_token: preview });
    if (!error && previewData?.store) {
      return <Storefront store={previewData.store} products={previewData.products ?? []} isPreview/>;
    }
    notFound();
  }

  // Any published store is public, including free stores.
  const { data: publicStore } = await supabase.from("stores").select(fields).eq("slug",slug).maybeSingle();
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