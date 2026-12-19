import { getSystem } from "@/lib/store";
import { ownerAsk } from "@/lib/engine";

export const maxDuration = 120;

export async function POST(req: Request, ctx: RouteContext<"/api/s/[slug]/ask">) {
  const { slug } = await ctx.params;
  const { question } = (await req.json()) as { question: string };
  if (!question?.trim()) return Response.json({ error: "Savol bo'sh" }, { status: 400 });
  const doc = await getSystem(slug);
  if (!doc) return Response.json({ error: "Tizim topilmadi" }, { status: 404 });
  try {
    return Response.json(await ownerAsk(doc.dna, doc.records, question.trim()));
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Xato" }, { status: 500 });
  }
}
