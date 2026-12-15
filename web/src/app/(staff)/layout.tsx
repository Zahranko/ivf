import type { Metadata } from "next";
import { cairo } from "@/lib/fonts";
import "@/styles/tokens.css";
import "@/styles/staff.css";

export const metadata: Metadata = {
  title: { default: "IVF Console", template: "%s · IVF Console" },
  icons: { icon: "/logo.png" },
  robots: { index: false, follow: false },
};

// The staff console is its own root layout: English, left to right.
export default function StaffRoot({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={cairo.variable}>
      <body className="s-body">{children}</body>
    </html>
  );
}
