/**
 * Odamdek o'zbekcha ovoz. Microsoft Edge'da tabiiy (Natural) o'zbekcha ovozlar bor:
 * Madina va Sardor. Avval shularni, keyin istalgan o'zbekcha, keyin tabiiy turkcha ovozni tanlaydi.
 */
const score = (v: SpeechSynthesisVoice) =>
  (/^uz/i.test(v.lang) ? 100 : /^tr/i.test(v.lang) ? 40 : 0) +
  (/natural|online|neural/i.test(v.name) ? 20 : 0) +
  (/madina/i.test(v.name) ? 5 : 0);

export function bestVoice(): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === "undefined") return null;
  const vs = speechSynthesis.getVoices().filter((v) => score(v) >= 40);
  return vs.sort((a, b) => score(b) - score(a))[0] || null;
}

/** Ovozlar ro'yxati kech yuklanadi: tayyor bo'lguncha qisqa kutadi. */
async function voiceReady(): Promise<SpeechSynthesisVoice | null> {
  if (typeof speechSynthesis === "undefined") return null;
  if (speechSynthesis.getVoices().length) return bestVoice();
  await new Promise<void>((r) => { speechSynthesis.addEventListener("voiceschanged", () => r(), { once: true }); setTimeout(r, 1500); });
  return bestVoice();
}

let audio: HTMLAudioElement | null = null;

/** Gapiradi: avval serverdagi tabiiy ovoz (Madina), bo'lmasa brauzerdagi o'zbekcha ovoz, u ham bo'lmasa jim. */
export async function speakUz(text: string, _strict = true) {
  if (typeof window === "undefined" || !text) return;
  const t = text.replace(/\bmln\b/g, "million").replace(/\bmlrd\b/g, "milliard");
  try {
    const r = await fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: t }) });
    if (r.ok) {
      const url = URL.createObjectURL(await r.blob());
      audio?.pause(); if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
      audio = new Audio(url); await audio.play(); return;
    }
  } catch { /* brauzer ovoziga o'tamiz */ }
  if (typeof speechSynthesis === "undefined") return;
  const v = await voiceReady();
  if (!v || !/^uz/i.test(v.lang) && !/natural|online|neural/i.test(v.name)) return; // robot ovozdan jimlik yaxshi
  const u = new SpeechSynthesisUtterance(t);
  u.voice = v; u.lang = v.lang;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
