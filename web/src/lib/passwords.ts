"use client";

// A password staff can read out or paste (staff accounts only; patients have
// none): no look-alike characters, always letters and digits (the API's
// rule), 10 characters.
const LETTERS = "abcdefghjkmnpqrstuvwxyz";
const DIGITS = "23456789";

export function generatePassword(): string {
  const pick = (set: string) => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length];
  const chars = [pick(LETTERS), pick(LETTERS), pick(LETTERS), pick(LETTERS), pick(LETTERS), pick(LETTERS), pick(DIGITS), pick(DIGITS), pick(DIGITS), pick(DIGITS)];
  return chars.join("");
}

// What staff paste into WhatsApp for a new patient: the link and the number
// to type. Sign-in is passwordless (a code arrives on WhatsApp).
export function loginMessage(origin: string, phone: string): string {
  return [
    "مرحباً بكم في وحدة أطفال الأنابيب – مستشفى الأمل.",
    "لتقديم طلبكم، افتحوا الرابط التالي من هاتفكم:",
    `${origin}/login`,
    "",
    `أدخلوا رقم هاتفكم ${phone} وسيصلكم رمز دخول على واتساب. لا تحتاجون إلى كلمة مرور.`,
    "",
    "يرتبط الحساب بأول هاتف تدخلون منه، فاستخدموا نفس الهاتف دائماً.",
  ].join("\n");
}
