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

  // A shareable preview consumes one of the store's ten server-side visits.
  if (preview && /^[0-9a-f-]{36}$/i.test(preview)) {
    try {
      console.info("[preview-debug] shared preview request", {
        slug,
        hasServiceRoleKey: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
        hasSupabaseUrl: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
      });
      const admin = createAdminClient();
      const { data: consumed, error } = await admin.rpc("consume_store_preview", { p_slug: slug, p_token: preview });
      if (error) {
        console.error("[preview-debug] RPC failed", {
          message: error.message,
          code: error.code,
          details: error.details,
          hint: error.hint,
        });
      } else {
        console.info("[preview-debug] RPC completed", {
          returnedRows: consumed?.length ?? 0,
        });
      }
      if (!error && consumed?.length) {
        const { data: previewStore } = await admin.from("stores").select(fields).eq("id",consumed[0].store_id).maybeSingle();
        if (previewStore) {
          const { data: products } = await admin.from("products").select("id,name,description,price,image_url,category,is_available").eq("store_id",previewStore.id).eq("is_available",true).order("sort_order");
          return <Storefront store={previewStore} products={products ?? []} isPreview previewVisitsLeft={Math.max(0,10-consumed[0].visit_count)}/>;
        }
      }
    } catch (error) {
      console.error("[preview-debug] unexpected preview failure", {
        message: error instanceof Error ? error.message : "Unknown error",
      });
      // Fail closed: never expose an unpaid preview if its server-side limit cannot be checked.
    }
    return <main className="container flex min-h-screen max-w-xl flex-col items-center justify-center py-20 text-center"><h1 className="text-2xl font-black">انتهت صلاحية المعاينة</h1><p className="mt-3 leading-8 text-[#718078]">تم استخدام عدد الزيارات المسموح به لهذا الرابط، أو أن الرابط غير صالح. اطلب من صاحب المتجر إنشاء رابط معاينة جديد.</p><a href="/" className="btn btn-primary mt-6">العودة إلى متجري</a></main>;
  }

  // Keep the private, signed-in owner preview available without consuming shared visits.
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