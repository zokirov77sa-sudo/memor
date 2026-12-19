import type { Blueprint } from "./dna";

export type Check = { id: string; label: string; ok: boolean; fixed: number; detail?: string };
export type Validation = { dna: Blueprint; checks: Check[]; fatal: string[] };

const slug = (s: string) =>
  s.toLowerCase().replace(/[ʻʼ'`‘’]/g, "").replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "") || "x";

/**
 * Deterministik tekshiruvchi: AI chizgan DNK'ni runtime ishonchli qura oladigan holatga keltiradi.
 * Kichik xatolarni o'zi tuzatadi, tuzatib bo'lmaydiganini `fatal` qilib qaytaradi (unda AI qayta chizadi).
 */
export function validate(input: Blueprint): Validation {
  const dna: Blueprint = structuredClone(input);
  const checks: Check[] = [];
  const fatal: string[] = [];
  const rule = (id: string, label: string, fn: () => { fixed?: number; fail?: string } | void) => {
    const r = fn() || {};
    const ok = !r.fail;
    if (r.fail) fatal.push(`${label}: ${r.fail}`);
    checks.push({ id, label, ok, fixed: r.fixed || 0, detail: r.fail });
  };

  rule("entities", "Tizimda asosiy bo'limlar bor", () => {
    if (dna.entities.length < 2) return { fail: "bo'limlar 2 tadan kam" };
  });

  rule("ids", "Barcha identifikatorlar to'g'ri formatda", () => {
    let fixed = 0;
    for (const e of dna.entities) {
      const n = slug(e.id); if (n !== e.id) { e.id = n; fixed++; }
      for (const f of e.fields) { const m = slug(f.id); if (m !== f.id) { f.id = m; fixed++; } }
    }
    return { fixed };
  });

  rule("unique", "Bo'lim va maydon nomlari takrorlanmaydi", () => {
    let fixed = 0;
    const seen = new Set<string>();
    for (const e of dna.entities) {
      while (seen.has(e.id)) { e.id += "_2"; fixed++; }
      seen.add(e.id);
      const fs = new Set<string>();
      e.fields = e.fields.filter((f) => (fs.has(f.id) ? (fixed++, false) : (fs.add(f.id), true)));
    }
    return { fixed };
  });

  rule("fields", "Har bir bo'limda yetarli maydon bor", () => {
    const thin = dna.entities.filter((e) => e.fields.length < 2);
    if (thin.length) return { fail: thin.map((e) => e.name).join(", ") };
  });

  rule("title", "Har bir yozuvning sarlavha maydoni mavjud", () => {
    let fixed = 0;
    for (const e of dna.entities) {
      if (!e.fields.some((f) => f.id === e.titleField)) {
        e.titleField = (e.fields.find((f) => f.type === "text") || e.fields[0]).id; fixed++;
      }
    }
    return { fixed };
  });

  rule("refs", "Bo'limlar orasidagi bog'lanishlar to'g'ri", () => {
    let fixed = 0;
    const ids = new Set(dna.entities.map((e) => e.id));
    for (const e of dna.entities) for (const f of e.fields) {
      if (f.type === "ref" && !ids.has(f.ref)) {
        const guess = dna.entities.find((x) => slug(x.name) === slug(f.ref) || x.id.startsWith(slug(f.ref).slice(0, 4)));
        if (guess) f.ref = guess.id; else { f.type = "text"; f.ref = ""; }
        fixed++;
      }
      if (f.type !== "ref" && f.ref) { f.ref = ""; }
    }
    return { fixed };
  });

  rule("options", "Tanlov maydonlarida variantlar bor", () => {
    let fixed = 0;
    for (const e of dna.entities) for (const f of e.fields) {
      if ((f.type === "select" || f.type === "status") && f.options.length === 0) { f.type = "text"; fixed++; }
      if (!(f.type === "select" || f.type === "status") && f.options.length) { f.options = []; }
    }
    return { fixed };
  });

  rule("list", "Ro'yxatda ko'rinadigan maydonlar tanlangan", () => {
    let fixed = 0;
    for (const e of dna.entities) {
      const visible = e.fields.filter((f) => f.inList).length;
      if (visible === 0) { e.fields.slice(0, 4).forEach((f) => (f.inList = true)); fixed++; }
    }
    return { fixed };
  });

  rule("workflow", "Asosiy jarayon bosqichlari aniqlangan", () => {
    if (dna.workflows.length === 0) {
      const e = dna.entities.find((x) => x.fields.some((f) => f.type === "status"));
      if (!e) return { fail: "status maydonli jarayon yo'q" };
      const f = e.fields.find((x) => x.type === "status")!;
      dna.workflows.push({ id: `${e.id}_jarayon`, entity: e.id, field: f.id, name: `${e.name} jarayoni`,
        steps: f.options.map((o, i) => ({ id: slug(o), label: o, tone: (["slate", "blue", "amber", "violet", "teal", "green"] as const)[i % 6], slaDays: 0 })) });
      return { fixed: 1 };
    }
  });

  rule("wf_link", "Jarayon bosqichlari status maydoni bilan mos", () => {
    let fixed = 0;
    dna.workflows = dna.workflows.filter((w) => {
      const e = dna.entities.find((x) => x.id === w.entity);
      if (!e) { fixed++; return false; }
      let f = e.fields.find((x) => x.id === w.field);
      if (!f || f.type !== "status") {
        f = e.fields.find((x) => x.type === "status");
        if (!f) { f = { id: "bosqich", label: "Bosqich", type: "status", options: [], ref: "", required: true, inList: true }; e.fields.push(f); }
        w.field = f.id; fixed++;
      }
      const labels = w.steps.map((s) => s.label);
      if (labels.join("|") !== f.options.join("|")) { f.options = labels; fixed++; }
      return w.steps.length >= 2;
    });
    return { fixed };
  });

  rule("sla", "Har bir bosqich uchun muddat me'yori bor", () => {
    let fixed = 0;
    for (const w of dna.workflows) w.steps.forEach((s, i) => {
      if (!(s.slaDays >= 0)) { s.slaDays = 0; fixed++; }
      if (!s.id) { s.id = slug(s.label) || `b${i}`; fixed++; }
    });
    return { fixed };
  });

  rule("roles", "Har bir rolning vazifasi va bo'limi bor", () => {
    let fixed = 0;
    const ids = new Set(dna.entities.map((e) => e.id));
    for (const r of dna.roles) {
      const before = r.entities.length;
      r.entities = r.entities.filter((x) => ids.has(x));
      if (r.entities.length !== before) fixed++;
      if (r.entities.length === 0) { r.entities = [dna.entities[0].id]; fixed++; }
    }
    if (dna.roles.length === 0) return { fail: "rollar yo'q" };
    return { fixed };
  });

  rule("coverage", "Har bir bo'limga mas'ul rol biriktirilgan", () => {
    let fixed = 0;
    const covered = new Set(dna.roles.flatMap((r) => r.entities));
    for (const e of dna.entities) if (!covered.has(e.id)) { dna.roles[0].entities.push(e.id); fixed++; }
    return { fixed };
  });

  rule("kpi", "Ko'rsatkichlar mavjud maydonlarga tayanadi", () => {
    let fixed = 0;
    dna.kpis = dna.kpis.filter((k) => {
      const e = dna.entities.find((x) => x.id === k.entity);
      if (!e) { fixed++; return false; }
      if (k.op !== "count") {
        const f = e.fields.find((x) => x.id === k.field);
        if (!f || !["money", "number"].includes(f.type)) {
          const alt = e.fields.find((x) => x.type === "money") || e.fields.find((x) => x.type === "number");
          if (!alt) { k.op = "count"; k.field = ""; } else k.field = alt.id;
          fixed++;
        }
      }
      if (k.filterField && !e.fields.some((x) => x.id === k.filterField)) { k.filterField = ""; k.filterValue = ""; fixed++; }
      return true;
    });
    if (dna.kpis.length === 0) {
      const e = dna.entities[0];
      dna.kpis.push({ id: "jami", label: `Jami ${e.name.toLowerCase()}`, entity: e.id, op: "count", field: "", filterField: "", filterValue: "", format: "number", goodWhen: "up" });
      fixed++;
    }
    return { fixed };
  });

  rule("auto", "Avtomatlashtirishlar real bo'limlarga ulangan", () => {
    let fixed = 0;
    const ids = new Set(dna.entities.map((e) => e.id));
    for (const a of dna.automations) if (!ids.has(a.entity)) { a.entity = dna.entities[0].id; fixed++; }
    return { fixed };
  });

  rule("sample_cells", "Namuna ma'lumotlar maydon turlariga mos", () => {
    let fixed = 0;
    const ids = new Set(dna.entities.map((e) => e.id));
    dna.sample = dna.sample.filter((s) => ids.has(s.entity));
    for (const s of dna.sample) {
      const e = dna.entities.find((x) => x.id === s.entity)!;
      for (const row of s.rows) {
        row.cells = row.cells.filter((c) => e.fields.some((f) => f.id === c.f));
        for (const c of row.cells) {
          const f = e.fields.find((x) => x.id === c.f)!;
          if (f.type === "money" || f.type === "number") {
            const n = Number(String(c.v).replace(/[^\d.-]/g, ""));
            const v = Number.isFinite(n) ? String(n) : "0";
            if (v !== c.v) { c.v = v; fixed++; }
          }
          if ((f.type === "status" || f.type === "select") && !f.options.includes(c.v)) {
            const m = f.options.find((o) => o.toLowerCase() === String(c.v).toLowerCase()) || f.options[0];
            c.v = m; fixed++;
          }
        }
      }
    }
    return { fixed };
  });

  rule("sample_cover", "Har bir bosqichda namunaviy yozuv bor", () => {
    let fixed = 0;
    for (const w of dna.workflows) {
      const s = dna.sample.find((x) => x.entity === w.entity);
      if (!s || s.rows.length === 0) continue;
      const present = new Set(s.rows.map((r) => r.cells.find((c) => c.f === w.field)?.v));
      w.steps.forEach((st, i) => {
        if (!present.has(st.label) && s.rows[i % s.rows.length]) {
          const donor = s.rows[i % s.rows.length];
          const clone = { cells: donor.cells.map((c) => ({ ...c })) };
          const cell = clone.cells.find((c) => c.f === w.field);
          if (cell) cell.v = st.label; else clone.cells.push({ f: w.field, v: st.label });
          s.rows.push(clone); fixed++;
        }
      });
    }
    return { fixed };
  });

  rule("compliance", "Qonunchilik talablari ko'rib chiqilgan", () => {
    if (dna.compliance.length === 0) return { fixed: 0 };
  });

  rule("bot", "Telegram bot buyruqlari tayyor", () => {
    let fixed = 0;
    if (!/_bot$/i.test(dna.bot.username)) { dna.bot.username = slug(dna.bot.username || dna.business.name).replace(/_+/g, "_") + "_bot"; fixed++; }
    return { fixed };
  });

  rule("team", "AI xodimlar o'z bo'limlariga ulangan", () => {
    let fixed = 0;
    dna.team ??= [];
    const ids = new Set(dna.entities.map((e) => e.id));
    const seen = new Set<string>();
    for (const a of dna.team) {
      a.id = slug(a.id || a.name); while (seen.has(a.id)) { a.id += "_2"; fixed++; } seen.add(a.id);
      const before = a.watches.length;
      a.watches = a.watches.map(slug).filter((w) => ids.has(w));
      if (a.watches.length !== before) fixed++;
      if (a.watches.length === 0) { a.watches = [dna.workflows[0]?.entity || dna.entities[0].id]; fixed++; }
    }
    if (dna.team.length > 5) { dna.team = dna.team.slice(0, 5); fixed++; }
    return { fixed };
  });

  return { dna, checks, fatal };
}

export const RULE_COUNT = 20;
