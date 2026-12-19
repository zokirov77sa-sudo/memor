import { getSystem, saveSystem } from "@/lib/store";
import { feed, rid, titleOf } from "@/lib/records";
import type { RecordRow } from "@/lib/dna";

export async function GET(_req: Request, ctx: RouteContext<"/api/s/[slug]">) {
  const { slug } = await ctx.params;
  const doc = await getSystem(slug);
  if (!doc) return Response.json({ error: "Tizim topilmadi" }, { status: 404 });
  return Response.json(doc, { headers: { "Cache-Control": "no-store" } });
}

type Op =
  | { op: "upsert"; record: Pick<RecordRow, "entity" | "values"> & { id?: string } }
  | { op: "delete"; id: string };

export async function POST(req: Request, ctx: RouteContext<"/api/s/[slug]">) {
  const { slug } = await ctx.params;
  const doc = await getSystem(slug);
  if (!doc) return Response.json({ error: "Tizim topilmadi" }, { status: 404 });
  const body = (await req.json()) as Op;
  if (body.op === "upsert") {
    const now = Date.now();
    const existing = body.record.id && doc.records.find((r) => r.id === body.record.id);
    if (existing) {
      existing.values = body.record.values; existing.updatedAt = now;
      feed(doc, `Panel: ${titleOf(doc.dna, existing)} yangilandi`, "panel");
    } else {
      const r: RecordRow = { id: rid(), entity: body.record.entity, values: body.record.values, createdAt: now, updatedAt: now };
      doc.records.push(r);
      feed(doc, `Panel: yangi yozuv — ${titleOf(doc.dna, r)}`, "panel");
    }
  } else if (body.op === "delete") {
    doc.records = doc.records.filter((r) => r.id !== body.id);
  }
  await saveSystem(doc);
  return Response.json(doc);
}
