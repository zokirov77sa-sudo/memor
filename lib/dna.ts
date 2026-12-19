import * as z from "zod/v4";

/**
 * Biznes DNK — Me'morning yuragi.
 * AI faqat shu sxema doirasida "chizadi"; runtime esa uni ishlaydigan tizimga aylantiradi.
 */

export const FIELD_TYPES = ["text", "number", "money", "date", "phone", "select", "status", "ref", "boolean"] as const;
export const ICONS = ["users", "box", "cart", "wallet", "truck", "tools", "calendar", "chart", "doc", "home", "star", "phone", "tag", "clock", "shield"] as const;
export const TONES = ["slate", "blue", "teal", "green", "amber", "orange", "red", "violet"] as const;

const Field = z.strictObject({
  id: z.string().describe("lotin, kichik harf, pastki chiziq: mijoz_ismi"),
  label: z.string().describe("o'zbekcha, qisqa: Mijoz ismi"),
  type: z.enum(FIELD_TYPES),
  options: z.array(z.string()).describe("select/status uchun variantlar, aks holda bo'sh"),
  ref: z.string().describe("type=ref bo'lsa bog'langan entity id, aks holda bo'sh satr"),
  required: z.boolean(),
  inList: z.boolean().describe("jadval va kartochkada ko'rinadimi (3-5 tasi true)"),
});

const Entity = z.strictObject({
  id: z.string(),
  name: z.string().describe("ko'plik: Buyurtmalar"),
  singular: z.string().describe("birlik: Buyurtma"),
  icon: z.enum(ICONS),
  description: z.string().describe("bir jumla: bu bo'lim nima uchun"),
  titleField: z.string().describe("yozuv sarlavhasi bo'ladigan field id"),
  fields: z.array(Field),
});

const Step = z.strictObject({
  id: z.string(),
  label: z.string(),
  tone: z.enum(TONES),
  slaDays: z.number().describe("shu bosqichda me'yoriy kun, 0 = cheklovsiz"),
});

const Workflow = z.strictObject({
  id: z.string(),
  entity: z.string(),
  field: z.string().describe("entity ichidagi type=status maydon id"),
  name: z.string(),
  steps: z.array(Step),
});

const Role = z.strictObject({
  id: z.string(),
  name: z.string(),
  people: z.number().describe("taxminiy xodim soni"),
  duties: z.array(z.string()).describe("2-4 ta asosiy vazifa"),
  entities: z.array(z.string()).describe("ishlaydigan entity id lari"),
});

const Automation = z.strictObject({
  id: z.string(),
  kind: z.enum(["reminder", "alert", "report", "task"]),
  entity: z.string(),
  when: z.string().describe("o'zbekcha: Buyurtma bosqichda 3 kundan ortiq tursa"),
  then: z.string().describe("o'zbekcha: Menejerga va ustaga Telegramda ogohlantirish"),
  channel: z.enum(["telegram", "sms", "panel"]),
});

const Kpi = z.strictObject({
  id: z.string(),
  label: z.string(),
  entity: z.string(),
  op: z.enum(["count", "sum", "avg"]),
  field: z.string().describe("sum/avg uchun number yoki money field id; count uchun bo'sh"),
  filterField: z.string().describe("filtr maydoni yoki bo'sh"),
  filterValue: z.string().describe("filtr qiymati yoki bo'sh"),
  format: z.enum(["number", "money", "percent"]),
  goodWhen: z.enum(["up", "down"]),
});

const Compliance = z.strictObject({
  id: z.string(),
  title: z.string(),
  why: z.string().describe("bir jumla, aniq qonun/talab va jarima"),
  severity: z.enum(["high", "medium", "low"]),
});

const Cell = z.strictObject({ f: z.string(), v: z.string() });
const SampleRow = z.strictObject({ cells: z.array(Cell) });
const Sample = z.strictObject({ entity: z.string(), rows: z.array(SampleRow) });

const BotCommand = z.strictObject({
  example: z.string().describe("xodim yozadigan oddiy gap: Ofis stollari kesildi"),
  effect: z.string().describe("tizimda nima bo'ladi"),
  role: z.string(),
});

const Agent = z.strictObject({
  id: z.string(),
  name: z.string().describe("o'zbekcha ism: Nodira"),
  title: z.string().describe("lavozim: Nasiya nazoratchisi"),
  mission: z.string().describe("bir jumla: qaysi og'riqni hal qiladi, qanday natija beradi"),
  watches: z.array(z.string()).describe("kuzatadigan entity id lari"),
  duties: z.array(z.string()).describe("2-3 ta aniq, o'lchanadigan har kungi ish"),
  schedule: z.string().describe("Har kuni 09:00"),
  tone: z.enum(TONES),
});

export const TeamSchema = z.strictObject({ team: z.array(Agent) });

export const BlueprintSchema = z.strictObject({
  business: z.strictObject({
    name: z.string(),
    kind: z.string().describe("soha: mebel ishlab chiqarish"),
    summary: z.string().describe("2 jumla"),
    pains: z.array(z.string()).describe("egasi aytgan va siz topgan 2-4 asosiy og'riq"),
    accent: z.enum(TONES),
  }),
  entities: z.array(Entity),
  workflows: z.array(Workflow),
  roles: z.array(Role),
  automations: z.array(Automation),
  kpis: z.array(Kpi),
  compliance: z.array(Compliance),
  bot: z.strictObject({ username: z.string(), commands: z.array(BotCommand) }),
  team: z.array(Agent).describe("3-4 ta AI xodim: egasining og'riqlarini har kuni hal qiladi"),
  sample: z.array(Sample),
});

export type Blueprint = z.infer<typeof BlueprintSchema>;
export type Entity = z.infer<typeof Entity>;
export type Field = z.infer<typeof Field>;
export type Workflow = z.infer<typeof Workflow>;
export type Kpi = z.infer<typeof Kpi>;
export type Agent = z.infer<typeof Agent>;

export type AgentAction = {
  kind: "update" | "create" | "message" | "task";
  entity: string; recordTitle: string; cells: { f: string; v: string }[];
  to: string; channel: "telegram" | "sms" | "panel"; text: string; reason: string;
};
export type Proposal = { id: string; agentId: string; at: number; action: AgentAction; status: "pending" | "approved" | "rejected" };
export type AgentRun = {
  agentId: string; at: number; summary: string; timeSavedMin: number;
  findings: { title: string; detail: string; severity: "high" | "medium" | "low"; recordTitle: string }[];
};
export type Brief = {
  at: number; headline: string; money: string;
  numbers: { label: string; value: string; note: string }[];
  risks: string[]; today: string[];
};
export type AgentState = { runs: AgentRun[]; inbox: Proposal[]; brief?: Brief; team?: Agent[] };

export type RecordRow = { id: string; entity: string; values: Record<string, string>; createdAt: number; updatedAt: number };
export type FeedItem = { id: string; at: number; text: string; source: "bot" | "panel" | "auto" | "system" };
export type SystemDoc = {
  slug: string;
  createdAt: number;
  version: number;
  buildSeconds: number;
  prompt: string;
  dna: Blueprint;
  records: RecordRow[];
  feed: FeedItem[];
  history: { version: number; at: number; note: string }[];
  agents?: AgentState;
  app?: { html: string; at: number; seconds: number; lines: number };
};
