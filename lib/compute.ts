import type { Blueprint, Kpi, RecordRow, Entity } from "./dna";

export function kpiValue(k: Kpi, records: RecordRow[]) {
  let rows = records.filter((r) => r.entity === k.entity);
  if (k.filterField && k.filterValue) rows = rows.filter((r) => (r.values[k.filterField] || "").toLowerCase() === k.filterValue.toLowerCase());
  if (k.op === "count") return rows.length;
  const nums = rows.map((r) => Number(r.values[k.field])).filter((n) => Number.isFinite(n));
  const sum = nums.reduce((a, b) => a + b, 0);
  return k.op === "sum" ? sum : nums.length ? sum / nums.length : 0;
}

export function deadlineField(e: Entity) {
  const dates = e.fields.filter((f) => f.type === "date");
  return dates.find((f) => /muddat|topshir|yetkaz|qaytar|deadline|tugash/i.test(f.label + f.id)) || null;
}

/** Muddati o'tgan, yakunlanmagan yozuvlar. */
export function overdue(dna: Blueprint, records: RecordRow[]) {
  const today = new Date(new Date().toISOString().slice(0, 10)).getTime();
  const out: { r: RecordRow; e: Entity; days: number }[] = [];
  for (const w of dna.workflows) {
    const e = dna.entities.find((x) => x.id === w.entity);
    if (!e) continue;
    const df = deadlineField(e);
    if (!df) continue;
    const last = w.steps[w.steps.length - 1]?.label;
    for (const r of records.filter((x) => x.entity === e.id)) {
      const d = new Date(r.values[df.id]).getTime();
      if (!isNaN(d) && d < today && r.values[w.field] !== last) out.push({ r, e, days: Math.round((today - d) / 86400000) });
    }
  }
  return out.sort((a, b) => b.days - a.days);
}
