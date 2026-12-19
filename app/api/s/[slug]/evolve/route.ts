import { getSystem, saveSystem } from "@/lib/store";
import { evolve } from "@/lib/engine";
import { validate } from "@/lib/validate";
import { feed } from "@/lib/records";
import { sseResponse } from "@/lib/sse";
import { after } from "next/server";
import { forgeAppFast, fastForgeAvailable } from "@/lib/forge";

export const maxDuration = 300;

export async function POST(req: Request, ctx: RouteContext<"/api/s/[slug]/evolve">) {
  const { slug } = await ctx.params;
  const { request } = (await req.json()) as { request: string };
  const doc = await getSystem(slug);
  if (!doc) return Response.json({ error: "Tizim topilmadi" }, { status: 404 });

  return sseResponse(async (send) => {
    send("stage", { id: "design" });
    const out = await evolve(doc.dna, request, (c) => send("delta", c));
    send("stage", { id: "verify" });
    const v = validate(out.dna);
    send("checks", v.checks);
    if (v.fatal.length) throw new Error("O'zgarish tekshiruvdan o'tmadi: " + v.fatal.join("; "));
    // Yangi maydonlar uchun namunadagi qiymatlarni mavjud yozuvlarga ko'chirish
    const before = new Set(doc.dna.entities.flatMap((e) => e.fields.map((f) => `${e.id}.${f.id}`)));
    for (const s of v.dna.sample) {
      const recs = doc.records.filter((r) => r.entity === s.entity);
      s.rows.forEach((row, i) => {
        const r = recs[i]; if (!r) return;
        for (const c of row.cells) if (!before.has(`${s.entity}.${c.f}`) && r.values[c.f] === undefined) r.values[c.f] = c.v;
      });
    }
    doc.dna = v.dna;
    doc.version += 1;
    doc.history.unshift({ version: doc.version, at: Date.now(), note: out.change });
    feed(doc, `Tizim yangilandi (v${doc.version}): ${out.change}`, "system");
    await saveSystem(doc);
    send("done", { version: doc.version, change: out.change, doc });
    // O'ziga xos ilovasi bo'lsa, yangi tuzilmaga moslab fonda qayta yoziladi (eski ilova shu paytgacha ishlayveradi)
    if (doc.app?.html && fastForgeAvailable()) {
      const version = doc.version;
      const job = async () => {
        try {
          const t0 = Date.now();
          const fresh0 = await getSystem(slug);
          if (!fresh0 || fresh0.version !== version) return;
          const html = await forgeAppFast(fresh0, () => {});
          const fresh = await getSystem(slug);
          if (!fresh || fresh.version !== version) return;
          fresh.app = { html, at: Date.now(), seconds: Math.round((Date.now() - t0) / 1000), lines: html.split("\n").length };
          feed(fresh, `Me'mor muhandisi ilovani v${version} ga moslab qayta yozdi (${fresh.app.lines} qator)`, "system");
          await saveSystem(fresh);
        } catch (e) { console.error("ilova qayta yozilmadi", e); }
      };
      try { after(job); } catch { void job(); }
    }
  });
}
