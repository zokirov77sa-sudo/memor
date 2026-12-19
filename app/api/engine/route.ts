import { kvGet, kvSet } from "@/lib/store";
import { engineAvailable } from "@/lib/engine-cli";
import { fastForgeAvailable } from "@/lib/forge";

/**
 * Muhandis qayerda ishlaydi: Me'mor studiyasi (noutbuk) o'zida; internetdagi sayt esa
 * studiya tunnel orqali ro'yxatdan o'tgan bo'lsa, o'shanga yo'naltiradi.
 */
export async function GET() {
  // API kaliti bor joyda tezkor muhandis shu serverning o'zida ishlaydi
  if (fastForgeAvailable()) return Response.json({ forge: "" }, { headers: { "Access-Control-Allow-Origin": "*" } });
  if (!process.env.VERCEL) return Response.json({ forge: engineAvailable() ? "" : null }, { headers: { "Access-Control-Allow-Origin": "*" } });
  const url = await kvGet("forge-url");
  if (!url) return Response.json({ forge: null });
  try {
    const r = await fetch(`${url}/api/engine`, { signal: AbortSignal.timeout(3500), cache: "no-store" });
    const j = (await r.json()) as { forge: string | null };
    return Response.json({ forge: j.forge === null ? null : url });
  } catch { return Response.json({ forge: null }); }
}

/** Faqat studiyaning o'zi (noutbuk) tunnel manzilini yozadi. */
export async function POST(req: Request) {
  if (process.env.VERCEL) return Response.json({ error: "ruxsat yo'q" }, { status: 403 });
  const host = new URL(req.url).hostname;
  if (host !== "localhost" && host !== "127.0.0.1") return Response.json({ error: "ruxsat yo'q" }, { status: 403 });
  const { url } = (await req.json()) as { url: string };
  if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(url)) return Response.json({ error: "manzil noto'g'ri" }, { status: 400 });
  await kvSet("forge-url", url);
  return Response.json({ ok: true });
}
