"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { speakUz } from "@/lib/voice";
import { useSpeech } from "@/lib/useSpeech";
import { parsePartial } from "@/lib/partial";
import { clock } from "@/lib/format";
import type { Blueprint } from "@/lib/dna";
import type { Check } from "@/lib/validate";

type Phase = "intake" | "interview" | "build" | "done";
type Stage = "design" | "verify" | "repair" | "forge" | "deploy";
type ForgeState = { phase: string; notes: string[]; tail: string; chars: number; lines: number; html: string; tools: number; check?: { ok: boolean; detail: string } };
const FORGE0: ForgeState = { phase: "", notes: [], tail: "", chars: 0, lines: 0, html: "", tools: 0 };
type Qs = { understood: string[]; questions: { q: string; options: string[] }[] };

const SAMPLES = [
  { label: "Mebel sexi", text: "Bizning mebel sexi bor, 12 ta usta ishlaydi. Buyurtmani Instagram va Telegramdan olamiz, oldindan 50 foiz to'lov olamiz. Oshxona garnituri, shkaf, yotoqxona to'plamlari qilamiz. Eng katta muammo — buyurtmalar kechikadi, qaysi bosqichda ekanini bilmayman, material qachon tugashini ham oldindan bilmayman." },
  { label: "Qurilish mollari do'koni", text: "Chilonzorda qurilish mollari do'konim bor, ikkita filial. Ustalarga va brigadalarga ko'p nasiyaga beramiz, kim qancha qarzligini daftarda yozamiz, yo'qolib ketadi. Sement, gips, armatura ombordan ketadi, qoldiqni bilmaymiz. Kassada uch kishi ishlaydi." },
  { label: "O'quv markazi", text: "Bizda ingliz tili va matematika bo'yicha o'quv markazi, 300 ga yaqin o'quvchi, 14 ta o'qituvchi. Oylik to'lovlarni kim to'lagan, kim to'lamaganini kuzatish qiyin, ota-onalarga eslatish ham qo'lda. Davomat qog'ozda, sinov darsiga kelganlarni sotuvga aylantirolmayapmiz." },
];

const STAGES: { id: Stage | "interview"; label: string }[] = [
  { id: "interview", label: "Intervyu" },
  { id: "design", label: "Loyihalash" },
  { id: "verify", label: "Tekshiruv" },
  { id: "forge", label: "Ilovani yozish" },
  { id: "deploy", label: "Internetga joylash" },
];

