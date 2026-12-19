import type { Agent, Blueprint, RecordRow, SystemDoc, FeedItem } from "./dna";
import type { BotAction } from "./engine";

export const rid = () => Math.random().toString(36).slice(2, 10);

export function toSlug(name: string) {
  return (
    name.toLowerCase()
      .replace(/[ʻʼ'`‘’"]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 28) || "tizim"
  );
}

/** Namuna ma'lumotlardan yozuvlar yaratadi, sanalarni "bugun"ga nisbatan tirik qiladi. */
export function sampleToRecords(dna: Blueprint): RecordRow[] {
  const now = Date.now();
  const out: RecordRow[] = [];
  for (const s of dna.sample) {
    s.rows.forEach((row, i) => {
      const values: Record<string, string> = {};
      for (const c of row.cells) values[c.f] = c.v;
      const t = now - (s.rows.length - i) * 3600_000 * 7;
      out.push({ id: rid(), entity: s.entity, values, createdAt: t, updatedAt: t });
    });
  }
  return out;
}

export function titleOf(dna: Blueprint, r: RecordRow) {
  const e = dna.entities.find((x) => x.id === r.entity);
  return (e && r.values[e.titleField]) || "Yozuv";
}

export function feed(doc: SystemDoc, text: string, source: FeedItem["source"]) {
  doc.feed.unshift({ id: rid(), at: Date.now(), text, source });
  doc.feed = doc.feed.slice(0, 60);
}

/** Bot tushungan amalni tizimga qo'llaydi. */
export function applyBotAction(doc: SystemDoc, a: BotAction, who: string): RecordRow | null {
  const e = doc.dna.entities.find((x) => x.id === a.entity);
  if (!e || (a.action !== "create" && a.action !== "update")) return null;
  const valid = a.cells.filter((c) => e.fields.some((f) => f.id === c.f));
  if (a.action === "create") {
    const values: Record<string, string> = {};
    for (const c of valid) values[c.f] = c.v;
    const r: RecordRow = { id: rid(), entity: e.id, values, createdAt: Date.now(), updatedAt: Date.now() };
    doc.records.push(r);
    feed(doc, `${who}: yangi ${e.singular.toLowerCase()} — ${values[e.titleField] || ""}`, "bot");
    return r;
  }
  const needle = a.recordTitle.toLowerCase();
  const candidates = doc.records.filter((r) => r.entity === e.id);
  const r =
    candidates.find((x) => (x.values[e.titleField] || "").toLowerCase() === needle) ||
    candidates.find((x) => (x.values[e.titleField] || "").toLowerCase().includes(needle)) ||
    candidates.find((x) => needle.includes((x.values[e.titleField] || "").toLowerCase().split(" ")[0]));
  if (!r) return null;
  for (const c of valid) r.values[c.f] = c.v;
  r.updatedAt = Date.now();
  feed(doc, `${who}: ${r.values[e.titleField]} — ${valid.map((c) => e.fields.find((f) => f.id === c.f)?.label + ": " + c.v).join(", ")}`, "bot");
  return r;
}

/** Tizimning AI xodimlari: DNK ichida yoki keyin ishga olingan. */
export const teamOf = (doc: SystemDoc): Agent[] => (doc.dna.team?.length ? doc.dna.team : doc.agents?.team) || [];
