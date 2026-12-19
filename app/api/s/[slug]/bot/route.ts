import { getSystem, saveSystem } from "@/lib/store";
import { botParse } from "@/lib/engine";
import { applyBotAction } from "@/lib/records";

export const maxDuration = 60;

export async function POST(req: Request, ctx: RouteContext<"/api/s/[slug]/bot">) {
  const { slug } = await ctx.params;
  const { text, role = "Xodim" } = (await req.json()) as { text: string; role?: string };
  const doc = await getSystem(slug);
  if (!doc) return Response.json({ error: "Tizim topilmadi" }, { status: 404 });
  try {
    const action = await botParse(doc.dna, doc.records, role, text);
    const record = applyBotAction(doc, action, role);
    await saveSystem(doc);
    return Response.json({ reply: action.reply, action: action.action, recordId: record?.id ?? null, doc });
  } catch (err) {
    console.error(err);
    return Response.json({ reply: "Kechirasiz, hozir javob bera olmadim. Yana bir bor yozing.", action: "none", doc }, { status: 200 });
  }
}
