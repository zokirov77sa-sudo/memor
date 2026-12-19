import { MODEL } from "./models";
import { spawn } from "child_process";
import { themeFor } from "./theme";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import os from "os";
import path from "path";
import vm from "vm";
import { cliEnv, findExe } from "./engine-cli";
import type { SystemDoc } from "./dna";

/**
 * Me'mor muhandisi: har bir biznes uchun o'ziga xos ilovani (dizayn + interfeys) noldan yozadi.
 * Ishni Claude Code bajaradi: fayl yozadi, o'qiydi, tuzatadi. Ma'lumot, AI xodimlar, bot va ovoz
 * esa /memor-sdk.js orqali Me'morning ishonchli serveriga ulanadi — muhandis faqat ilovaning o'zini quradi.
 */

export type ForgeEvent =
  | { type: "phase"; id: "build" | "polish" | "fix" | "check"; label: string }
  | { type: "note"; text: string }
  | { type: "tool"; name: string; file: string }
  | { type: "code"; chars: number; lines: number; tail: string }
  | { type: "file"; html: string; lines: number }
  | { type: "check"; ok: boolean; detail: string };

const SDK_DOC = `# Me'mor SDK (window.Memor) — ilova faqat shu orqali ishlaydi

Ulash: <script src="/memor-sdk.js" data-slug="__SLUG__"></script> — boshqa skriptlardan OLDIN.

## Ma'lumot
- Memor.load(): Promise<doc>. doc = { slug, dna, records, feed, agents, version }
  - doc.dna — biznes tuzilmasi (quyida to'liq beriladi): business, entities, workflows, roles, automations, kpis, compliance, bot, team.
  - doc.records: [{ id, entity, values: { [fieldId]: string }, createdAt, updatedAt }] — barcha qiymatlar MATN (pul ham "18500000").
  - doc.feed: [{ id, at, text, source: "bot"|"panel"|"auto"|"system" }] — so'nggi harakatlar, eng yangisi birinchi.
  - doc.agents: { runs, inbox, brief } yoki undefined.
- Memor.onChange(cb): har 3 soniyada tekshiradi, o'zgarsa cb(doc) chaqiradi (Telegram botdan kelgan yozuvlar shu yo'l bilan jonli ko'rinadi). Qaytaradi: unsubscribe.
- Memor.save(entityId, values, id?): yangi yozuv (id yo'q) yoki tahrir. Promise<doc>.
- Memor.remove(id): Promise<doc>.

## Yordamchilar
- Memor.fmt.money(v, compact?) — "18 500 000" yoki compact=true: "18,5 mln". Oxiriga " so'm" o'zingiz qo'shing.
- Memor.fmt.date("2026-12-16") — "16-dekabr". Memor.fmt.ago(ts) — "5 daq oldin". Memor.fmt.number(v).
- Memor.entity(doc, id), Memor.title(doc, record) — yozuv sarlavhasi.
- Memor.kpi(doc, kpi) — son. kpi.format: "money"|"number"|"percent", kpi.goodWhen: "up"|"down".
- Memor.overdue(doc) — [{ record, entity, days }] muddati o'tganlar, eng ko'p kechikkani birinchi.
- Memor.team(doc) — AI xodimlar: [{ id, name, title, mission, watches, duties, schedule, tone }].

## Egasi so'raydi (ovoz/matn)
- Memor.listen({ onText(final, interim), onEnd(final), onError }) — o'zbekcha ovozni matnga. Qaytaradi { stop(), supported }.
- Memor.ask(question): Promise<{ answer, speak, numbers:[{label,value}], rows:[{title,value,note}], chart:[{label,value:number}] }> yoki { error }.
- Memor.speak(text) — javobni ovoz chiqarib o'qiydi.

## AI xodimlar
- Memor.agents.run(onEvent): ish kuni. onEvent(ev, data):
  - "hired" {team} — jamoa yo'q edi, yollandi;
  - "agent" {id, state: "working"|"done"|"error", run?, proposals?, message?} — run = { summary, timeSavedMin, findings:[{title, detail, severity:"high"|"medium"|"low", recordTitle}] };
  - "brief" {headline, money, numbers:[{label,value,note}], risks:[], today:[]};
  - oxirida Promise { doc, seconds } bilan tugaydi.
- doc.agents.inbox: [{ id, agentId, at, status:"pending"|"approved"|"rejected", action:{ kind:"message"|"task"|"update"|"create", entity, recordTitle, cells:[{f,v}], to, channel, text, reason } }]
- Memor.agents.decide(id, approve:boolean): Promise<{ doc, recordId? }>.

## Bot (ilova ichidagi sinov oynasi uchun)
- Memor.bot(text, role): Promise<{ reply, action, recordId, doc }>.
`;