export default function Studio() {
  const [phase, setPhase] = useState<Phase>("intake");
  const [text, setText] = useState("");
  const [qs, setQs] = useState<Qs | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stage, setStage] = useState<Stage>("design");
  const [raw, setRaw] = useState("");
  const [checks, setChecks] = useState<Check[]>([]);
  const [result, setResult] = useState<{ slug: string; seconds: number; dna: Blueprint; app?: boolean; appSeconds?: number; appLines?: number } | null>(null);
  const [forge, setForge] = useState<ForgeState>(FORGE0);
  const [t0, setT0] = useState(0);
  const [now, setNow] = useState(0);
  const [deployStep, setDeployStep] = useState(0);

  const speech = useSpeech((chunk) => setText((t) => (t ? t.replace(/\s*$/, " ") : "") + chunk));

  useEffect(() => {
    if (phase !== "build") return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [phase]);

  const live = useMemo(() => (raw ? parsePartial<Partial<Blueprint>>(raw) : null), [raw]);
  const elapsed = t0 ? Math.max(0, Math.round(((result ? t0 + result.seconds * 1000 : now) - t0) / 1000)) : 0;

  async function toInterview() {
    if (speech.listening) speech.stop();
    const description = text.trim();
    if (description.length < 15) { setError("Biznesingiz haqida 2-3 jumla gapirib bering."); return; }
    setError(""); setBusy(true);
    try {
      const res = await fetch("/api/interview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ description }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setQs(data); setAnswers({}); setPhase("interview");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Xato");
    } finally { setBusy(false); }
  }

  async function build() {
    setPhase("build"); setStage("design"); setRaw(""); setChecks([]); setResult(null); setError(""); setDeployStep(0); setForge(FORGE0);
    const start = Date.now(); setT0(start); setNow(start);
    const payload = {
      description: text.trim(),
      answers: qs ? qs.questions.map((q, i) => ({ q: q.q, a: answers[i] })).filter((x) => x.a) : [],
    };
    try {
      const res = await fetch("/api/build", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!res.body) throw new Error("Aloqa uzildi");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "", acc = "", last = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, idx); buf = buf.slice(idx + 2);
          const ev = /^event: (.*)$/m.exec(block)?.[1];
          const data = JSON.parse(/^data: (.*)$/m.exec(block)?.[1] || "null");
          if (ev === "delta") {
            acc += data;
            if (Date.now() - last > 180) { setRaw(acc); last = Date.now(); }
          } else if (ev === "stage") {
            setRaw(acc);
            if (data.id === "repair") acc = "";
            setStage(data.id);
          } else if (ev === "checks") setChecks(data);
          else if (ev === "done") {
            setRaw(acc);
            setStage("deploy");
            for (let s = 1; s <= 4; s++) { await new Promise((r) => setTimeout(r, 380)); setDeployStep(s); }
            setResult({ ...data, seconds: Math.round((Date.now() - start) / 1000) }); setPhase("done");
            try {
              const mine = JSON.parse(localStorage.getItem("memor:mine") || "[]") as { slug: string; name: string; at: number }[];
              localStorage.setItem("memor:mine", JSON.stringify([{ slug: data.slug, name: data.dna.business.name, at: Date.now() }, ...mine.filter((m) => m.slug !== data.slug)].slice(0, 8)));
            } catch { /* xotira yopiq */ }
            // Tizim tayyor. Endi muhandis shu biznes uchun alohida ilovani ko'z oldida yozadi.
            runForge(data.slug).then((app) => { if (app.app) setResult((r) => (r ? { ...r, ...app } : r)); });
          } else if (ev === "error") throw new Error(data.message);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Xato");
    }
  }

  /** Muhandis: shu biznes uchun o'ziga xos ilovani yozadi. Ishlamasa, tayyor runtime bilan davom etamiz. */
  async function runForge(slug: string): Promise<{ app?: boolean; appSeconds?: number; appLines?: number }> {
    setForge({ ...FORGE0, phase: "Muhandis ishga tushmoqda" });
    try {
      const eng = (await fetch("/api/engine", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ forge: null }))) as { forge: string | null };
      if (eng.forge === null) { setForge(FORGE0); return {}; }
      const res = await fetch(`${eng.forge}/api/s/${slug}/forge`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (!res.ok || !res.body) return {};
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = ""; let out = {};
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = /^event: (.*)$/m.exec(block)?.[1];
          const data = JSON.parse(/^data: (.*)$/m.exec(block)?.[1] || "null");
          if (ev === "forge") {
            setForge((f) => {
              switch (data.type) {
                case "phase": return { ...f, phase: data.label };
                case "note": return { ...f, notes: [data.text, ...f.notes].slice(0, 4) };
                case "code": return { ...f, tail: data.tail, chars: f.chars + 0, lines: Math.max(f.lines, data.lines) };
                case "file": return { ...f, html: data.html, lines: data.lines };
                case "tool": return { ...f, tools: f.tools + 1 };
                case "check": return { ...f, check: { ok: data.ok, detail: data.detail } };
                default: return f;
              }
            });
          } else if (ev === "done") { out = { app: true, appSeconds: data.seconds, appLines: data.lines }; setForge((f) => ({ ...f, phase: "" })); }
          else if (ev === "error") { setForge((f) => ({ ...f, phase: "Muhandis to'xtadi: " + data.message })); await new Promise((r) => setTimeout(r, 1800)); }
        }
      }
      return out;
    } catch { setForge(FORGE0); return {}; }
  }

  function reset() {
    setPhase("intake"); setText(""); setQs(null); setResult(null); setRaw(""); setChecks([]); setError("");
  }

  return (
    <main className="studio">
      <header className="st-top">
        <button className="st-brand" onClick={reset} aria-label="Bosh sahifa">
          <Girih size={26} /> <span>Me&rsquo;mor</span>
        </button>
        {phase !== "intake" && phase !== "done" && <Pipeline phase={phase} stage={stage} />}
        {phase === "build" && <div className="st-timer" aria-live="off">{clock(elapsed)}</div>}
      </header>

      {phase === "intake" && (
        <section className="st-intake">
          <div className="st-copy">
            <h1>Biznesingizni aytib bering.<br /><b>Tizimini biz quramiz.</b></h1>
            <p className="st-lede">Bir daqiqa o&lsquo;z so&lsquo;zlaringiz bilan gapiring: nima qilasiz, kimlar ishlaydi, nimadan qiynalasiz. Me&rsquo;mor biznesingiz uchun boshqaruv tizimini loyihalaydi, tekshiradi va internetga joylaydi.</p>
            <div className="st-input">
              <textarea
                value={text + (speech.interim ? (text ? " " : "") + speech.interim : "")}
                onChange={(e) => setText(e.target.value)}
                placeholder="Masalan: Bizning mebel sexi bor, 12 ta usta ishlaydi…"
                rows={5}
                aria-label="Biznes tavsifi"
              />
              <div className="st-input-bar">
                <span className="st-samples">
                  {SAMPLES.map((s) => (
                    <button key={s.label} className="chip" onClick={() => setText(s.text)}>{s.label}</button>
                  ))}
                </span>
                <button className="st-go" disabled={busy || text.trim().length < 15} onClick={toInterview}>
                  {busy ? "Tahlil qilinmoqda…" : "Davom etish"}
                </button>
              </div>
            </div>
            {(error || speech.error) && <p className="st-err" role="alert">{error || speech.error}</p>}
            <MySystems />
          </div>
          <div className="st-mic-wrap">
            <button
              className={`st-mic ${speech.listening ? "on" : ""}`}
              onClick={() => (speech.listening ? speech.stop() : speech.start())}
              disabled={!speech.supported}
              aria-pressed={speech.listening}
              aria-label={speech.listening ? "Yozishni to'xtatish" : "Gapirishni boshlash"}
            >
              <Girih size={420} ornate />
              <span className="st-mic-core"><MicIcon /></span>
            </button>
            <p className="st-mic-hint">
              {!speech.supported ? "Bu brauzerda ovoz yo'q — matn bilan yozing" : speech.listening ? "Tinglayapman… tugatsangiz, yana bosing" : "Gapirish uchun bosing"}
            </p>
          </div>
        </section>
      )}

      {phase === "interview" && qs && (
        <section className="st-interview">
          <div className="st-understood">
            <h2>Tushunganlarim</h2>
            <ul>{qs.understood.map((u) => <li key={u}>{u}</li>)}</ul>
          </div>
          <div className="st-questions">
            <h2>Aniqlashtirib olay</h2>
            {qs.questions.map((q, i) => (
              <fieldset key={q.q} className="st-q">
                <legend>{q.q}</legend>
                <div>
                  {q.options.map((o) => (
                    <button key={o} className={`opt ${answers[i] === o ? "sel" : ""}`} aria-pressed={answers[i] === o}
                      onClick={() => setAnswers((a) => ({ ...a, [i]: o }))}>{o}</button>
                  ))}
                </div>
              </fieldset>
            ))}
            <div className="st-actions">
              <button className="ghost" onClick={() => setPhase("intake")}>Orqaga</button>
              <button className="st-go" onClick={build}>Tizimni qurish</button>
            </div>
          </div>
        </section>
      )}

      {phase === "build" && stage === "forge" && <Forge f={forge} name={live?.business?.name || ""} />}

      {phase === "build" && stage !== "forge" && (
        <section className="st-build">
          <Canvas dna={live} stage={stage} />
          <aside className="st-side">
            <h2>Tekshiruvchi</h2>
            {checks.length === 0 ? (
              <p className="muted">{stage === "design" ? "Loyiha chizilmoqda. Tugashi bilan har bir qoida tekshiriladi." : "Tekshirilmoqda…"}</p>
            ) : (
              <ul className="checks">
                {checks.map((c, i) => (
                  <li key={c.id} className={c.ok ? "ok" : "bad"} style={{ animationDelay: `${i * 70}ms` }}>
                    <span>{c.label}</span>
                    {c.fixed > 0 && <em>{c.fixed} ta tuzatildi</em>}
                  </li>
                ))}
              </ul>
            )}
            {stage === "deploy" && (
              <ul className="deploy">
                {["Ma'lumotlar bazasi yaratildi", "Namuna ma'lumotlar yuklandi", "Telegram bot sozlandi", "Internet manzili ishga tushdi"].map((d, i) => (
                  <li key={d} className={deployStep > i ? "ok" : ""}>{d}</li>
                ))}
              </ul>
            )}
            {error && (
              <div className="st-err" role="alert">
                {error}
                <button className="ghost" onClick={build}>Qayta qurish</button>
              </div>
            )}
          </aside>
        </section>
      )}

      {phase === "done" && result && <Done result={result} onAgain={reset} forge={forge} />}
    </main>
  );
}

