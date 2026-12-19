import { getSystem } from "@/lib/store";

export async function GET(_req: Request, ctx: RouteContext<"/a/[slug]">) {
  const { slug } = await ctx.params;
  const doc = await getSystem(slug);
  if (!doc) return new Response("Tizim topilmadi", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  if (!doc.app?.html) return Response.redirect(new URL(`/s/${slug}`, _req.url), 302);
  const pill = `<a href="/s/${slug}?classic" id="memor-full" title="To'liq tizim: jarayonlar, jamoa, qonunlar, tizimni o'zgartirish" style="position:fixed;left:14px;bottom:14px;z-index:2147483646;display:flex;align-items:center;gap:7px;padding:7px 12px 7px 9px;border-radius:999px;background:#10265A;color:#E3EAF7;font:600 12.5px/1 system-ui,sans-serif;text-decoration:none;box-shadow:0 4px 14px rgba(0,0,0,.25);opacity:.88"><svg width="13" height="13" viewBox="0 0 100 100" fill="#F5B82E" aria-hidden="true"><path fill-rule="evenodd" d="M6,6H94V94H6Z M31,94V56A38,38 0 0 1 50,23.1A38,38 0 0 1 69,56V94Z"/></svg>To&#39;liq tizim</a><style>@media(max-width:700px){#memor-full{bottom:auto;top:10px;left:auto;right:10px;padding:6px 10px 6px 8px}}#memor-full:hover{opacity:1}</style>`;
  const html = /<\/body>/i.test(doc.app.html) ? doc.app.html.replace(/<\/body>(?![\s\S]*<\/body>)/i, pill + "</body>") : doc.app.html + pill;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