const ENGINEER_BRIEF = `Siz dunyo darajasidagi mahsulot dizayneri va frontend muhandisisiz. Siz bitta aniq biznes egasi uchun uning shaxsiy boshqaruv ilovasini noldan yaratasiz. Bu ilova uning biznesining yuragi bo'ladi: u har tong shuni ochadi.

## Natija
Joriy papkada bitta fayl: index.html (HTML + CSS + vanilla JavaScript, freymvorksiz). Google Fonts ulash mumkin. Boshqa tashqi kutubxona yo'q. Ma'lumotning hammasi MEMOR_SDK.md dagi window.Memor orqali — o'zingiz ma'lumot o'ylab topmang, hamma narsa doc.records va doc.dna dan.

## Dizayn: shablon emas, shu biznesning o'z qiyofasi
1. Avval shu biznes dunyosini tasavvur qiling: materiallari, asboblari, ranglari, so'zlari (mebel sexi — yog'och, o'lchov, chizma, rejalashtirish taxtasi; qurilish mollari — beton, armatura, yuk xati, ombor yorlig'i; o'quv markazi — jadval, daftar, sinf doskasi). Vizual tilni shundan oling.
2. Palitra: 4-6 ta nomlangan hex, aynan shu biznes uchun tanlangan. Shriftlar: 1-2 ta, o'zbek lotin harflarini (oʻ, gʻ, ʻ) to'g'ri ko'rsatadigan, ataylab tanlangan (Inter, Roboto, Arial emas). Tipografik shkala aniq.
3. Bitta esda qoladigan element tanlang (masalan: bosh sahifadagi ishlab chiqarish taxtasi, pul oqimi chizig'i, ombor tokchasi ko'rinishi) va boldlikni faqat shunga sarflang. Qolgani sokin va intizomli.
4. Taqiqlangan "AI uslubi" belgilari: krem fon + terrakota aksent; qora fon + bitta neon yashil; har narsani bir xil yumaloq kartochkaga bo'lish va hammasiga bir xil soya; dekorativ gradientlar; har sarlavha ustida KATTA HARFLI kichik yorliq; "A · B · C" nuqtali satrlar; tugma matni oxirida "→"; emoji; umumiy ikonka to'plami bilan to'ldirish; har bo'lim kirishida fade-slide animatsiya.
5. Matn: oddiy o'zbek tilida, egasi tushunadigan so'zlar, reklama ohangisiz. Tugma aynan nima bo'lishini aytadi ("Saqlash", "Tasdiqlash").
6. Proyektorda va telefonda yaxshi ko'rinsin: 1440px va 390px ikkalasida. Klaviatura fokusi ko'rinsin, kontrast yetarli, prefers-reduced-motion hurmat qilinsin.

## Majburiy funksiyalar (hammasi ishlashi shart)
1. Bosh sahifa — "biznesim bugun qanday?" savoliga 5 soniyada javob: KPI'lar (Memor.kpi), muddati o'tganlar (Memor.overdue), tasdiq kutayotgan AI takliflar soni, oxirgi brifing (doc.agents.brief bo'lsa), so'nggi harakatlar (doc.feed).
2. "Biznesimdan so'rash" — ko'zga tashlanadigan mikrofon tugmasi: Memor.listen bilan gapiradi, Memor.ask ga yuboradi, javobni chiroyli ko'rsatadi (answer, numbers, rows, chart — chart'ni oddiy CSS ustunlar bilan chizing) va Memor.speak bilan o'qiydi. Matn bilan yozish ham bo'lsin. Shu biznesga mos 3-4 ta tayyor savol tugmasi.
3. AI xodimlar — jamoa (Memor.team): har birining ismi, lavozimi, vazifasi, holati. "Ish kunini boshlash" tugmasi Memor.agents.run ni chaqiradi va har xodimning holatini jonli ko'rsatadi (ishlayapti → topilmalar), brifingni chiqaradi. Tasdiq kutayotgan takliflar ro'yxati: xabar matni ko'rinsin, "Tasdiqlash" / "Rad etish" (Memor.agents.decide), keyin doc yangilansin.
4. Har bir entity uchun bo'lim: ro'yxat/jadval, qidirish; workflow'i bor entity uchun bosqichlar taxtasi (kartochkani keyingi bosqichga o'tkazish mumkin). Qo'shish va tahrirlash formasi: maydon turlari bo'yicha to'g'ri input (money/number — raqam, date — sana, select/status — options, ref — bog'langan entity yozuvlari ro'yxati, phone — tel), required belgisi. O'chirish.
5. Jonli: Memor.onChange orqali yangilanish; yangi kelgan yozuv yoki harakat bir lahza ajralib tursin (Telegram botdan yozilganini zaldagilar ko'rsin).
6. Navigatsiya: kompyuterda yon panel yoki yuqori menyu, telefonda pastki tablar — o'zingiz biznesga mosini tanlang.

## Ish tartibi
- MEMOR_SDK.md va BIZNES.json ni o'qing.
- Qisqa dizayn rejasi tuzing (palitra, shriftlar, layout g'oyasi, esda qoladigan element) — buni HTML boshida <!-- izoh --> sifatida yozing.
- index.html ni to'liq yozing. Katta faylni bir necha qismda yozish kerak bo'lsa, avval Write, keyin Edit bilan qo'shing.
- Oxirida faylni o'qib, SDK funksiya nomlari to'g'riligini va JS sintaksis xatosi yo'qligini tekshiring.
Gapni qisqa qiling, vaqtni faylga sarflang.`;