function Pipeline({ phase, stage }: { phase: Phase; stage: Stage }) {
  const order = ["interview", "design", "verify", "forge", "deploy"];
  const cur = phase === "interview" ? 0 : order.indexOf(stage === "repair" ? "design" : stage);
  return (
    <ol className="st-pipe" aria-label="Jarayon bosqichlari">
      {STAGES.map((s, i) => (
        <li key={s.id} className={i < cur ? "done" : i === cur ? "on" : ""} aria-current={i === cur ? "step" : undefined}>
          <span className="n">{i + 1}</span>{stage === "repair" && s.id === "design" ? "Qayta loyihalash" : s.label}
        </li>
      ))}
    </ol>
  );
}

function Canvas({ dna, stage }: { dna: Partial<Blueprint> | null; stage: Stage }) {
  const entities = dna?.entities || [];
  const wf = dna?.workflows?.[0];
  return (
    <div className="st-canvas">
      <div className="cv-head">
        <h2>{dna?.business?.name || "Biznes DNK"}</h2>
        <p>{dna?.business?.summary || (stage === "design" ? "Biznes tuzilmasi chizilmoqda…" : "")}</p>
      </div>
      <div className="cv-grid">
        {entities.map((e, i) => (
          <article key={(e?.id || "") + i} className="ent">
            <h3>{e?.name}</h3>
            <ul>
              {(e?.fields || []).map((f, j) => (
                <li key={(f?.id || "") + j}>
                  <span>{f?.label}</span>
                  <i>{f?.type === "ref" ? `→ ${entities.find((x) => x?.id === f.ref)?.name || f.ref}` : TYPE_UZ[f?.type || ""] || ""}</i>
                </li>
              ))}
            </ul>
          </article>
        ))}
        {stage === "design" && <div className="ent ghost-ent" aria-hidden><span /></div>}
      </div>
      {wf?.steps?.length ? (
        <div className="cv-flow">
          <h3>{wf.name}</h3>
          <ol>{wf.steps.map((s, i) => <li key={(s?.id || "") + i}><b>{s?.label}</b>{s?.slaDays ? <small>{s.slaDays} kun</small> : null}</li>)}</ol>
        </div>
      ) : null}
      {dna?.team?.length ? (
        <div className="cv-team">
          <h3>AI xodimlar</h3>
          <ul>{dna.team.map((a, i) => <li key={(a?.id || "") + i}><b>{a?.name}</b><span>{a?.title}</span></li>)}</ul>
        </div>
      ) : null}
      <div className="cv-stats">
        <Stat n={dna?.team?.length} l="AI xodim" />
        <Stat n={dna?.roles?.length} l="rol" />
        <Stat n={dna?.automations?.length} l="avtomatlashtirish" />
        <Stat n={dna?.kpis?.length} l="ko'rsatkich" />
        <Stat n={dna?.compliance?.length} l="qonuniy talab" />
        <Stat n={dna?.sample?.reduce((a, s) => a + (s?.rows?.length || 0), 0)} l="namuna yozuv" />
      </div>
    </div>
  );
}
const TYPE_UZ: Record<string, string> = { text: "matn", number: "son", money: "so'm", date: "sana", phone: "telefon", select: "tanlov", status: "bosqich", boolean: "ha/yo'q" };
function Stat({ n, l }: { n?: number; l: string }) {
  return <div className={n ? "on" : ""}><b>{n || 0}</b><span>{l}</span></div>;
}

