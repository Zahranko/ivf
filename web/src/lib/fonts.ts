import { Cairo } from "next/font/google";

// Cairo throughout, Arabic and Latin alike. Headings use it too:
// tokens.css points --font-display at the same family.
export const cairo = Cairo({ subsets: ["arabic", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-body", display: "swap" });