const POLISH_BRIEF = `Siz tajribali dizayn rahbarisiz. Joriy papkadagi index.html — biznes egasi uchun yozilgan boshqaruv ilovasi (BIZNES.json va MEMOR_SDK.md ga qarang). Uni ikkinchi tsiklda sayqallang:
1. Faylni to'liq o'qing.
2. Tanqid: qaysi joylar shablon yoki "AI uslubi"dek ko'rinadi (bir xil kartochkalar, keraksiz yorliqlar, dekorativ narsalar, zaif tipografika ierarxiyasi)? Esda qoladigan element yetarli kuchlimi? Bosh sahifa egasining "bugun nima qilishim kerak" savoliga javob beradimi?
3. Funksional tekshiruv: har bir Memor.* chaqiruvi MEMOR_SDK.md dagidek; har bir entity bo'limi ochiladi; forma maydonlari DNK'ga mos; ovozli savol, AI xodimlar ish kuni va takliflarni tasdiqlash ishlaydi; telefonda (390px) buzilmaydi.
4. Topilgan eng muhim 5-8 ta kamchilikni Edit bilan tuzating. Bitta ortiqcha bezakni olib tashlang.
Qisqa gapiring, ishni faylda qiling.`;

function scriptsOf(html: string) {
  const out: string[] = [];
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) out.push(m[1]);
  return out;
}

