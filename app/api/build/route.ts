import { architect } from "@/lib/engine";
import { replayOn, replayArchitect } from "@/lib/replay";
import { validate } from "@/lib/validate";
import { saveSystem, slugTaken } from "@/lib/store";
import { sampleToRecords, toSlug, rid } from "@/lib/records";
import { sseResponse } from "@/lib/sse";
import type { SystemDoc } from "@/lib/dna";

export const maxDuration = 300;

type Body = { description: string; answers?: { q: string; a: string }[] };

export async function POST(req: Request) {
  const { description, answers = [] } = (await req.json()) as Body;
  const brief =
    `Biznes egasining og'zaki tavsifi:\n"""${description}"""\n\n` +
    (answers.length ? `Aniqlashtiruvchi savollarga javoblar:\n${answers.map((x) => `- ${x.q} — ${x.a}`).join("\n")}\n\n` : "") +
    `Bugungi sana: ${new Date().toISOString().slice(0, 10)}. Shu biznes uchun Biznes DNK'ni loyihalang.`;

  return sseResponse(async (send) => {
    const t0 = Date.now();
    send("stage", { id: "design" });
    let dna = replayOn() ? await replayArchitect((chunk) => send("delta", chunk)) : await architect(brief, (chunk) => send("delta", chunk));

    send("stage", { id: "verify" });
    let v = validate(dna);
    send("checks", v.checks);
    if (v.fatal.length) {
      send("stage", { id: "repair", note: v.fatal });
      dna = await architect(brief, (chunk) => send("delta", chunk), v.fatal.join("\n"));
      v = validate(dna);
      send("checks", v.checks);
      if (v.fatal.length) throw new Error("Loyiha tekshiruvdan o'tmadi: " + v.fatal.join("; "));
    }

    send("stage", { id: "deploy" });
    let slug = toSlug(v.dna.business.name);
    if (await slugTaken(slug)) slug = `${slug}-${rid().slice(0, 4)}`;
    const doc: SystemDoc = {
      slug, createdAt: Date.now(), version: 1, buildSeconds: Math.round((Date.now() - t0) / 1000),
      prompt: description, dna: v.dna, records: sampleToRecords(v.dna),
      feed: [{ id: rid(), at: Date.now(), text: "Tizim Me'mor tomonidan qurildi va ishga tushirildi", source: "system" }],
      history: [{ version: 1, at: Date.now(), note: "Birinchi versiya" }],
    };
    await saveSystem(doc);
    send("done", { slug, seconds: doc.buildSeconds, dna: v.dna });
  });
}
