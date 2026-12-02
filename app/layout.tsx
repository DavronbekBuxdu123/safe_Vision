import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./premium.css";
import ThemeBoot from "@/components/ThemeBoot";
export const metadata: Metadata = {
  title: "SafeVision — Промышленная безопасность",
  description: "Рабочее место специалиста по охране труда",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" translate="no">
      <head><meta name="google" content="notranslate" /></head>
      <body><ThemeBoot/>{children}</body>
    </html>
  );
}
