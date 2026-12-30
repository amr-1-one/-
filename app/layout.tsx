import type { Metadata } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import "./globals.css";

const arabicFont = IBM_Plex_Sans_Arabic({ subsets: ["arabic"], weight: ["400", "500", "600", "700"], variable: "--font-arabic", display: "swap" });
export const metadata: Metadata = { title: "مَتجري | إدارة متجرك ببساطة", description: "أنشئ متجرك الإلكتروني وأدر منتجاتك وطلباتك من مكان واحد." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ar" dir="rtl"><body className={arabicFont.variable}>{children}</body></html>;
}