function Done({ result, onAgain, forge }: { result: { slug: string; seconds: number; dna: Blueprint; app?: boolean; appLines?: number; appSeconds?: number }; onAgain: () => void; forge: ForgeState }) {
  const idea = useMemo(() => {
    const m = /<!--\s*G['ʻ‘’]?OYA:\s*([\s\S]*?)-->/i.exec(forge.html) || /<!--([\s\S]*?)-->/.exec(forge.html);
    const t = (m?.[1] || "").replace(/\s+/g, " ").trim();
    return t.length > 12 && t.length < 260 ? t : "";
  }, [forge.html]);
  // G'oya paydo bo'lishi bilan ovoz bilan aytiladi — zal eshitsin
  const said = useRef("");
  useEffect(() => {
    if (!idea || said.current === idea || typeof speechSynthesis === "undefined") return;
    said.current = idea;
    speakUz(idea, true);
  }, [idea]);
  const forging = !!forge.phase && !result.app && !forge.phase.startsWith("Muhandis to'xtadi");
  const [t0] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!forging) return; const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, [forging]);
  const [origin, setOrigin] = useState("");
  const [qr, setQr] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  const [bot, setBot] = useState("");
  const [botQr, setBotQr] = useState("");
  useEffect(() => { setOrigin(window.location.origin); fetch("/api/tg").then((r) => r.json()).then((d) => d.username && setBot(d.username)).catch(() => {}); }, []);
  // Lokal studiyada QR va havola ochiq internet manzilini ko'rsatadi (baza umumiy)
  const pub = /^(localhost|127\.|192\.168\.)/.test(origin.replace(/^https?:\/\//, "")) ? "https://memor-seven.vercel.app" : origin;
  const url = `${pub}/${result.app ? "a" : "s"}/${result.slug}`;
  const botUrl = bot ? `https://t.me/${bot}?start=${result.slug}` : "";
  useEffect(() => {
    if (!botUrl) return;
    QRCode.toString(botUrl, { type: "svg", margin: 0, color: { dark: "#0F2752", light: "#0000" } }).then(setBotQr);
  }, [botUrl]);
  useEffect(() => {
    if (!origin) return;
    QRCode.toString(url, { type: "svg", margin: 0, color: { dark: "#0F2752", light: "#0000" } }).then(setQr);
  }, [origin, url]);
  const d = result.dna;
  const fields = d.entities.reduce((a, e) => a + e.fields.length, 0);
  return (
    <section className="st-done">
      <div className="dn-info">
        <p className="dn-kicker">{clock(result.seconds)} da qurildi va internetga joylandi</p>
        <h1>{d.business.name}</h1>
        <a className="dn-url" href={url} target="_blank" rel="noreferrer">{url.replace(/^https?:\/\//, "")}</a>
        <div className="dn-qr">
          <div className="qr" dangerouslySetInnerHTML={{ __html: qr }} aria-label="Tizim manzili QR kodi" role="img" />
          <p>Telefoningiz kamerasini QR kodga qarating — tizim hoziroq ochiladi.</p>
        </div>
        {botQr && (
          <div className="dn-qr">
            <div className="qr" dangerouslySetInnerHTML={{ __html: botQr }} aria-label="Telegram bot QR kodi" role="img" />
            <p>Telegram bot: @{bot}. Skanerlab, ishingizni oddiy gap bilan yozing — tizimda shu soniyada paydo bo&lsquo;ladi.</p>
          </div>
        )}
        <dl className="dn-stats">
          <div><dt>Bo&lsquo;limlar</dt><dd>{d.entities.length}</dd></div>
          <div><dt>Maydonlar</dt><dd>{fields}</dd></div>
          <div><dt>Bosqichlar</dt><dd>{d.workflows.reduce((a, w) => a + w.steps.length, 0)}</dd></div>
          <div><dt>AI xodimlar</dt><dd>{d.team?.length || 0}</dd></div>
          {result.appLines ? <div><dt>Kod qatorlari</dt><dd>{result.appLines}</dd></div> : null}
        </dl>
        <div className="st-actions">
          <a className="st-go" href={url} target="_blank" rel="noreferrer">Tizimni ochish</a>
          <button className="ghost" onClick={onAgain}>Yangi biznes</button>
        </div>
      </div>
      <div className={`dn-preview ${forging ? "is-forging" : ""} ${result.app ? "is-forged" : ""}`}>
        {forging && (
          <div className="dn-forge" aria-live="polite">
            <i aria-hidden />
            <p><b>Endi muhandis {d.business.name} uchun alohida ilova yozyapti</b><span>{idea ? `G‘oya: ${idea}` : forge.notes[0] || forge.phase}</span></p>
            <dl><div><dt>qator</dt><dd>{forge.lines}</dd></div><div><dt>vaqt</dt><dd>{clock(Math.round((now - t0) / 1000))}</dd></div></dl>
          </div>
        )}
        {origin && (forging && /<body[^>]*>[\s\S]{600,}/i.test(forge.html)
          ? <iframe key="live" srcDoc={forge.html} title={`${d.business.name} ilovasi yozilmoqda`} sandbox="allow-scripts allow-same-origin" />
          : <iframe key={result.app ? "app" : "rt"} ref={frame} src={`/${result.app ? "a" : "s"}/${result.slug}`} title={`${d.business.name} tizimi`} />)}
        {forging && forge.tail && <pre className="dn-code" aria-hidden>{forge.tail.split("\n").slice(-7).join("\n")}</pre>}
        {result.app && <div className="dn-curtain" aria-hidden />}
        {result.app && (
          <div className="dn-forged">
            <b>Alohida ilova tayyor: {result.appLines} qator, {clock(result.appSeconds || 0)} da yozildi</b>
            {idea && <span>Muhandis g&lsquo;oyasi: {idea}</span>}
          </div>
        )}
      </div>
    </section>
  );
}

/** Egasi tizimini qayta topadi: shu brauzerda qurilgan tizimlar. */
function MySystems() {
  const [mine, setMine] = useState<{ slug: string; name: string }[]>([]);
  useEffect(() => { try { setMine(JSON.parse(localStorage.getItem("memor:mine") || "[]")); } catch { /* yo'q */ } }, []);
  if (!mine.length) return null;
  return (
    <nav className="st-mine" aria-label="Sizning tizimlaringiz">
      <span>Sizning tizimlaringiz:</span>
      {mine.slice(0, 4).map((m) => <a key={m.slug} href={`/s/${m.slug}`}>{m.name}</a>)}
    </nav>
  );
}

function MicIcon() {
  return (
    <svg width="44%" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

/** Sakkiz qirrali girih — Me'mor belgisi. */
function Girih({ size, ornate }: { size: number; ornate?: boolean }) {
  const star = (r: number, R: number, n = 8, rot = -Math.PI / 2) =>
    Array.from({ length: n * 2 }, (_, i) => {
      const a = rot + (i * Math.PI) / n;
      const rr = i % 2 ? r : R;
      return `${200 + rr * Math.cos(a)},${200 + rr * Math.sin(a)}`;
    }).join(" ");
  return (
    <svg width={size} height={size} viewBox="0 0 400 400" fill="none" stroke="currentColor" aria-hidden className="girih">
      {ornate && <circle cx="200" cy="200" r="190" strokeOpacity=".25" />}
      {ornate && <circle cx="200" cy="200" r="152" strokeOpacity=".4" strokeDasharray="3 9" />}
      <polygon points={star(140, 186)} strokeWidth={ornate ? 1.2 : 26} strokeOpacity={ornate ? 0.6 : 1} />
      {ornate && <polygon points={star(96, 128, 8, -Math.PI / 2 + Math.PI / 8)} strokeOpacity=".35" />}
    </svg>
  );
}

function Forge({ f, name }: { f: ForgeState; name: string }) {
  const term = useRef<HTMLPreElement>(null);
  useEffect(() => { if (term.current) term.current.scrollTop = term.current.scrollHeight; }, [f.tail]);
  return (
    <section className="st-forge">
      <div className="fg-preview">
        <header><span>{name || "Ilova"}</span><em>{f.html ? `${f.lines} qator` : "yozilmoqda"}</em></header>
        {f.html ? <iframe srcDoc={f.html} title="Ilovaning jonli ko'rinishi" sandbox="allow-scripts allow-same-origin allow-forms" /> : <div className="fg-empty"><Girih size={120} /><p>Muhandis biznesingiz uchun dizayn va kodni noldan yozmoqda</p></div>}
      </div>
      <aside className="fg-side">
        <h2>{f.phase || "Muhandis ishga tushmoqda"}</h2>
        <p className="muted">Shablon yo&lsquo;q: har bir ekran, rang va shrift aynan shu biznes uchun tanlanadi, keyin ikkinchi tsiklda tanqid qilinib sayqallanadi.</p>
        <dl className="fg-stats"><div><dt>Qator</dt><dd>{f.lines}</dd></div><div><dt>Amal</dt><dd>{f.tools}</dd></div></dl>
        <pre ref={term} className="fg-code" aria-label="Yozilayotgan kod">{f.tail || " "}</pre>
        {f.notes.length > 0 && <ul className="fg-notes">{f.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
        {f.check && <p className={`fg-check ${f.check.ok ? "ok" : "bad"}`}>{f.check.detail}</p>}
      </aside>
    </section>
  );
}