export function checkApp(html: string, slug: string): { ok: boolean; detail: string } {
  if (html.length < 4000) return { ok: false, detail: "Fayl juda qisqa" };
  if (!html.includes("/memor-sdk.js")) return { ok: false, detail: "SDK ulanmagan" };
  for (const s of scriptsOf(html)) {
    if (/type=["']module/.test(s)) continue;
    try { new vm.Script(s); } catch (e) { return { ok: false, detail: `JavaScript xatosi: ${e instanceof Error ? e.message : e}` }; }
  }
  for (const fn of ["load(", "ask(", "agents.run(", "save("]) if (!html.includes(fn)) return { ok: false, detail: `SDK'ning ${fn.replace("(", "")} funksiyasi ishlatilmagan` };
  if (!html.includes(`data-slug="${slug}"`)) return { ok: false, detail: "data-slug noto'g'ri" };
  return { ok: true, detail: "Ilova tekshiruvdan o'tdi" };
}

function decodeJsonTail(s: string) {
  return s.replace(/\\n/g, "\n").replace(/\\t/g, "  ").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
}

function runPass(dir: string, prompt: string, system: string, onEvent: (e: ForgeEvent) => void, timeoutMs: number): Promise<void> {
  const args = [
    "-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages",
    "--model", process.env.MEMOR_FORGE_MODEL || MODEL.cli, "--effort", process.env.MEMOR_FORGE_EFFORT || "medium",
    "--no-session-persistence", "--strict-mcp-config", "--disable-slash-commands",
    "--tools", "Write,Edit,Read", "--permission-mode", "acceptEdits",
    "--append-system-prompt", system,
  ];
  const file = path.join(dir, "index.html");
  return new Promise((resolve, reject) => {
    const child = spawn(/*turbopackIgnore: true*/ findExe(), args, { cwd: dir, env: cliEnv(process.env.MEMOR_FORGE_BILLING !== "subscription"), windowsHide: true });
    let buf = "", err = "", failure = "";
    let toolName = "", partial = "", lastEmit = 0;
    const timer = setTimeout(() => { child.kill(); reject(new Error("Muhandis juda uzoq ishladi")); }, timeoutMs);
    const emitFile = () => {
      try {
        const html = readFileSync(/*turbopackIgnore: true*/ file, "utf8");
        onEvent({ type: "file", html, lines: html.split("\n").length });
      } catch { /* hali yo'q */ }
    };
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line) continue;
        let m: any; try { m = JSON.parse(line); } catch { continue; }
        if (m.type === "stream_event") {
          const ev = m.event;
          if (ev?.type === "content_block_start" && ev.content_block?.type === "tool_use") {
            toolName = ev.content_block.name; partial = "";
          } else if (ev?.type === "content_block_delta" && ev.delta?.type === "input_json_delta" && (toolName === "Write" || toolName === "Edit")) {
            partial += ev.delta.partial_json;
            const now = Date.now();
            if (now - lastEmit > 180) {
              lastEmit = now;
              const tail = decodeJsonTail(partial.slice(-900));
              onEvent({ type: "code", chars: partial.length, lines: (partial.match(/\\n/g) || []).length, tail });
            }
          } else if (ev?.type === "content_block_delta" && ev.delta?.type === "text_delta") {
            // muhandisning qisqa izohlari
          }
        } else if (m.type === "assistant") {
          for (const b of m.message?.content || []) {
            if (b.type === "text" && b.text?.trim()) onEvent({ type: "note", text: b.text.trim().slice(0, 400) });
            if (b.type === "tool_use") onEvent({ type: "tool", name: b.name, file: path.basename(String(b.input?.file_path || "")) });
          }
        } else if (m.type === "user") {
          // asbob natijasi: fayl o'zgargan bo'lsa jonli ko'rinishni yangilaymiz
          if (toolName === "Write" || toolName === "Edit") emitFile();
          toolName = "";
        } else if (m.type === "result" && m.is_error) {
          failure = String(m.result || m.subtype || "xato");
        }
      }
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (c: string) => { err += c; });
    child.on("error", (e) => { clearTimeout(timer); reject(e); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (failure) return reject(new Error(failure.slice(0, 300)));
      if (code !== 0 && !existsSync(/*turbopackIgnore: true*/ file)) return reject(new Error(err.slice(0, 300) || `Muhandis ${code} kod bilan to'xtadi`));
      resolve();
    });
    child.stdin.end(prompt);
  });
}

