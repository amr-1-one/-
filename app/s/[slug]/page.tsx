import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import Storefront from "./storefront";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export default async function PublicStore({ params, searchParams }: { params: Promise<{slug:string}>; searchParams: Promise<{preview?:string}> }) {
  const { slug } = await params;
  const { preview } = await searchParams;
  const fields = "id,name,slug,description,logo_url,primary_color,whatsapp,opening_hours,delivery_areas";
  const supabase = await createClient();

  // Paid and published stores remain publicly available without a preview token.
  const { data: publicStore } = await supabase.from("stores").select(fields).eq("slug",slug).eq("is_paid",true).eq("is_published",true).maybeSingle();
  if (publicStore) {
    const { data: products } = await supabase.from("products").select("id,name,description,price,image_url,category,is_available").eq("store_id",publicStore.id).eq("is_available",true).order("sort_order");
    return <Storefront store={publicStore} products={products ?? []}/>;
  }

  // A shared unpaid-store preview is valid for one hour from link creation.
  if (preview && /^[0-9a-f-]{36}$/i.test(preview)) {
    try {
      const admin = createAdminClient();
      const { data: previewData } = await admin.from("stores").select(fields + ",preview_token,preview_expires_at").eq("slug",slug).eq("preview_token",preview).eq("is_paid",false).gt("preview_expires_at",new Date().toISOString()).maybeSingle();
      const previewStore = previewData as any;
      if (previewStore) {
        const { data: products } = await admin.from("products").select("id,name,description,price,image_url,category,is_available").eq("store_id",previewStore.id).eq("is_available",true).order("sort_order");
        return <Storefront store={previewStore} products={products ?? []} isPreview/>;
      }
    } catch (error) {
      console.error("[preview] failed to validate temporary link", error instanceof Error ? error.message : "Unknown error");
    }
    return <main className="container flex min-h-screen max-w-xl flex-col items-center justify-center py-20 text-center"><h1 className="text-2xl font-black">انتهت صلاحية رابط المعاينة</h1><p className="mt-3 leading-8 text-[#718078]">صلاحية رابط المعاينة ساعة واحدة من وقت إنشائه. اطلب من صاحب المتجر إنشاء رابط جديد.</p><a href="/" className="btn btn-primary mt-6">العودة إلى متجري</a></main>;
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