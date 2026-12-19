import { botInfo, startPolling, hasToken } from "@/lib/telegram";

export async function GET() {
  if (hasToken() && !process.env.VERCEL) startPolling();
  const info = await botInfo().catch(() => null);
  return Response.json({ username: info?.username || null });
}
