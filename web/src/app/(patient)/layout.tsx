import type { Metadata, Viewport } from "next";
import { body, display } from "@/lib/fonts";
import "@/styles/tokens.css";
import "@/styles/patient.css";

export const metadata: Metadata = {
  title: "أطفال الأنابيب | مستشفى الأمل",
  description: "بوابة مرضى وحدة أطفال الأنابيب في مستشفى الأمل",
  icons: { icon: "/logo.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f6f9fb",
};

// The patient side is its own root layout: Arabic, right to left, built for
// a phone held in one hand.
export default function PatientRoot({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={`${display.variable} ${body.variable}`}>
      <body className="p-body">{children}</body>
    </html>
  );
}
