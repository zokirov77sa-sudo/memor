/**
 * Oqim bilan kelayotgan, hali tugamagan JSON'ni o'qiladigan holatga keltiradi:
 * oxirgi to'liq qiymatgacha kesadi va ochiq qavslarni yopadi.
 */
export function parsePartial<T = unknown>(src: string): T | null {
  const stack: string[] = [];
  let inStr = false, esc = false, lastSafe = -1;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{" || ch === "[") stack.push(ch === "{" ? "}" : "]");
    else if (ch === "}" || ch === "]") { stack.pop(); lastSafe = i; }
    else if (ch === ",") lastSafe = i - 1;
  }
  if (lastSafe < 0) return null;
  let cut = src.slice(0, lastSafe + 1);
  // qayta hisoblash: kesilgan qismdagi ochiq qavslar
  const st: string[] = [];
  inStr = false; esc = false;
  for (const ch of cut) {
    if (inStr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === "{" || ch === "[") st.push(ch === "{" ? "}" : "]");
    else if (ch === "}" || ch === "]") st.pop();
  }
  cut = cut.replace(/[,:]\s*$/, "");
  // "key": qiymatsiz qolgan bo'lsa olib tashlash
  cut = cut.replace(/,\s*"[^"]*"\s*$/, "");
  try { return JSON.parse(cut + st.reverse().join("")) as T; } catch { return null; }
}
