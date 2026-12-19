import { MODEL } from "./models";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import * as z from "zod/v4";
import { BlueprintSchema, TeamSchema, type Blueprint, type RecordRow, type Agent } from "./dna";
import { ARCHITECT_SYSTEM, QUESTIONS_SYSTEM, BOT_SYSTEM, EVOLVE_SYSTEM, BRIEF_SYSTEM, HIRE_SYSTEM, ASK_SYSTEM, agentSystem } from "./knowledge";
import { runStructured } from "./engine-cli";

/**
 * Me'mor dvigateli — model router, ikki rejim:
 *  - API rejimi (ANTHROPIC_API_KEY bor bo'lsa): Console kreditlaridan, serverda ham ishlaydi;
 *  - obuna rejimi (kalit yo'q): shu kompyuterdagi obuna orqali.
 * MEMOR_ENGINE=api|subscription bilan majburan tanlash mumkin.
 * Model almashtirish faqat shu jadvalda qilinadi; qolgan tizim (DNK, tekshiruvchi, runtime) o'zgarmaydi.
 */
const ROUTES = {
  architect: { api: process.env.MEMOR_ARCHITECT_MODEL || MODEL.main, cli: MODEL.cli, effort: "low" as const, maxTokens: 32000 },
  evolve: { api: process.env.MEMOR_ARCHITECT_MODEL || MODEL.main, cli: MODEL.cli, effort: "low" as const, maxTokens: 32000 },
  interview: { api: process.env.MEMOR_FAST_MODEL || MODEL.main, cli: MODEL.cli, effort: "low" as const, maxTokens: 2000 },
  bot: { api: process.env.MEMOR_FAST_MODEL || MODEL.main, cli: MODEL.cli, effort: "low" as const, maxTokens: 1500 },
  agent: { api: process.env.MEMOR_AGENT_MODEL || MODEL.main, cli: MODEL.cli, effort: "medium" as const, maxTokens: 6000 },
  brief: { api: process.env.MEMOR_AGENT_MODEL || MODEL.main, cli: MODEL.cli, effort: "low" as const, maxTokens: 2500 },
  ask: { api: process.env.MEMOR_FAST_MODEL || MODEL.main, cli: MODEL.cli, effort: "low" as const, maxTokens: 2500 },
  hire: { api: process.env.MEMOR_FAST_MODEL || MODEL.main, cli: MODEL.cli, effort: "low" as const, maxTokens: 3000 },
};
type Route = keyof typeof ROUTES;

export function engineMode(): "api" | "subscription" {
  const forced = process.env.MEMOR_ENGINE;
  if (forced === "api" || forced === "subscription") return forced;
  return process.env.ANTHROPIC_API_KEY ? "api" : "subscription";
}

const jsonSchema = (s: z.ZodType) => {
  const j = z.toJSONSchema(s) as Record<string, unknown>;
  delete j.$schema;
  return j;
};

let client: Anthropic | null = null;
let fastAllowed = process.env.MEMOR_FAST !== "0";

/** Sxemasi katta bo'lgani uchun qat'iy grammatikasiz (JSON ko'rsatma bilan) ishlaydigan yo'nalishlar. */
const looseRoutes = new Set<Route>(["architect", "evolve"]);
function extractJson(text: string) {
  const t = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  return JSON.parse(a >= 0 && b > a ? t.slice(a, b + 1) : t);
}

