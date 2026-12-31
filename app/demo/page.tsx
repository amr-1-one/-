import Link from "next/link";
import { ArrowRight, MessageCircle, ShoppingBag, Store, Shirt, Sparkles } from "lucide-react";

const products=[
  {name:"قميص كتان كلاسيك",category:"ملابس",price:520,mark:"👔",tone:"bg-[#e8e2d8]"},
  {name:"حقيبة يومية",category:"إكسسوارات",price:680,mark:"👜",tone:"bg-[#e6e8e3]"},
  {name:"ساعة أنيقة",category:"إكسسوارات",price:950,mark:"⌚",tone:"bg-[#e9e5dc]"},
  {name:"حذاء كاجوال",category:"أحذية",price:790,mark:"👟",tone:"bg-[#e3e6e5]"},
  {name:"تيشيرت قطني",category:"ملابس",price:290,mark:"👕",tone:"bg-[#e9e4df]"},
  {name:"نظارة شمس",category:"إكسسوارات",price:430,mark:"🕶️",tone:"bg-[#e3e5df]"}
];
export default function DemoPage(){
 return <main className="min-h-screen bg-[#f6f7f3] pb-12">
  <div className="bg-[#14231f] px-4 py-3 text-center text-sm font-bold text-white"><Sparkles className="mr-2 inline" size={16}/> ده متجر تجريبي — المنتجات والأسعار للعرض فقط</div>
  <header className="border-b border-[#e9eee6] bg-white"><div className="container flex items-center justify-between gap-3 py-5"><Link href="/" className="flex items-center gap-3 font-black text-xl"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#14231f] text-white"><Store size={22}/></span> رُكن ستور</Link><Link href="/dashboard" className="btn btn-primary text-sm">أنشئ متجرك <ArrowRight size={16}/></Link></div></header>
  <section className="container py-10"><div className="rounded-3xl bg-[#e9eee5] p-7 md:p-12"><p className="text-sm font-bold text-[#64834f]">اختيارات مميزة ليومك</p><h1 className="mt-3 max-w-xl text-3xl font-black leading-relaxed md:text-5xl">تفاصيل بسيطة… تفرق في اختيارك.</h1><p className="mt-4 max-w-lg leading-8 text-[#68776e]">اكتشف مجموعة مختارة من المنتجات بتجربة تسوق سهلة وواضحة.</p><span className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#64834f]"><ShoppingBag size={15}/> توصيل حسب المنطقة</span></div></section>
  <section className="container"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-bold text-[#719b59]">تسوق الآن</p><h2 className="mt-1 text-2xl font-black">منتجات مختارة</h2></div><span className="text-xs text-[#7a867e]">6 منتجات تجريبية</span></div><div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">{products.map(p=><article key={p.name} className="overflow-hidden rounded-2xl border border-[#e8ede5] bg-white"><div className={`grid aspect-square place-items-center text-6xl ${p.tone}`}>{p.mark}</div><div className="p-4"><p className="text-xs text-[#849087]">{p.category}</p><h3 className="mt-1 font-black">{p.name}</h3><div className="mt-3 flex items-center justify-between"><b>{p.price.toLocaleString("ar-EG")} ج.م</b><span className="rounded-lg bg-[#f0f3ed] p-2 text-[#56664f]"><ShoppingBag size={17}/></span></div></div></article>)}</div></section>
  <section className="container mt-8"><div className="rounded-2xl border border-dashed border-[#cbd7c5] bg-white p-6 text-center"><p className="font-bold">أعجبتك تجربة المتجر؟</p><p className="mt-2 text-sm text-[#718078]">أنشئ متجرك الخاص وأضف منتجاتك ورقم واتسابك في دقائق.</p><Link href="/dashboard" className="btn btn-primary mt-4">ابدأ مجانًا <ArrowRight size={16}/></Link></div></section>
  <footer className="container mt-10 flex flex-wrap justify-between gap-3 text-xs text-[#7a867e]"><Link href="/" className="hover:underline">متجري</Link><Link href="/privacy" className="hover:underline">سياسة الخصوصية</Link><a href="https://wa.me/201050989683" target="_blank" rel="noreferrer">الدعم الفني</a></footer>
 </main>;
}