export async function forgeApp(doc: SystemDoc, onEvent: (e: ForgeEvent) => void, opts: { polish?: boolean } = {}): Promise<string> {
  const dir = path.join(os.tmpdir(), "memor-forge", doc.slug.replace(/[^a-z0-9-]/g, ""));
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "index.html");
  writeFileSync(path.join(dir, "MEMOR_SDK.md"), SDK_DOC.replace("__SLUG__", doc.slug), "utf8");
  writeFileSync(path.join(dir, "BIZNES.json"), JSON.stringify({ slug: doc.slug, egasi_aytgani: doc.prompt, dna: doc.dna, namuna_yozuvlar_soni: doc.records.length, namuna_yozuvlar: doc.records.slice(0, 12) }, null, 1), "utf8");
  if (existsSync(/*turbopackIgnore: true*/ file)) writeFileSync(file, "", "utf8");

  const brief = `${doc.dna.business.name} (${doc.dna.business.kind}) uchun ilovani yarating. Slug: ${doc.slug} — SDK skript tegida data-slug="${doc.slug}" bo'lsin. Egasining og'riqlari: ${doc.dna.business.pains.join("; ")}.\nShrift uchun boshlang'ich taklif (Google Fonts, xohlasangiz o'zgartiring): ${themeFor(doc.dna).fonts}`;
  onEvent({ type: "phase", id: "build", label: "Ilova yozilmoqda" });
  await runPass(dir, brief, ENGINEER_BRIEF, onEvent, 14 * 60_000);

  if (opts.polish === true) {
    onEvent({ type: "phase", id: "polish", label: "Ikkinchi tsikl: tanqid va sayqal" });
    await runPass(dir, "index.html ni ikkinchi tsiklda sayqallang.", POLISH_BRIEF, onEvent, 8 * 60_000);
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    onEvent({ type: "phase", id: "check", label: "Ilova tekshirilmoqda" });
    const html = existsSync(/*turbopackIgnore: true*/ file) ? readFileSync(/*turbopackIgnore: true*/ file, "utf8") : "";
    const c = checkApp(html, doc.slug);
    onEvent({ type: "check", ...c });
    if (c.ok) return html;
    onEvent({ type: "phase", id: "fix", label: "Topilgan xato tuzatilmoqda" });
    await runPass(dir, `index.html da tekshiruvchi xato topdi: ${c.detail}. Uni tuzating va faylni qayta tekshiring.`, POLISH_BRIEF, onEvent, 6 * 60_000);
  }
  const html = readFileSync(/*turbopackIgnore: true*/ file, "utf8");
  const c = checkApp(html, doc.slug);
  if (!c.ok) throw new Error(c.detail);
  return html;
}

/* ================= Tezkor muhandis: API oqimi, ilova ekranda jonli quriladi ================= */
import Anthropic from "@anthropic-ai/sdk";

const STREAM_RULES = `

## Ish tartibi (bu safar fayl tizimi yo'q)
- Javobingiz FAQAT bitta to'liq HTML hujjat: <!DOCTYPE html> bilan boshlanib </html> bilan tugaydi. Undan oldin ham, keyin ham hech qanday matn, izoh yoki \`\`\` belgisi bo'lmasin.
- Tartib muhim, chunki egasi ilova qanday paydo bo'layotganini ekranda jonli ko'radi: avval <head>; <head> ichidagi BIRINCHI narsa — egasiga qaratilgan bitta o'zbekcha gap: <!-- G'OYA: [bu biznes dunyosidan olingan asosiy vizual g'oya va nega, 25 so'zdan oshmasin] -->; keyin <style> (palitra, shriftlar, layout), keyin <body> markupi, eng oxirida <script>. CSS ixcham, takrorsiz.
- SDK: <script src="/memor-sdk.js" data-slug="SLUG"></script> ni o'z skriptingizdan oldin qo'shing.
- Hajm: 800-1200 qator, CSS va JS o'qiladigan formatda (siqilmagan). Barcha majburiy funksiyalar to'liq ishlasin; to'ldiruvchi kod yozmang.`;

export const fastForgeAvailable = () => !!process.env.ANTHROPIC_API_KEY;

