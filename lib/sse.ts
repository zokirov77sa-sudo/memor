/** Server-Sent Events: jarayonni brauzerga jonli uzatish. */
export function sseResponse(run: (send: (event: string, data: unknown) => void) => Promise<void>) {
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      // Brauzer sahifadan chiqib ketsa ham ish to'xtamaydi: yuborish xatosi yutiladi.
      let open = true;
      const send = (event: string, data: unknown) => {
        if (!open) return;
        try { controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)); } catch { open = false; }
      };
      try {
        await run(send);
      } catch (err) {
        console.error(err);
        send("error", { message: err instanceof Error ? err.message : "Kutilmagan xato" });
      } finally {
        if (open) try { controller.close(); } catch { /* yopilgan */ }
      }
    },
    cancel() { /* mijoz uzildi — ish davom etadi */ },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" },
  });
}
