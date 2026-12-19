export const nf = new Intl.NumberFormat("ru-RU");

export function money(v: number | string, compact = false) {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return "—";
  if (compact) {
    const a = Math.abs(n);
    if (a >= 1e9) return `${trim(n / 1e9)} mlrd`;
    if (a >= 1e6) return `${trim(n / 1e6)} mln`;
    if (a >= 1e4) return `${trim(n / 1e3)} ming`;
  }
  return `${nf.format(Math.round(n))} so'm`;
}
const trim = (x: number) => (Math.round(x * 10) / 10).toString().replace(".", ",");

export function dateUz(v: string) {
  const d = new Date(v);
  if (isNaN(+d)) return v;
  const m = ["yan", "fev", "mar", "apr", "may", "iyun", "iyul", "avg", "sen", "okt", "noy", "dek"];
  return `${d.getDate()}-${m[d.getMonth()]}`;
}

export function ago(t: number) {
  const s = Math.max(1, Math.round((Date.now() - t) / 1000));
  if (s < 60) return "hozirgina";
  if (s < 3600) return `${Math.round(s / 60)} daq oldin`;
  if (s < 86400) return `${Math.round(s / 3600)} soat oldin`;
  return `${Math.round(s / 86400)} kun oldin`;
}

export function clock(sec: number) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}