async function viaApi<T extends z.ZodType>(route: Route, system: string, user: string, schema: T, onText?: (c: string) => void): Promise<z.infer<T>> {
  client ??= new Anthropic();
  const r = ROUTES[route];
  const run = async () => {
    const loose = looseRoutes.has(route);
    const sys = loose
      ? `${system}\n\n## Javob formati\nFaqat bitta JSON obyekt qaytaring (izohsiz, markdown'siz), quyidagi JSON Schema'ga to'liq mos:\n${JSON.stringify(jsonSchema(schema))}`
      : system;
    const stream = client!.beta.messages.stream({
      model: r.api,
      max_tokens: loose ? Math.max(r.maxTokens, 16000) : r.maxTokens,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      ...(fastAllowed ? { speed: "fast" as const } : {}),
      system: [{ type: "text", text: sys, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: user }],
      output_config: loose ? { effort: r.effort } : { effort: r.effort, format: zodOutputFormat(schema) },
    });
    for await (const ev of stream) {
      if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") onText?.(ev.delta.text);
    }
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal") throw new Error("Dvigatel bu so'rovni bajarmadi. Tavsifni boshqacha yozib ko'ring.");
    const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    return schema.parse(looseRoutes.has(route) ? extractJson(text) : JSON.parse(text));
  };
  try {
    return await run();
  } catch (err) {
    if (err instanceof Anthropic.BadRequestError && /grammar is too large|too complex|schema/i.test(err.message) && !looseRoutes.has(route)) {
      looseRoutes.add(route);
      return await run();
    }
    // Tezkor rejim tashkilotga ochiq bo'lmasa, oddiy tezlikda qayta urinadi.
    if (fastAllowed && err instanceof Anthropic.BadRequestError && /speed|fast/i.test(err.message)) {
      fastAllowed = false;
      return await run();
    }
    throw err;
  }
}

async function structured<T extends z.ZodType>(route: Route, system: string, user: string, schema: T, onText?: (c: string) => void): Promise<z.infer<T>> {
  if (engineMode() === "api") return viaApi(route, system, user, schema, onText);
  const r = ROUTES[route];
  const raw = await runStructured({ system, user, schema: jsonSchema(schema), model: r.cli, effort: r.effort, onPartial: onText });
  return schema.parse(raw);
}

/* ---------- 1. Intervyu ---------- */
export const QuestionsSchema = z.strictObject({
  understood: z.array(z.string()),
  questions: z.array(z.strictObject({ q: z.string(), options: z.array(z.string()) })),
});
export type Questions = z.infer<typeof QuestionsSchema>;

export function interview(description: string) {
  return structured("interview", QUESTIONS_SYSTEM, `Biznes egasining tavsifi:\n"""${description}"""`, QuestionsSchema);
}

/* ---------- 2. Arxitektor (oqimli) ---------- */
export async function architect(
  brief: string,
  onText: (chunk: string) => void,
  repairNote?: string,
): Promise<Blueprint> {
  const user = repairNote
    ? `${brief}\n\nOldingi loyihada tekshiruvchi quyidagi xatolarni topdi, ularni tuzating:\n${repairNote}`
    : brief;
  return structured("architect", ARCHITECT_SYSTEM, user, BlueprintSchema, onText);
}

/* ---------- 3. Evolyutsiya ---------- */
const EvolveSchema = z.strictObject({ change: z.string(), dna: BlueprintSchema });
export async function evolve(dna: Blueprint, request: string, onText: (c: string) => void) {
  return structured("evolve", EVOLVE_SYSTEM, `Joriy DNK:\n${JSON.stringify(dna)}\n\nEgasining so'rovi: "${request}"`, EvolveSchema, onText);
}

/* ---------- 4. Telegram bot ---------- */
export const BotActionSchema = z.strictObject({
  action: z.enum(["create", "update", "query", "none"]),
  entity: z.string(),
  recordTitle: z.string(),
  cells: z.array(z.strictObject({ f: z.string(), v: z.string() })),
  reply: z.string(),
});
export type BotAction = z.infer<typeof BotActionSchema>;

export function botParse(dna: Blueprint, records: RecordRow[], role: string, text: string) {
  const compact = {
    entities: dna.entities.map((e) => ({ id: e.id, name: e.name, title: e.titleField,
      fields: e.fields.map((f) => `${f.id}:${f.type}${f.options.length ? `(${f.options.join("|")})` : ""}`) })),
    automations: dna.automations.map((a) => `${a.when} -> ${a.then}`),
  };
  const recent = records.slice(-60).map((r) => ({ entity: r.entity, ...r.values }));
  return structured("bot", BOT_SYSTEM,
    `Tizim: ${JSON.stringify(compact)}\nMavjud yozuvlar: ${JSON.stringify(recent)}\nBugun: ${new Date().toISOString().slice(0, 10)}\nYozuvchi: ${role}\nXabar: "${text}"`,
    BotActionSchema);
}

