"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ArrowRight, MessageSquareText, Send, Star } from "lucide-react";

type Feedback = {
  id: string;
  display_name: string;
  rating: number;
  message: string;
  created_at: string;
};

export default function FeedbackPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [rows, setRows] = useState<Feedback[]>([]);
  const [rating, setRating] = useState(5);
  const [displayName, setDisplayName] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [existing, setExisting] = useState(false);

  async function load() {
    const { data: auth } = await supabase.auth.getUser();
    setUser(auth.user);
    const [{ data: publicRows, error: publicError }, { data: own }] = await Promise.all([
      supabase.from("public_platform_feedback").select("id,display_name,rating,message,created_at").order("created_at", { ascending: false }).limit(50),
      auth.user
        ? supabase.from("platform_feedback").select("id,display_name,rating,message").eq("user_id", auth.user.id).maybeSingle()
        : Promise.resolve({ data: null })
    ]);
    if (!publicError) setRows(publicRows || []);
    if (own) {
      setExisting(true);
      setRating(own.rating);
      setDisplayName(own.display_name);
      setMessage(own.message);
    }
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!user) { router.push("/dashboard"); return; }
    if (message.trim().length < 10 || message.trim().length > 1000) {
      setNotice("اكتب رأيًا من 10 إلى 1000 حرف.");
      return;
    }
    setSaving(true);
    setNotice("");
    const payload = {
      user_id: user.id,
      display_name: displayName.trim().slice(0, 40) || "مستخدم متجري",
      rating,
      message: message.trim(),
      status: "pending"
    };
    const result = existing
      ? await supabase.from("platform_feedback").update({ display_name: payload.display_name, rating, message: payload.message, status: "pending" }).eq("user_id", user.id)
      : await supabase.from("platform_feedback").insert(payload);
    if (result.error) {
      setNotice("تعذر إرسال رأيك. تأكد أنك سجلت الدخول وأنك نفذت ملف إعدادات الآراء في Supabase.");
    } else {
      setExisting(true);
      setNotice("وصلنا رأيك! هيظهر بعد مراجعته من الإدارة.");
    }
    setSaving(false);
  }

  return <main className="min-h-screen bg-[#f7f8f5] pb-16">
    <header className="border-b border-[#e5eae2] bg-white">
      <div className="container flex items-center justify-between py-5">
        <Link href="/" className="font-black text-xl">مَتجري</Link>
        <Link href="/" className="btn btn-light text-sm"><ArrowRight size={16}/> الرئيسية</Link>
      </div>
    </header>
    <div className="container max-w-4xl py-10">
      <div className="text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#eaf1e5] text-[#55714b]"><MessageSquareText size={26}/></span>
        <p className="mt-5 text-sm font-bold text-[#719b59]">صوتك يطوّر متجري</p>
        <h1 className="mt-2 text-3xl font-black">آراء المستخدمين</h1>
        <p className="mt-3 text-[#718078]">شاركنا تجربتك أو اقتراحك، ورأيك هيساعدنا نحسّن المنصة.</p>
      </div>

      <section className="surface mt-8 p-6 md:p-8">
        <h2 className="text-xl font-black">{existing ? "تعديل رأيك" : "اكتب رأيك في متجري"}</h2>
        {loading ? <p className="mt-5 text-sm text-[#718078]">جارٍ التحميل…</p> : !user ? <div className="mt-5 rounded-2xl bg-[#f5f7f2] p-5">
          <p className="text-sm text-[#66746c]">سجّل الدخول أولًا علشان نقدر نستقبل رأيك ونمنع التقييمات المكررة.</p>
          <Link href="/dashboard" className="btn btn-primary mt-4">تسجيل الدخول</Link>
        </div> : <form onSubmit={submit} className="mt-5 space-y-5">
          <label className="block text-sm font-bold">الاسم الظاهر (اختياري)
            <input value={displayName} onChange={e=>setDisplayName(e.target.value)} maxLength={40} placeholder="مستخدم متجري" className="mt-2 w-full rounded-xl border border-[#dfe6dc] bg-white px-4 py-3 outline-none focus:border-[#719b59]"/>
          </label>
          <div><p className="text-sm font-bold">تقييمك للمنصة</p><div className="mt-2 flex items-center gap-2" dir="ltr">{[1,2,3,4,5].map(n=><button key={n} type="button" aria-label={`تقييم ${n} من 5`} onClick={()=>setRating(n)} className={`rounded-lg p-1 ${n<=rating?"text-[#e5a52d]":"text-[#cbd2c8]"}`}><Star size={29} fill={n<=rating?"currentColor":"none"}/></button>)}</div></div>
          <label className="block text-sm font-bold">رأيك أو اقتراحك
            <textarea value={message} onChange={e=>setMessage(e.target.value)} minLength={10} maxLength={1000} required rows={5} placeholder="إيه أكتر حاجة عجبتك؟ وإيه اللي تتمنى نطوره؟" className="mt-2 w-full resize-y rounded-xl border border-[#dfe6dc] bg-white px-4 py-3 leading-7 outline-none focus:border-[#719b59]"/>
            <span className="mt-1 block text-left text-xs text-[#849087]">{message.length}/1000</span>
          </label>
          <button disabled={saving} className="btn btn-primary"><Send size={16}/>{saving?"جارٍ الإرسال…":"إرسال الرأي"}</button>
        </form>}
        {notice && <p role="status" className="mt-4 rounded-xl bg-[#f1f6ed] p-4 text-sm">{notice}</p>}
        <p className="mt-4 text-xs leading-6 text-[#849087]">الآراء لا تظهر للعامة إلا بعد مراجعتها. لا تكتب بيانات شخصية أو معلومات حساسة.</p>
      </section>

      <section className="mt-10">
        <div className="flex items-end justify-between gap-3"><div><p className="text-sm font-bold text-[#719b59]">تجارب حقيقية</p><h2 className="mt-1 text-2xl font-black">آراء منشورة</h2></div><span className="text-xs text-[#849087]">{rows.length} رأي</span></div>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {rows.length ? rows.map(row=><article key={row.id} className="surface p-5"><div className="flex items-center justify-between gap-3"><strong>{row.display_name}</strong><span className="flex text-[#e5a52d]" aria-label={`${row.rating} من 5 نجوم`}>{[1,2,3,4,5].map(n=><Star key={n} size={15} fill={n<=row.rating?"currentColor":"none"}/>)}</span></div><p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-[#66746c]">{row.message}</p><p className="mt-3 text-xs text-[#9aa39a]">{new Date(row.created_at).toLocaleDateString("ar-EG")}</p></article>) : <div className="surface p-6 text-sm text-[#718078] md:col-span-2">لسه مفيش آراء منشورة. كن أول من يشارك تجربته.</div>}
        </div>
      </section>
    </div>
  </main>;
}
