"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { ArrowRight, Check, Clock3, RefreshCw, ShieldCheck, Star, X } from "lucide-react";

type Feedback = {
  id: string;
  display_name: string;
  rating: number;
  message: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
};

export default function FeedbackAdminPage() {
  const [rows, setRows] = useState<Feedback[]>([]);
  const [filter, setFilter] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setNotice("");
    try {
      const { data: { session } } = await createClient().auth.getSession();
      if (!session) {
        setNotice("سجّل الدخول بحساب الإدارة أولًا.");
        setRows([]);
        return;
      }
      const response = await fetch("/api/admin/feedback", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر تحميل الآراء.");
      setRows(result.feedback || []);
    } catch (error: any) {
      setNotice(error.message || "حدث خطأ أثناء تحميل الآراء.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function updateStatus(id: string, status: Feedback["status"]) {
    setBusyId(id);
    setNotice("");
    try {
      const response = await fetch("/api/admin/feedback", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذر تحديث الرأي.");
      setRows(current => current.map(row => row.id === id ? { ...row, status } : row));
      setNotice(status === "approved" ? "تمت الموافقة على الرأي ونشره." : status === "rejected" ? "تم رفض الرأي." : "أُعيد الرأي إلى قائمة الانتظار.");
    } catch (error: any) {
      setNotice(error.message || "حدث خطأ أثناء تحديث الرأي.");
    } finally {
      setBusyId("");
    }
  }

  const visible = rows.filter(row => filter === "all" || row.status === filter);
  const counts = {
    pending: rows.filter(row => row.status === "pending").length,
    approved: rows.filter(row => row.status === "approved").length,
    rejected: rows.filter(row => row.status === "rejected").length
  };

  return <main className="min-h-screen bg-[#f7f8f5] pb-16">
    <header className="border-b border-[#e5eae2] bg-white">
      <div className="container flex items-center justify-between py-5">
        <Link href="/" className="text-xl font-black">مَتجري <span className="text-sm font-normal text-[#7b877e]">/ إدارة الآراء</span></Link>
        <Link href="/dashboard" className="btn btn-light text-sm"><ArrowRight size={16}/> لوحة التحكم</Link>
      </div>
    </header>
    <div className="container max-w-5xl py-9">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-sm font-bold text-[#719b59]">إدارة المنصة</p><h1 className="mt-2 text-3xl font-black">مراجعة آراء المستخدمين</h1><p className="mt-2 text-sm text-[#718078]">وافق على الآراء المناسبة لنشرها أو ارفضها.</p></div>
        <button onClick={load} disabled={loading} className="btn btn-light text-sm"><RefreshCw size={16}/> تحديث القائمة</button>
      </div>
      {notice && <p role="status" className="mt-5 rounded-xl border border-[#dce8d6] bg-white p-4 text-sm">{notice}</p>}
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="surface p-4"><div className="flex items-center gap-2 text-sm text-[#718078]"><Clock3 size={16}/> قيد المراجعة</div><b className="mt-2 block text-2xl">{counts.pending}</b></div>
        <div className="surface p-4"><div className="flex items-center gap-2 text-sm text-[#718078]"><Check size={16}/> منشورة</div><b className="mt-2 block text-2xl">{counts.approved}</b></div>
        <div className="surface p-4"><div className="flex items-center gap-2 text-sm text-[#718078]"><X size={16}/> مرفوضة</div><b className="mt-2 block text-2xl">{counts.rejected}</b></div>
      </div>
      <div className="mt-6 flex flex-wrap gap-2">
        {([{key:"pending",label:"بانتظار الموافقة"},{key:"approved",label:"منشورة"},{key:"rejected",label:"مرفوضة"},{key:"all",label:"الكل"}] as const).map(item =>
          <button key={item.key} onClick={() => setFilter(item.key)} className={`rounded-xl px-4 py-2 text-sm font-bold ${filter === item.key ? "bg-[#14231f] text-white" : "border border-[#dfe6dc] bg-white text-[#536057]"}`}>{item.label}</button>
        )}
      </div>
      <section className="mt-5 space-y-3">
        {loading ? <div className="surface p-8 text-center text-sm text-[#718078]">جارٍ تحميل الآراء…</div> :
        visible.length === 0 ? <div className="surface p-8 text-center text-sm text-[#718078]">لا توجد آراء في هذه القائمة.</div> :
        visible.map(row => <article key={row.id} className="surface p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><div className="font-black">{row.display_name || "مستخدم متجري"}</div><div className="mt-1 text-xs text-[#8a958b]">{new Date(row.created_at).toLocaleString("ar-EG")}</div></div>
            <div className="flex items-center gap-2"><span className="flex text-[#e5a52d]" aria-label={`${row.rating} من 5 نجوم`}>{[1,2,3,4,5].map(n=><Star key={n} size={15} fill={n<=row.rating?"currentColor":"none"}/>)}</span><span className="rounded-full bg-[#f1f4ef] px-3 py-1 text-xs">{row.status === "pending" ? "بانتظار الموافقة" : row.status === "approved" ? "منشور" : "مرفوض"}</span></div>
          </div>
          <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-[#536057]">{row.message}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {row.status !== "approved" && <button disabled={busyId === row.id} onClick={() => updateStatus(row.id,"approved")} className="btn btn-primary text-sm"><Check size={16}/> موافقة ونشر</button>}
            {row.status !== "rejected" && <button disabled={busyId === row.id} onClick={() => updateStatus(row.id,"rejected")} className="btn btn-light text-sm"><X size={16}/> رفض</button>}
            {row.status !== "pending" && <button disabled={busyId === row.id} onClick={() => updateStatus(row.id,"pending")} className="btn btn-light text-sm">إعادة للمراجعة</button>}
          </div>
        </article>)}
      </section>
      <p className="mt-6 text-xs leading-6 text-[#849087]"><ShieldCheck size={14} className="mr-1 inline"/> الصفحة محمية من الخادم؛ لا يمكن إدارة الآراء إلا بالبريد المحدد في إعدادات الإدارة.</p>
    </div>
  </main>;
}