/* ---------- 5. AI xodimlar ---------- */
const compactDna = (dna: Blueprint) => ({
  business: dna.business,
  entities: dna.entities.map((e) => ({ id: e.id, name: e.name, title: e.titleField,
    fields: e.fields.map((f) => `${f.id}:${f.type}${f.options.length ? `(${f.options.join("|")})` : ""}${f.ref ? `->${f.ref}` : ""}`) })),
  workflows: dna.workflows.map((w) => ({ entity: w.entity, field: w.field, steps: w.steps.map((s) => `${s.label}${s.slaDays ? ` (${s.slaDays} kun)` : ""}`) })),
  roles: dna.roles.map((r) => r.name),
});
const today = () => new Date().toISOString().slice(0, 10);
const recordsFor = (records: RecordRow[], ids?: string[]) =>
  records.filter((r) => !ids || ids.includes(r.entity)).slice(-150)
    .map((r) => ({ entity: r.entity, ...r.values, _yangilangan: new Date(r.updatedAt).toISOString().slice(0, 10) }));

export const ShiftSchema = z.strictObject({
  summary: z.string(),
  timeSavedMin: z.number(),
  findings: z.array(z.strictObject({ title: z.string(), detail: z.string(), severity: z.enum(["high", "medium", "low"]), recordTitle: z.string() })),
  actions: z.array(z.strictObject({
    kind: z.enum(["update", "create", "message", "task"]),
    entity: z.string(), recordTitle: z.string(),
    cells: z.array(z.strictObject({ f: z.string(), v: z.string() })),
    to: z.string(), channel: z.enum(["telegram", "sms", "panel"]), text: z.string(), reason: z.string(),
  })),
});
export type Shift = z.infer<typeof ShiftSchema>;

export function agentShift(dna: Blueprint, records: RecordRow[], a: Agent) {
  // Kuzatadigan bo'limlar to'liq, ular bog'langan bo'limlar ham (masalan, mijoz telefoni uchun)
  const linked = new Set(a.watches);
  for (const e of dna.entities) if (a.watches.includes(e.id)) for (const f of e.fields) if (f.ref) linked.add(f.ref);
  return structured("agent", agentSystem(a),
    `Bugun: ${today()}\nBiznes tuzilmasi: ${JSON.stringify(compactDna(dna))}\nYozuvlar: ${JSON.stringify(recordsFor(records, [...linked]))}\n\nIsh kuningizni bajaring.`,
    ShiftSchema);
}

export const BriefSchema = z.strictObject({
  headline: z.string(), money: z.string(),
  numbers: z.array(z.strictObject({ label: z.string(), value: z.string(), note: z.string() })),
  risks: z.array(z.string()), today: z.array(z.string()),
});

export function ownerBrief(dna: Blueprint, records: RecordRow[], kpis: { label: string; value: string }[], shifts: { agent: string; summary: string; findings: string[] }[]) {
  return structured("brief", BRIEF_SYSTEM,
    `Bugun: ${today()}\nBiznes: ${dna.business.name} (${dna.business.kind})\nKPI: ${JSON.stringify(kpis)}\nAI xodimlar hisoboti: ${JSON.stringify(shifts)}\nYozuvlar: ${JSON.stringify(recordsFor(records).slice(-80))}`,
    BriefSchema);
}

export async function hireTeam(dna: Blueprint) {
  const out = await structured("hire", HIRE_SYSTEM, `DNK: ${JSON.stringify(compactDna(dna))}\nOg'riqlar: ${dna.business.pains.join("; ")}`, TeamSchema);
  return out.team;
}

/* ---------- 6. Egasi so'raydi (ovoz yoki matn) ---------- */
export const AskSchema = z.strictObject({
  answer: z.string(),
  speak: z.string(),
  numbers: z.array(z.strictObject({ label: z.string(), value: z.string() })),
  rows: z.array(z.strictObject({ title: z.string(), value: z.string(), note: z.string() })),
  chart: z.array(z.strictObject({ label: z.string(), value: z.number() })),
});
export type AskAnswer = z.infer<typeof AskSchema>;

export function ownerAsk(dna: Blueprint, records: RecordRow[], question: string) {
  return structured("ask", ASK_SYSTEM,
    `Bugun: ${today()}\nBiznes tuzilmasi: ${JSON.stringify(compactDna(dna))}\nYozuvlar: ${JSON.stringify(recordsFor(records))}\n\nEgasining savoli: "${question}"`,
    AskSchema);
}
