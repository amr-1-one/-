"use client";
import Link from "next/link";
import { ArrowRight, MessageCircle, ShieldCheck } from "lucide-react";

export default function PrivacyPage(){
  return <main className="min-h-screen bg-[#f5f3ee] py-10">
    <div className="container max-w-3xl">
      <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold text-[#68776e]"><ArrowRight size={16}/> العودة للرئيسية</Link>
      <article className="surface mt-6 p-6 md:p-10">
        <div className="flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#eff5eb] text-[#64834f]"><ShieldCheck size={24}/></span><div><p className="text-sm font-bold text-[#719b59]">مَتجري</p><h1 className="text-3xl font-black">سياسة الخصوصية</h1></div></div>
        <p className="mt-6 leading-8 text-[#68776e]">نحترم خصوصيتك ونسعى إلى حماية البيانات التي تقدمها عند استخدام منصة متجري.</p>
        <div className="mt-8 space-y-6 text-sm leading-8 text-[#59665d]">
          <section><h2 className="text-lg font-black text-[#252821]">1. البيانات التي نجمعها</h2><p>قد نحتفظ ببيانات الحساب مثل البريد الإلكتروني، وبيانات المتجر التي تدخلها بنفسك مثل الاسم والمنتجات والأسعار ووسائل التواصل.</p></section>
          <section><h2 className="text-lg font-black text-[#252821]">2. كيف نستخدم البيانات</h2><p>نستخدم البيانات لتشغيل حسابك ومتجرك، وعرض المنتجات، وتمكين العملاء من إرسال الطلبات إلى رقم واتساب الذي يحدده صاحب المتجر، وتحسين الخدمة وحمايتها.</p></section>
          <section><h2 className="text-lg font-black text-[#252821]">3. مشاركة البيانات</h2><p>بيانات المتجر والمنتجات المنشورة تكون ظاهرة لزوار المتجر. وعند إرسال طلب عبر واتساب، تنتقل تفاصيل الطلب إلى رقم واتساب الخاص بالمتجر. لا تضع بيانات شخصية لا تحتاج إلى نشرها في وصف المتجر.</p></section>
          <section><h2 className="text-lg font-black text-[#252821]">4. الزيارات والطلبات</h2><p>قد نسجل عدد زيارات المتجر ومصدر الزيارة بصورة إجمالية لتحسين الخدمة، دون تسجيل عنوان IP أو تحديد هوية زائر المتجر من خلال أدوات الإحصاء. وعند بدء طلب عبر المتجر، نسجل المنتجات والكميات والإجمالي ووقت الطلب وحالته لمساعدة صاحب المتجر على المتابعة. الاسم والعنوان وأي تفاصيل شخصية يكتبها العميل في واتساب تُرسل مباشرة إلى صاحب المتجر ولا نخزنها ضمن سجل الطلب داخل متجري.</p></section>\n          <section><h2 className="text-lg font-black text-[#252821]">5. الدفع</h2><p>لا نخزن بيانات البطاقات البنكية على متجري. إذا تم تفعيل الدفع الإلكتروني، تتم معالجته عبر مزود الدفع المعتمد وتطبق سياساته أيضًا.</p></section>
          <section><h2 className="text-lg font-black text-[#252821]">6. حماية البيانات والاحتفاظ بها</h2><p>نستخدم خدمات تقنية لإدارة الحسابات وقاعدة البيانات، ونتخذ إجراءات معقولة لحماية المعلومات. قد نحتفظ بالبيانات ما دام الحساب نشطًا أو بالقدر اللازم لتشغيل الخدمة والامتثال للمتطلبات القانونية.</p></section>
          <section><h2 className="text-lg font-black text-[#252821]">7. حقوقك والتواصل</h2><p>يمكنك طلب المساعدة أو الاستفسار عن بياناتك والتواصل معنا عبر واتساب الدعم. قد نطلب التحقق من ملكية الحساب قبل تنفيذ أي طلب متعلق به.</p></section>
          <section><h2 className="text-lg font-black text-[#252821]">8. تحديث السياسة</h2><p>قد نحدّث هذه السياسة عند تطوير الخدمة، وسننشر النسخة الأحدث على هذه الصفحة.</p></section>
        </div>
        <a href="https://wa.me/201050989683" target="_blank" rel="noreferrer" className="btn btn-primary mt-8"><MessageCircle size={17}/> تواصل مع الدعم</a>
      </article>
      <p className="mt-5 text-center text-xs text-[#879087]">آخر تحديث: 31 ديسمبر 2026</p>
    </div>
  </main>
}