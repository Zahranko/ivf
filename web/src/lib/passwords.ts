"use client";

// A password staff can read out or paste: no look-alike characters, always
// letters and digits (the API's rule), 10 characters.
const LETTERS = "abcdefghjkmnpqrstuvwxyz";
const DIGITS = "23456789";

export function generatePassword(): string {
  const pick = (set: string) => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length];
  const chars = [pick(LETTERS), pick(LETTERS), pick(LETTERS), pick(LETTERS), pick(LETTERS), pick(LETTERS), pick(DIGITS), pick(DIGITS), pick(DIGITS), pick(DIGITS)];
  return chars.join("");
}

export function loginMessage(origin: string, phone: string, password: string): string {
  return [
    "مرحباً بكم في وحدة أطفال الأنابيب – مستشفى الأمل.",
    "لتقديم طلبكم، ادخلوا إلى الرابط التالي من هاتفكم:",
    `${origin}/login`,
    "",
    `رقم الهاتف: ${phone}`,
    `كلمة المرور: ${password}`,
    "",
    "سيصلكم رمز تحقق على واتساب عند تسجيل الدخول. يرتبط الحساب بأول هاتف تدخلون منه، فاستخدموا نفس الهاتف دائماً.",
  ].join("\n");
}
