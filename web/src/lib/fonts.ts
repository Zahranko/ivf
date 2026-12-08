import { Readex_Pro, Reem_Kufi } from "next/font/google";

// Display: Reem Kufi, a Kufic face with a real voice in both scripts.
// Body: Readex Pro, built for Arabic and Latin side by side.
export const display = Reem_Kufi({ subsets: ["arabic", "latin"], weight: ["500", "600", "700"], variable: "--font-display", display: "swap" });
export const body = Readex_Pro({ subsets: ["arabic", "latin"], weight: ["300", "400", "500", "600"], variable: "--font-body", display: "swap" });
