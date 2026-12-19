import { getSystem, saveSystem, kvGet, kvSet, latestSlug } from "./store";
import { botParse } from "./engine";
import { applyBotAction, feed } from "./records";

/**
 * Haqiqiy Telegram bot: xodim yoki hakam telefondan yozadi — tizimga shu soniyada tushadi.
 * Mahalliy studiyada long polling bilan ishlaydi (ochiq manzil shart emas).
 */
import { readFileSync } from "fs";
import path from "path";
/** Token: muhitdan, bo'lmasa .env.local dan (server qayta ishga tushmasa ham ulanadi). */
const token = () => {
  if (process.env.TELEGRAM_BOT_TOKEN) return process.env.TELEGRAM_BOT_TOKEN;
  try {
    const m = /^TELEGRAM_BOT_TOKEN=(.+)$/m.exec(readFileSync(/*turbopackIgnore: true*/ path.join(process.cwd(), ".env.local"), "utf8"));
    return m ? m[1].trim().replace(/^\uFEFF/, "") : "";
  } catch { return ""; }
};
export const hasToken = () => !!token();
const api = (method: string, body?: unknown) =>
  fetch(`https://api.telegram.org/bot${token()}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}),
  }).then((r) => r.json());

let me: { username: string } | null = null;
export async function botInfo() {
  if (!token()) return null;
  if (!me) { const r = await api("getMe"); if (r.ok) me = { username: r.result.username }; }
  return me;
}

type Update = { update_id: number; message?: { chat: { id: number }; from?: { first_name?: string }; text?: string } };

async function handle(u: Update) {
  const m = u.message;
  if (!m?.text) return;
  const chat = m.chat.id;
  const who = m.from?.first_name || "Xodim";
  const start = /^\/start(?:\s+(\S+))?/.exec(m.text);
  if (start) {
    const slug = start[1] || (await latestSlug());
    const doc = slug ? await getSystem(slug) : null;
    if (!doc) { await api("sendMessage", { chat_id: chat, text: "Tizim topilmadi. QR koddagi havola orqali qayta kiring." }); return; }
    await kvSet(`tg:${chat}`, doc.slug);
    const ex = doc.dna.bot.commands.slice(0, 3).map((c) => `• ${c.example}`).join("\n");
    await api("sendMessage", { chat_id: chat, text: `Assalomu alaykum, ${who}! Siz «${doc.dna.business.name}» tizimiga ulandingiz.\n\nIshingizni oddiy gap bilan yozing, men tizimga kiritaman. Masalan:\n${ex}` });
    return;
  }
  const slug = (await kvGet(`tg:${chat}`)) || (await latestSlug());
  const doc = slug ? await getSystem(slug) : null;
  if (!doc) { await api("sendMessage", { chat_id: chat, text: "Avval /start bosing." }); return; }
  await api("sendChatAction", { chat_id: chat, action: "typing" });
  try {
    const action = await botParse(doc.dna, doc.records, who, m.text);
    if (action.action === "create" || action.action === "update") {
      const r = applyBotAction(doc, action, `${who} (Telegram)`);
      if (!r) feed(doc, `${who} (Telegram): ${m.text}`, "bot");
    } else feed(doc, `${who} (Telegram) so'radi: ${m.text}`, "bot");
    await saveSystem(doc);
    await api("sendMessage", { chat_id: chat, text: action.reply });
  } catch (e) {
    await api("sendMessage", { chat_id: chat, text: "Hozir javob bera olmadim, birozdan keyin qayta yozing." });
    console.error(e);
  }
}

const g = globalThis as unknown as { __memorTg?: boolean };
export function startPolling() {
  if (!token() || g.__memorTg) return;
  g.__memorTg = true;
  let offset = 0;
  (async () => {
    await api("deleteWebhook", { drop_pending_updates: true });
    console.log("[memor] Telegram bot ishga tushdi");
    for (;;) {
      try {
        const r = await api("getUpdates", { offset, timeout: 25, allowed_updates: ["message"] });
        if (r.ok) for (const u of r.result as Update[]) { offset = u.update_id + 1; handle(u).catch(console.error); }
        else await new Promise((res) => setTimeout(res, 3000));
      } catch { await new Promise((res) => setTimeout(res, 3000)); }
    }
  })();
}
