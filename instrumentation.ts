export async function register() {
  // Mahalliy studiyada Telegram bot: token paydo bo'lishi bilan long polling boshlanadi
  if (process.env.NEXT_RUNTIME === "nodejs" && !process.env.VERCEL) {
    const { startPolling, hasToken } = await import("./lib/telegram");
    const tick = () => { if (hasToken()) startPolling(); };
    tick();
    setInterval(tick, 4000);
  }
}
