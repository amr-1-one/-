import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "مَتجري | أنشئ متجرك مرة واحدة", description: "متجر إلكتروني باسم محلك، ادفع مرة واحدة فقط وابدأ استقبال طلبات واتساب." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ar" dir="rtl"><body>{children}</body></html>;
}