export async function forgeAppFast(doc: SystemDoc, onEvent: (e: ForgeEvent) => void): Promise<string> {
  const client = new Anthropic();
  const sdk = SDK_DOC.replace("__SLUG__", doc.slug);
  const biz = JSON.stringify({ slug: doc.slug, egasi_aytgani: doc.prompt, dna: doc.dna, namuna_yozuvlar: doc.records.slice(0, 10) });
  const user = `MEMOR_SDK.md:\n${sdk}\n\nBIZNES.json:\n${biz}\n\n${doc.dna.business.name} (${doc.dna.business.kind}) uchun ilovani yarating. Egasining og'riqlari: ${doc.dna.business.pains.join("; ")}.\nShrift uchun boshlang'ich taklif (Google Fonts): ${themeFor(doc.dna).fonts}`;
  onEvent({ type: "phase", id: "build", label: "Ilova yozilmoqda" });
  onEvent({ type: "note", text: "Biznes dunyosini o'rganib, dizayn tanlayapti" });

  let fast = process.env.MEMOR_FORGE_FAST !== "0";
  const run = async (content = user) => {
    let html = "", last = 0, lastFile = 0, started = false;
    const stream = client.beta.messages.stream({
      model: process.env.MEMOR_FORGE_API_MODEL || MODEL.main,
      max_tokens: 48000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      ...(fast ? { speed: "fast" as const } : {}),
      system: [{ type: "text", text: ENGINEER_BRIEF.split("## Ish tartibi")[0] + STREAM_RULES.replace("SLUG", doc.slug), cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content }],
      output_config: { effort: (process.env.MEMOR_FORGE_API_EFFORT as "low" | "medium") || "medium" },
    });
    for await (const ev of stream) {
      if (ev.type !== "content_block_delta" || ev.delta.type !== "text_delta") continue;
      html += ev.delta.text;
      if (!started) { started = true; onEvent({ type: "note", text: "Dizayn tanlandi, kod yozilmoqda" }); }
      const now = Date.now();
      if (now - last > 900) {
        last = now;
        const clean = html.replace(/^[\s\S]*?(?=<!DOCTYPE|<html)/i, "");
        const lines = clean.split("\n").length;
        onEvent({ type: "code", chars: clean.length, lines, tail: clean.slice(-700) });
        if (now - lastFile < 2200) continue;
        lastFile = now;
        // Skript yozilayotganda yarim JS sahifani buzmasin: faqat skriptgacha bo'lgan qismni ko'rsatamiz
        const cut = clean.search(/<script(?![^>]*\bsrc=)[^>]*>(?![\s\S]*<\/script>[\s\S]*$)/i);
        onEvent({ type: "file", html: cut > 0 ? clean.slice(0, cut) + "</body></html>" : clean, lines });
      }
    }
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal") throw new Error("Muhandis bu so'rovni bajarmadi");
    return html.replace(/^[\s\S]*?(?=<!DOCTYPE|<html)/i, "").replace(/```\s*$/, "").trim();
  };
  let html: string;
  try { html = await run(); }
  catch (err) {
    if (fast && err instanceof Anthropic.BadRequestError && /speed|fast/i.test(err.message)) { fast = false; html = await run(); }
    else throw err;
  }
  onEvent({ type: "file", html, lines: html.split("\n").length });
  onEvent({ type: "phase", id: "check", label: "Ilova tekshirilmoqda" });
  let c = checkApp(html, doc.slug);
  onEvent({ type: "check", ...c });
  if (!c.ok) {
    // Bir marta o'zi tuzatadi: xatoni ko'rsatib, to'liq tuzatilgan hujjatni qayta yozdiramiz
    onEvent({ type: "phase", id: "fix", label: "Topilgan xato tuzatilmoqda" });
    onEvent({ type: "note", text: `Tekshiruvchi topdi: ${c.detail}` });
    html = await run(`${user}\n\nOldin yozilgan ilova:\n${html}\n\nTekshiruvchi xato topdi: ${c.detail}\nShu xatoni tuzatib, dizaynni saqlagan holda TO'LIQ HTML hujjatni qaytaring.`);
    onEvent({ type: "file", html, lines: html.split("\n").length });
    c = checkApp(html, doc.slug);
    onEvent({ type: "check", ...c });
    if (!c.ok) throw new Error(c.detail);
  }
  return html;
}
