/**
 * Odamdek o'zbekcha ovoz: Microsoft Azure Speech (uz-UZ-MadinaNeural / SardorNeural).
 * Kalit bo'lmasa 501 qaytaradi — brauzer o'zbekcha ovozi bo'lsa o'shani ishlatadi, bo'lmasa jim turadi.
 */
const esc = (t: string) => t.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

export async function POST(req: Request) {
  const key = process.env.AZURE_SPEECH_KEY, region = process.env.AZURE_SPEECH_REGION;
  if (!key || !region) return new Response(null, { status: 501 });
  const { text, voice } = (await req.json().catch(() => ({}))) as { text?: string; voice?: string };
  const t = String(text || "").slice(0, 900).trim();
  if (!t) return new Response(null, { status: 400 });
  const name = voice === "sardor" ? "uz-UZ-SardorNeural" : "uz-UZ-MadinaNeural";
  const ssml = `<speak version="1.0" xml:lang="uz-UZ"><voice name="${name}"><prosody rate="0%">${esc(t)}</prosody></voice></speak>`;
  const r = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: { "Ocp-Apim-Subscription-Key": key, "Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3", "User-Agent": "memor" },
    body: ssml,
  });
  if (!r.ok) return new Response(null, { status: 502 });
  return new Response(r.body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
}
