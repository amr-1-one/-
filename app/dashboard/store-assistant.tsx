"use client";

import { useState } from "react";
import { Bot, Sparkles, WandSparkles, Check, X, RotateCcw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Store = { id: string; name: string; description: string; primary_color: string; whatsapp: string; opening_hours: string; delivery_areas: string[]; };
type Product = { id: string; name: string; description: string; price: number; category: string; is_available: boolean; };
type Change = { type: "store_update" | "product_update" | "product_create" | "product_delete" | "product_reorder"; id?: string; ids?: string[]; values?: Record<string, unknown>; };
export default function StoreAssistant({ store, products, onApplied }: { store: Store; products: Product[]; onApplied: () => void }) {
  const [message,setMessage]=useState("");
  const [reply,setReply]=useState("");
  const [changes,setChanges]=useState<Change[]>([]);
  const [alternatives,setAlternatives]=useState<string[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [applied,setApplied]=useState(false);
  async function ask() {
    if (!message.trim() || busy) return;
    setBusy(true); setError(""); setReply(""); setChanges([]); setAlternatives([]); setApplied(false);
    try {
      const response=await fetch("/api/ai/store-assistant",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({store_id:store.id,message:message.trim()})});
      const data=await response.json();
      if(!response.ok) throw new Error(data.error||"تعذر تشغيل المساعد.");
      setReply(data.reply||"");setChanges(Array.isArray(data.changes)?data.changes:[]);setAlternatives(Array.isArray(data.alternatives)?data.alternatives:[]);
    } catch(e:any) { setError(e.message||"حدث خطأ غير متوقع."); }
    finally { setBusy(false); }
  }
  async function apply() {
    if (!changes.length || busy) return;
    const destructive=changes.some(c=>c.type==="product_delete");
    if(destructive && !window.confirm("الخطة تتضمن حذف منتج. هل أنت متأكد من تنفيذ الحذف؟")) return;
    if(!window.confirm("هل تريد تطبيق التعديلات المقترحة على متجرك الآن؟")) return;
    setBusy(true);setError("");
    const supabase=createClient();
    try {
      for(const change of changes) {
        if(change.type==="store_update") {
          const values = change.values;
          if (!values) throw new Error("بيانات تعديل المتجر غير مكتملة.");
          const {data,error}=await supabase.from("stores").update(values).eq("id",store.id).select("id").maybeSingle();
          if(error) throw error;
          if(!data) throw new Error("لم يتم تعديل المتجر. قد تمنع صلاحيات Supabase التعديل أو أن المتجر غير متاح لحسابك.");
        } else if(change.type==="product_update" && change.id) {
          const values = change.values;
          if (!values) throw new Error("بيانات تعديل المنتج غير مكتملة.");
          const {data,error}=await supabase.from("products").update(values).eq("id",change.id).eq("store_id",store.id).select("id").maybeSingle();
          if(error) throw error;
          if(!data) throw new Error("لم يتم تعديل المنتج. تحقق من ملكية المتجر وصلاحيات Supabase.");
        } else if(change.type==="product_create") {
          const values=change.values||{};
          const {data,error}=await supabase.from("products").insert({store_id:store.id,name:values.name,description:values.description,price:values.price,category:values.category,is_available:values.is_available}).select("id").single();
          if(error) throw error;
          if(!data) throw new Error("لم يتم إنشاء المنتج.");
        } else if(change.type==="product_delete" && change.id) {
          const {data,error}=await supabase.from("products").delete().eq("id",change.id).eq("store_id",store.id).select("id").maybeSingle();
          if(error) throw error;
          if(!data) throw new Error("لم يتم حذف المنتج؛ لم يتم العثور عليه أو لا توجد صلاحية.");
        } else if(change.type==="product_reorder" && change.ids) {
          for(let index=0;index<change.ids.length;index++) {
            const {data,error}=await supabase.from("products").update({sort_order:index}).eq("id",change.ids[index]).eq("store_id",store.id).select("id").maybeSingle();
            if(error) throw error;
            if(!data) throw new Error("تعذر حفظ ترتيب أحد المنتجات؛ تحقق من صلاحيات Supabase.");
          }
        }
      }
      setApplied(true);setChanges([]);onApplied();
    } catch(e:any) { setError(e.message||"تعذر تطبيق بعض التغييرات. راجع المتجر قبل إعادة المحاولة."); }
    finally { setBusy(false); }
  }
  return <section className="surface mt-7 p-6">
    <div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#edf5e9] text-[#42683a]"><Bot size={23}/></div><div className="min-w-0 flex-1"><h2 className="text-xl font-black">مساعد مَتجري الذكي</h2><p className="mt-1 text-xs text-[#718078]">اطلب تعديل إعدادات متجرك أو إدارة منتجاتك باللغة العربية.</p></div><Sparkles className="text-[#719b59]" size={20}/></div>
    <div className="mt-4 flex flex-wrap gap-2">{["غيّر اللون الأساسي إلى أخضر غامق","اكتب وصفًا احترافيًا لمتجري","رتّب المنتجات حسب الفئة","اقترح تحسينات على بيانات المتجر"].map(item=><button key={item} type="button" onClick={()=>setMessage(item)} className="rounded-full border border-[#e1e7df] px-3 py-2 text-xs text-[#56645a] hover:bg-[#f3f6f1]">{item}</button>)}</div>
    <textarea className="field mt-4" rows={3} maxLength={2000} placeholder="مثال: غيّر لون المتجر للأزرق الداكن، وعدّل وصف المنتج الأول..." value={message} onChange={e=>setMessage(e.target.value)}/>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-[#839087]">لن تُطبّق أي تغييرات قبل موافقتك.</span><button type="button" onClick={ask} disabled={busy||!message.trim()} className="btn btn-primary">{busy?"جارٍ التفكير...":<><WandSparkles size={16}/> حلّل طلبي</>}</button></div>
    {error&&<p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {reply&&<div className="mt-4 rounded-2xl bg-[#f1f5ee] p-4"><p className="text-sm leading-7">{reply}</p>{alternatives.length>0&&<div className="mt-3"><b className="text-xs">بدائل مقترحة</b><ul className="mt-2 list-disc space-y-1 pr-5 text-sm">{alternatives.map((a,i)=><li key={i}>{a}</li>)}</ul></div>}</div>}
    {changes.length>0&&<div className="mt-4 rounded-2xl border border-[#e3e9df] p-4"><div className="flex items-center justify-between gap-2"><b className="text-sm">التعديلات المقترحة ({changes.length})</b><button type="button" onClick={()=>{setChanges([]);setReply("");}} className="text-xs text-[#77847b]"><X size={15} className="inline"/> إلغاء الخطة</button></div><ul className="mt-3 space-y-2 text-sm">{changes.map((c,i)=><li key={i} className="rounded-lg bg-[#f7f8f5] p-3">{c.type==="store_update"?"تحديث إعدادات المتجر":c.type==="product_update"?"تعديل منتج":c.type==="product_create"?"إضافة منتج":c.type==="product_delete"?"حذف منتج":"إعادة ترتيب المنتجات"}{c.values&&<pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-xs text-[#647168]">{JSON.stringify(c.values,null,2)}</pre>}</li>)}</ul><button type="button" onClick={apply} disabled={busy} className="btn btn-primary mt-4 w-full"><Check size={16}/> موافق، طبّق التعديلات</button></div>}
    {applied&&<p className="mt-3 rounded-xl bg-[#edf5e9] p-3 text-sm text-[#42683a]"><Check size={15} className="ml-1 inline"/> تم إرسال التغييرات للحفظ. جارٍ تحديث لوحة التحكم.</p>}
  </section>;
}
