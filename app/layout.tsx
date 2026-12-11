import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Tera",
  description: "Pembukuan UMKM yang laporannya bisa dibuktikan keasliannya.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={montserrat.variable}>
      <body>{children}</body>
    </html>
  );
}
