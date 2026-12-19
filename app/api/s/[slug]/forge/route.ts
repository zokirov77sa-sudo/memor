import { getSystem, saveSystem } from "@/lib/store";
import { forgeApp, forgeAppFast, fastForgeAvailable } from "@/lib/forge";
import { engineAvailable } from "@/lib/engine-cli";
import { feed } from "@/lib/records";
import { sseResponse } from "@/lib/sse";

export const maxDuration = 300;

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
export function OPTIONS() { return new Response(null, { status: 204, headers: CORS }); }
const withCors = (r: Response) => { for (const [k, v] of Object.entries(CORS)) r.headers.set(k, v); return r; };

export async function POST(req: Request, ctx: RouteContext<"/api/s/[slug]/forge">) {
  const { slug } = await ctx.params;
  const { polish } = (await req.json().catch(() => ({}))) as { polish?: boolean };
  const doc = await getSystem(slug);
  if (!doc) return withCors(Response.json({ error: "Tizim topilmadi" }, { status: 404 }));
  if (!fastForgeAvailable() && !engineAvailable()) return withCors(Response.json({ error: "Muhandis faqat Me'mor studiyasida ishlaydi" }, { status: 501 }));

  return withCors(sseResponse(async (send) => {
    const t0 = Date.now();
    const beat = setInterval(() => send("ping", Math.round((Date.now() - t0) / 1000)), 15_000);
    const html = await (fastForgeAvailable() ? forgeAppFast(doc, (e) => send("forge", e)) : forgeApp(doc, (e) => send("forge", e), { polish })).finally(() => clearInterval(beat));
    const fresh = (await getSystem(slug)) || doc;
    const seconds = Math.round((Date.now() - t0) / 1000);
    fresh.app = { html, at: Date.now(), seconds, lines: html.split("\n").length };
    feed(fresh, `Me'mor muhandisi ${fresh.dna.business.name} uchun o'ziga xos ilovani yozdi (${fresh.app.lines} qator)`, "system");
    await saveSystem(fresh);
    send("done", { url: `/a/${slug}`, seconds, lines: fresh.app.lines });
  }));
}
