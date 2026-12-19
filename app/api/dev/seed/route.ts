import { validate } from "@/lib/validate";
import { saveSystem } from "@/lib/store";
import { sampleToRecords, rid } from "@/lib/records";
import { BlueprintSchema, type SystemDoc } from "@/lib/dna";
import fixture from "@/fixtures/mebel.json";

/** Faqat ishlab chiqish uchun: tayyor namunaviy tizimni yuklaydi. */
export async function GET() {
  if (process.env.NODE_ENV === "production") return new Response("Not found", { status: 404 });
  const v = validate(BlueprintSchema.parse(fixture));
  const doc: SystemDoc = {
    slug: "usta-mebel-demo", createdAt: Date.now(), version: 1, buildSeconds: 107, prompt: "fixture",
    dna: v.dna, records: sampleToRecords(v.dna),
    feed: [{ id: rid(), at: Date.now(), text: "Tizim Me'mor tomonidan qurildi va ishga tushirildi", source: "system" }],
    history: [{ version: 1, at: Date.now(), note: "Birinchi versiya" }],
  };
  await saveSystem(doc);
  return Response.json({ ok: true, checks: v.checks, fatal: v.fatal });
}
