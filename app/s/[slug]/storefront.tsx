"use client";
import { useEffect, useMemo, useState } from "react";
import { MessageCircle, Plus, Minus, ShoppingBag, Package } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
type Store = {id:string;name:string;slug:string;description:string;logo_url:string|null;primary_color:string;whatsapp:string;opening_hours:string;delivery_areas:string[]};
type Product = {id:string;name:string;description:string;price:number;image_url:string|null;category:string;is_available:boolean};
export default function Storefront({store,products,isPreview=false,previewVisitsLeft}:{store:Store;products:Product[];isPreview?:boolean;previewVisitsLeft?:number}) {
  const supabase=useMemo(()=>createClient(),[]);
  const [category,setCategory]=useState("الكل");
  const [cart,setCart]=useState<Record<string,number>>({});
  const categories=useMemo(()=>["الكل",...Array.from(new Set(products.map(p=>p.category)))],[products]);
  const shown=category==="الكل"?products:products.filter(p=>p.category===category);
  const total=products.reduce((sum,p)=>sum+(cart[p.id]||0)*Number(p.price),0);
  const count=Object.values(cart).reduce((a,b)=>a+b,0);
  useEffect(()=>{if(isPreview)return;const params=new URLSearchParams(window.location.search);const source=(params.get("ref")||params.get("utm_source")||"direct").slice(0,80);void supabase.rpc("track_store_event",{p_slug:store.slug,p_event_type:"visit",p_source:source});},[isPreview,store.slug,supabase]);
  function change(id:string,delta:number){setCart(prev=>{const next={...prev,[id]:Math.max(0,(prev[id]||0)+delta)};if(!next[id])delete next[id];return next;});}
  function buildWhatsAppMessage(){
    const lines=products.filter(p=>(cart[p.id]||0)>0).map(p=>`• ${p.name} × ${cart[p.id]} = ${(Number(p.price)*cart[p.id]).toFixed(2)} ج.م`);
    if(!lines.length)return "";
    return [`مرحباً، أريد طلبًا من ${store.name}:`,"",...lines,"",`الإجمالي: ${total.toFixed(2)} ج.م`,"","الاسم:","العنوان / منطقة التوصيل:","ملاحظات:"].join("\n");
  }
  function sendOrder(){const phone=store.whatsapp.replace(/\D/g,"");if(!phone){alert("رقم واتساب المتجر غير مضاف بعد.");return;}const msg=buildWhatsAppMessage();if(msg)window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`,"_blank","noopener,noreferrer");}
  return <main className="min-h-screen bg-[#f6f7f3] pb-28" style={{"--store-color":store.primary_color} as React.CSSProperties}>
    <header className="border-b border-[#e9eee6] bg-white"><div className="container flex items-center justify-between gap-4 py-5"><div className="flex min-w-0 items-center gap-4">{store.logo_url?<img src={store.logo_url} alt="" className="h-14 w-14 rounded-2xl object-cover"/>:<div className="grid h-14 w-14 place-items-center rounded-2xl bg-[#f0f1ee] text-[#343831]"><ShoppingBag size={25} strokeWidth={1.6}/></div>}<div><h1 className="text-2xl font-black">{store.name}</h1><p className="mt-1 text-sm text-[#758279]">{store.description}</p></div></div><button onClick={shareStore} className="btn btn-light shrink-0 text-sm">مشاركة المتجر</button></div></header>
    <section className="container py-8"><div className="flex flex-wrap gap-2">{categories.map(c=><button key={c} onClick={()=>setCategory(c)} className={`rounded-full px-4 py-2 text-sm font-bold ${category===c?"bg-ink text-white":"border border-[#e1e7df] bg-white text-[#627067]"}`}>{c}</button>)}</div>
      {shown.length===0?<div className="py-20 text-center text-[#718078]">لا توجد منتجات في هذا القسم.</div>:<div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">{shown.map(p=><article key={p.id} className="overflow-hidden rounded-2xl border border-[#e8ede5] bg-white">{p.image_url?<img src={p.image_url} alt={p.name} className="aspect-square w-full object-cover"/>:<div className="grid aspect-square place-items-center bg-[#f1f2ef] text-[#454a42]"><Package size={38} strokeWidth={1.45}/></div>}<div className="p-3"><div className="font-bold">{p.name}</div><p className="mt-1 min-h-8 text-xs leading-5 text-[#7a867e]">{p.description}</p><div className="mt-2 flex items-center justify-between gap-2"><b>{Number(p.price).toFixed(2)} ج.م</b>{cart[p.id]?<div className="flex items-center gap-2"><button onClick={()=>change(p.id,-1)} className="rounded-lg bg-[#eff3ed] p-1.5"><Minus size={14}/></button><b>{cart[p.id]}</b><button onClick={()=>change(p.id,1)} className="rounded-lg bg-[#eff3ed] p-1.5"><Plus size={14}/></button></div>:<button onClick={()=>change(p.id,1)} className="rounded-lg bg-ink p-2 text-white"><Plus size={16}/></button>}</div></div></article>)}</div>}</section>
    <footer className="container mt-8 text-center text-xs leading-6 text-[#7a867e]">{store.opening_hours&&<p>مواعيد العمل: {store.opening_hours}</p>}{store.delivery_areas?.length>0&&<p>التوصيل إلى: {store.delivery_areas.join("، ")}</p>}</footer>
    {count>0&&<div className="fixed inset-x-0 bottom-0 border-t border-[#e5eae2] bg-white/95 p-3 backdrop-blur"><div className="container flex items-center justify-between gap-3"><div><div className="text-xs text-[#7a867e]">{count} منتج في السلة</div><b>{total.toFixed(2)} ج.م</b></div><button onClick={sendOrder} className="btn btn-primary"><MessageCircle size={17}/> إرسال الطلب على واتساب</button></div></div>}
  </main>;
}