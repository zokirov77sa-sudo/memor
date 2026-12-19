"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Agent, AgentRun, Blueprint, Brief, Entity, Field, Proposal, RecordRow, SystemDoc, Workflow } from "@/lib/dna";
import { kpiValue, overdue, deadlineField } from "@/lib/compute";
import { money, nf, dateUz, ago, clock } from "@/lib/format";
import { useSpeech } from "@/lib/useSpeech";
import { Icon } from "./Icon";
import { teamOf } from "@/lib/records";
import { themeFor } from "@/lib/theme";
import { speakUz } from "@/lib/voice";

type View = { kind: "home" } | { kind: "agents" } | { kind: "entity"; id: string } | { kind: "process" } | { kind: "auto" } | { kind: "team" } | { kind: "law" } | { kind: "bot" };

const TONE: Record<string, { fg: string; bg: string }> = {
  slate: { fg: "#475467", bg: "#F0F2F5" }, blue: { fg: "#1F4FB8", bg: "#E8EFFC" }, teal: { fg: "#0F766E", bg: "#E3F4F1" },
  green: { fg: "#2B7A3D", bg: "#E6F3E8" }, amber: { fg: "#9A5B00", bg: "#FBF0DC" }, orange: { fg: "#B4480F", bg: "#FCEBDF" },
  red: { fg: "#B42335", bg: "#FCE8EA" }, violet: { fg: "#5B3DB5", bg: "#EEEAFB" },
};
const ACCENT: Record<string, string> = { slate: "#334155", blue: "#1F4FB8", teal: "#0F6B63", green: "#2B6E3A", amber: "#8A5A00", orange: "#A4430E", red: "#A41F31", violet: "#4F35A3" };

export default function Runtime({ initial }: { initial: SystemDoc }) {
  const [doc, setDoc] = useState(initial);
  const [view, setView] = useState<View>({ kind: "home" });
  const [open, setOpen] = useState<{ entity: string; record?: RecordRow } | null>(null);
  const [evolving, setEvolving] = useState(false);
  const [toast, setToast] = useState("");
  const [flash, setFlash] = useState<string | null>(null);
  const pause = useRef(false);
  const dna = doc.dna;
  pause.current = !!open || evolving;

  // Boshqa qurilmalardagi o'zgarishlarni (bot, telefon) jonli olib turish
  useEffect(() => {
    const id = setInterval(async () => {
      if (pause.current || document.hidden) return;
      const r = await fetch(`/api/s/${doc.slug}`, { cache: "no-store" });
      if (r.ok) {
        const next: SystemDoc = await r.json();
        setDoc((cur) => {
          if (next.feed[0]?.id !== cur.feed[0]?.id || next.version !== cur.version || next.records.length !== cur.records.length) {
            if (next.version !== cur.version) setToast(`Tizim yangilandi: ${next.history[0]?.note}`);
            return next;
          }
          return cur;
        });
      }
    }, 3000);
    return () => clearInterval(id);
  }, [doc.slug]);

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 5200); return () => clearTimeout(t); }, [toast]);

  const save = useCallback(async (entity: string, values: Record<string, string>, id?: string) => {
    const r = await fetch(`/api/s/${doc.slug}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "upsert", record: { entity, values, id } }) });
    if (r.ok) setDoc(await r.json());
  }, [doc.slug]);
  const remove = useCallback(async (id: string) => {
    const r = await fetch(`/api/s/${doc.slug}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "delete", id }) });
    if (r.ok) setDoc(await r.json());
  }, [doc.slug]);

  const accent = ACCENT[dna.business.accent] || ACCENT.blue;
  const theme = useMemo(() => themeFor(dna), [dna]);
  const title = view.kind === "entity" ? dna.entities.find((e) => e.id === view.id)?.name : NAV_TITLES[view.kind];

  return (
    <div className={`rt th-${theme.id}`} style={theme.id === "memor" ? { ["--accent" as string]: accent } : undefined}>
      <link rel="stylesheet" href={theme.fonts} />
      <aside className="rt-side">
        <div className="rt-org">
          <span className="rt-logo" aria-hidden>{initials(dna.business.name)}</span>
          <div><b>{dna.business.name}</b><small>{dna.business.kind}</small></div>
        </div>
        <nav aria-label="Bo'limlar">
          <NavBtn on={view.kind === "home"} onClick={() => setView({ kind: "home" })} icon="home">Bosh sahifa</NavBtn>
          <NavBtn on={view.kind === "agents"} onClick={() => setView({ kind: "agents" })} icon="spark" count={pendingOf(doc).length || undefined}>AI xodimlar</NavBtn>
          <p className="rt-navlabel">Ish</p>
          {dna.entities.map((e) => (
            <NavBtn key={e.id} on={view.kind === "entity" && view.id === e.id} onClick={() => setView({ kind: "entity", id: e.id })} icon={e.icon}
              count={doc.records.filter((r) => r.entity === e.id).length}>{e.name}</NavBtn>
          ))}
          <p className="rt-navlabel">Boshqaruv</p>
          <NavBtn on={view.kind === "process"} onClick={() => setView({ kind: "process" })} icon="chart">Jarayonlar</NavBtn>
          <NavBtn on={view.kind === "auto"} onClick={() => setView({ kind: "auto" })} icon="clock" count={dna.automations.length}>Avtomatlashtirish</NavBtn>
          <NavBtn on={view.kind === "team"} onClick={() => setView({ kind: "team" })} icon="users">Jamoa va rollar</NavBtn>
          <NavBtn on={view.kind === "law"} onClick={() => setView({ kind: "law" })} icon="shield">Qonuniy talablar</NavBtn>
          <NavBtn on={view.kind === "bot"} onClick={() => setView({ kind: "bot" })} icon="phone">Telegram bot</NavBtn>
        </nav>
        <div className="rt-built">
          <span>Versiya {doc.version}</span>
          <span>Me&rsquo;mor qurdi · {clock(doc.buildSeconds)} da</span>
        </div>
      </aside>

      <div className="rt-main">
        <header className="rt-top">
          <h1>{title}</h1>
          <div className="rt-top-r">
            {doc.app?.html && <a className="btn" href={`/a/${doc.slug}`}>O&lsquo;ziga xos ilova</a>}
            <AskButton doc={doc} />
            <span className="rt-live"><i />Jonli</span>
            <button className="rt-evolve" onClick={() => setEvolving(true)}>
              <Icon name="spark" /> Tizimni o&lsquo;zgartirish
            </button>
          </div>
        </header>

        <div className="rt-body">
          {view.kind === "home" && <Home doc={doc} go={setView} openRecord={(entity, record) => setOpen({ entity, record })} />}
          {view.kind === "agents" && <AgentsView doc={doc} onDoc={(d, id) => { setDoc(d); if (id) { setFlash(id); setTimeout(() => setFlash(null), 4000); } }}
            openRecord={(entity, record) => setOpen({ entity, record })} onToast={setToast} />}
          {view.kind === "entity" && (() => {
            const e = dna.entities.find((x) => x.id === view.id);
            return e ? <EntityView key={e.id} dna={dna} e={e} records={doc.records} flash={flash}
              onOpen={(record) => setOpen({ entity: e.id, record })} onNew={() => setOpen({ entity: e.id })}
              onMove={(r, field, v) => save(e.id, { ...r.values, [field]: v }, r.id)} /> : null;
          })()}
          {view.kind === "process" && <Process dna={dna} records={doc.records} />}
          {view.kind === "auto" && <Automations dna={dna} />}
          {view.kind === "team" && <Team dna={dna} />}
          {view.kind === "law" && <Law dna={dna} />}
          {view.kind === "bot" && <Bot doc={doc} onDoc={(d, id) => { setDoc(d); if (id) { setFlash(id); setTimeout(() => setFlash(null), 4000); } }} />}
        </div>
      </div>

      <nav className="rt-tabs" aria-label="Bo'limlar">
        <button className={view.kind === "home" ? "on" : ""} onClick={() => setView({ kind: "home" })}><Icon name="home" />Bosh</button>
        <button className={view.kind === "agents" ? "on" : ""} onClick={() => setView({ kind: "agents" })}><Icon name="spark" />AI xodimlar</button>
        {dna.entities.slice(0, 1).map((e) => (
          <button key={e.id} className={view.kind === "entity" && view.id === e.id ? "on" : ""} onClick={() => setView({ kind: "entity", id: e.id })}><Icon name={e.icon} />{e.name}</button>
        ))}
        <button className={view.kind === "bot" ? "on" : ""} onClick={() => setView({ kind: "bot" })}><Icon name="phone" />Bot</button>
        <MoreMenu dna={dna} go={setView} />
      </nav>

      {open && <RecordDrawer dna={dna} entityId={open.entity} record={open.record} records={doc.records}
        onClose={() => setOpen(null)}
        onSave={async (v) => { await save(open.entity, v, open.record?.id); setOpen(null); }}
        onDelete={open.record ? async () => { await remove(open.record!.id); setOpen(null); } : undefined} />}
      {evolving && <Evolve doc={doc} onClose={() => setEvolving(false)} onDone={(d, note) => { setDoc(d); setEvolving(false); setToast(`Versiya ${d.version}: ${note}`); }} />}
      {toast && <div className="rt-toast" role="status">{toast}</div>}
    </div>
  );
}

const NAV_TITLES: Record<string, string> = { home: "Bosh sahifa", agents: "AI xodimlar", process: "Jarayonlar", auto: "Avtomatlashtirish", team: "Jamoa va rollar", law: "Qonuniy talablar", bot: "Telegram bot" };
const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

function NavBtn({ on, onClick, icon, count, children }: { on: boolean; onClick: () => void; icon: string; count?: number; children: React.ReactNode }) {
  return (
    <button className={`rt-nav ${on ? "on" : ""}`} onClick={onClick} aria-current={on ? "page" : undefined}>
      <Icon name={icon} /><span>{children}</span>{count !== undefined && <em>{count}</em>}
    </button>
  );
}

function MoreMenu({ dna, go }: { dna: Blueprint; go: (v: View) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rt-more">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open}><Icon name="tag" />Yana</button>
      {open && (
        <div className="rt-more-pop" onClick={() => setOpen(false)}>
          {dna.entities.slice(1).map((e) => <button key={e.id} onClick={() => go({ kind: "entity", id: e.id })}>{e.name}</button>)}
          <button onClick={() => go({ kind: "process" })}>Jarayonlar</button>
          <button onClick={() => go({ kind: "auto" })}>Avtomatlashtirish</button>
          <button onClick={() => go({ kind: "team" })}>Jamoa va rollar</button>
          <button onClick={() => go({ kind: "law" })}>Qonuniy talablar</button>
        </div>
      )}
    </div>
  );
}

/* ================= Bosh sahifa ================= */
function Home({ doc, go, openRecord }: { doc: SystemDoc; go: (v: View) => void; openRecord: (entity: string, r: RecordRow) => void }) {
  const { dna, records } = doc;
  const late = overdue(dna, records);
  return (
    <div className="home">
      <section className="kpis" aria-label="Asosiy ko'rsatkichlar">
        {dna.kpis.slice(0, 4).map((k) => {
          const v = kpiValue(k, records);
          const bad = k.goodWhen === "down" && v > 0;
          return (
            <div key={k.id} className={`kpi ${bad ? "bad" : ""}`}>
              <span>{k.label}</span>
              <b>{k.format === "money" ? money(v, true) : k.format === "percent" ? `${Math.round(v)}%` : nf.format(Math.round(v))}</b>
              {k.format === "money" && <small>so&lsquo;m</small>}
            </div>
          );
        })}
      </section>

      <AiBand doc={doc} onOpen={() => go({ kind: "agents" })} />

      {dna.workflows.map((w) => <StageRail key={w.id} dna={dna} w={w} records={records} onOpen={() => go({ kind: "entity", id: w.entity })} />)}

      <div className="home-cols">
        <section className="panel">
          <header><h2>Diqqat talab qiladi</h2>{late.length > 0 && <span className="pill red">{late.length}</span>}</header>
          {late.length === 0 ? <p className="empty">Muddati o&lsquo;tgan ish yo&lsquo;q.</p> : (
            <ul className="attn">
              {late.slice(0, 6).map(({ r, e, days }) => (
                <li key={r.id}>
                  <button onClick={() => openRecord(e.id, r)}>
                    <b>{r.values[e.titleField]}</b>
                    <span>{dna.workflows.find((w) => w.entity === e.id)?.field ? r.values[dna.workflows.find((w) => w.entity === e.id)!.field] : ""}</span>
                    <em>{days} kun kechikdi</em>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <h3 className="sub">Ishlayotgan avtomatlashtirishlar</h3>
          <ul className="autolist">
            {dna.automations.slice(0, 4).map((a) => <li key={a.id}><span className={`dot ${a.kind}`} /> <span>{a.when}</span></li>)}
          </ul>
        </section>
        <section className="panel">
          <header><h2>So&lsquo;nggi harakatlar</h2></header>
          <ul className="feed">
            {doc.feed.slice(0, 9).map((f) => (
              <li key={f.id}><span className={`src ${f.source}`}>{SRC[f.source]}</span><p>{f.text}</p><time>{ago(f.at)}</time></li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
const SRC = { bot: "Bot", panel: "Panel", auto: "Avto", system: "Tizim" } as const;

function StageRail({ dna, w, records, onOpen }: { dna: Blueprint; w: Workflow; records: RecordRow[]; onOpen: () => void }) {
  const e = dna.entities.find((x) => x.id === w.entity)!;
  const rows = records.filter((r) => r.entity === w.entity);
  const total = Math.max(1, rows.length);
  const moneyField = e.fields.find((f) => f.type === "money");
  return (
    <section className="rail">
      <header>
        <h2>{w.name}</h2>
        <button className="link" onClick={onOpen}>{e.name} — barchasi</button>
      </header>
      <div className="rail-bar" role="img" aria-label={w.steps.map((s) => `${s.label}: ${rows.filter((r) => r.values[w.field] === s.label).length}`).join(", ")}>
        {w.steps.map((s) => {
          const n = rows.filter((r) => r.values[w.field] === s.label).length;
          return <span key={s.id} style={{ flexGrow: Math.max(n, 0.35), background: TONE[s.tone]?.fg }} />;
        })}
      </div>
      <ol className="rail-steps">
        {w.steps.map((s) => {
          const inStep = rows.filter((r) => r.values[w.field] === s.label);
          const sum = moneyField ? inStep.reduce((a, r) => a + (Number(r.values[moneyField.id]) || 0), 0) : 0;
          return (
            <li key={s.id}>
              <i style={{ background: TONE[s.tone]?.fg }} />
              <span>{s.label}</span>
              <b>{inStep.length}</b>
              {moneyField && sum > 0 && <small>{money(sum, true)}</small>}
            </li>
          );
        })}
      </ol>
      <p className="rail-note">{rows.length} ta {e.singular.toLowerCase()}{" · "}{Math.round((rows.filter((r) => r.values[w.field] === w.steps[w.steps.length - 1]?.label).length / total) * 100)}% yakunlangan</p>
    </section>
  );
}

/* ================= Bo'lim (jadval / kanban) ================= */
function EntityView({ dna, e, records, onOpen, onNew, onMove, flash }: {
  dna: Blueprint; e: Entity; records: RecordRow[]; flash: string | null;
  onOpen: (r: RecordRow) => void; onNew: () => void; onMove: (r: RecordRow, field: string, v: string) => void;
}) {
  const wf = dna.workflows.find((w) => w.entity === e.id);
  const [mode, setMode] = useState<"board" | "table">(wf ? "board" : "table");
  const [q, setQ] = useState("");
  const rows = records.filter((r) => r.entity === e.id && (!q || Object.values(r.values).join(" ").toLowerCase().includes(q.toLowerCase())));
  const cols = e.fields.filter((f) => f.inList);
  const late = new Set(overdue(dna, records).map((x) => x.r.id));
  return (
    <div className="ev">
      <div className="ev-bar">
        <p className="ev-desc">{e.description}</p>
        <div className="ev-tools">
          <input type="search" placeholder="Qidirish" value={q} onChange={(ev) => setQ(ev.target.value)} aria-label={`${e.name} ichidan qidirish`} />
          {wf && (
            <div className="seg" role="tablist">
              <button role="tab" aria-selected={mode === "board"} className={mode === "board" ? "on" : ""} onClick={() => setMode("board")}>Bosqichlar</button>
              <button role="tab" aria-selected={mode === "table"} className={mode === "table" ? "on" : ""} onClick={() => setMode("table")}>Jadval</button>
            </div>
          )}
          <button className="btn primary" onClick={onNew}>Yangi {e.singular.toLowerCase()}</button>
        </div>
      </div>

      {mode === "board" && wf ? (
        <div className="board" style={{ gridTemplateColumns: `repeat(${wf.steps.length}, minmax(176px, 1fr))` }}>
          {wf.steps.map((s, si) => {
            const inStep = rows.filter((r) => r.values[wf.field] === s.label);
            return (
              <section key={s.id} className="col"
                onDragOver={(ev) => ev.preventDefault()}
                onDrop={(ev) => { const id = ev.dataTransfer.getData("text"); const r = rows.find((x) => x.id === id); if (r) onMove(r, wf.field, s.label); }}>
                <header><i style={{ background: TONE[s.tone]?.fg }} /><h3>{s.label}</h3><em>{inStep.length}</em>{s.slaDays > 0 && <small>{s.slaDays} kun</small>}</header>
                {inStep.map((r) => (
                  <article key={r.id} className={`card ${late.has(r.id) ? "late" : ""} ${flash === r.id ? "flash" : ""}`} draggable
                    onDragStart={(ev) => ev.dataTransfer.setData("text", r.id)} onClick={() => onOpen(r)} tabIndex={0}
                    onKeyDown={(ev) => { if (ev.key === "Enter") onOpen(r); if (ev.key === "ArrowRight" && wf.steps[si + 1]) onMove(r, wf.field, wf.steps[si + 1].label); }}>
                    <b>{r.values[e.titleField] || "—"}</b>
                    {cardFields(cols, e, wf).map((f) => (
                      <span key={f.id} className={f.type === "money" ? "num" : ""}><small>{f.label}</small>{show(f, r.values[f.id], dna, records)}</span>
                    ))}
                    {late.has(r.id) && <em className="late-tag">Muddati o&lsquo;tgan</em>}
                  </article>
                ))}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr>{cols.map((f) => <th key={f.id} className={f.type === "money" || f.type === "number" ? "r" : ""}>{f.label}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} onClick={() => onOpen(r)} tabIndex={0} onKeyDown={(ev) => ev.key === "Enter" && onOpen(r)} className={`${late.has(r.id) ? "late" : ""} ${flash === r.id ? "flash" : ""}`}>
                  {cols.map((f) => <td key={f.id} className={f.type === "money" || f.type === "number" ? "r num" : ""}>{show(f, r.values[f.id], dna, records, true)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="empty">Hozircha yozuv yo&lsquo;q. Birinchisini qo&lsquo;shing.</p>}
        </div>
      )}
    </div>
  );
}

const CARD_PRIORITY: Record<string, number> = { ref: 0, money: 1, date: 2, phone: 3, select: 4, number: 5, text: 6, boolean: 7, status: 8 };
function cardFields(cols: Field[], e: Entity, wf: Workflow) {
  const pool = cols.filter((f) => f.id !== e.titleField && f.id !== wf.field)
    .sort((a, b) => CARD_PRIORITY[a.type] - CARD_PRIORITY[b.type]);
  const pick: Field[] = [], used = new Set<string>();
  for (const f of pool) if (!used.has(f.type) && pick.length < 3) { pick.push(f); used.add(f.type); }
  for (const f of pool) if (!pick.includes(f) && pick.length < 3) pick.push(f);
  return pick;
}

function show(f: Field, v: string | undefined, dna: Blueprint, _records: RecordRow[], tableMode = false): React.ReactNode {
  if (v === undefined || v === "") return <span className="nil">—</span>;
  switch (f.type) {
    case "money": return money(v, !tableMode);
    case "number": return nf.format(Number(v));
    case "date": return dateUz(v);
    case "boolean": return /^(ha|true|1)$/i.test(v) ? "Ha" : "Yo'q";
    case "status": {
      const w = dna.workflows.find((x) => x.field === f.id);
      const tone = w?.steps.find((s) => s.label === v)?.tone || "slate";
      return <span className="badge" style={{ color: TONE[tone].fg, background: TONE[tone].bg }}>{v}</span>;
    }
    case "select": return <span className="badge plain">{v}</span>;
    default: return v;
  }
}

/* ================= Yozuv formasi ================= */
function RecordDrawer({ dna, entityId, record, records, onClose, onSave, onDelete }: {
  dna: Blueprint; entityId: string; record?: RecordRow; records: RecordRow[];
  onClose: () => void; onSave: (v: Record<string, string>) => Promise<void>; onDelete?: () => Promise<void>;
}) {
  const e = dna.entities.find((x) => x.id === entityId)!;
  const [vals, setVals] = useState<Record<string, string>>(() => {
    if (record) return { ...record.values };
    const init: Record<string, string> = {};
    for (const f of e.fields) if (f.type === "status") init[f.id] = f.options[0] || "";
    return init;
  });
  const [saving, setSaving] = useState(false);
  const first = useRef<HTMLInputElement | HTMLSelectElement | null>(null);
  useEffect(() => {
    first.current?.focus();
    const k = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const missing = e.fields.filter((f) => f.required && !vals[f.id]);
  return (
    <div className="drawer-bg" onClick={onClose}>
      <form className="drawer" onClick={(ev) => ev.stopPropagation()} role="dialog" aria-modal="true" aria-label={record ? e.singular : `Yangi ${e.singular.toLowerCase()}`}
        onSubmit={async (ev) => { ev.preventDefault(); if (missing.length) return; setSaving(true); await onSave(vals); }}>
        <header>
          <h2>{record ? vals[e.titleField] || e.singular : `Yangi ${e.singular.toLowerCase()}`}</h2>
          <button type="button" className="x" onClick={onClose} aria-label="Yopish">×</button>
        </header>
        <div className="drawer-body">
          {e.fields.map((f, i) => (
            <label key={f.id} className="fld">
              <span>{f.label}{f.required && <i aria-hidden> *</i>}</span>
              <Input f={f} value={vals[f.id] || ""} dna={dna} records={records}
                refEl={i === 0 ? (el) => { first.current = el; } : undefined}
                onChange={(v) => setVals((s) => ({ ...s, [f.id]: v }))} />
            </label>
          ))}
        </div>
        <footer>
          {onDelete && <button type="button" className="btn danger" onClick={onDelete}>O&lsquo;chirish</button>}
          <span className="grow" />
          {missing.length > 0 && <small className="miss">To&lsquo;ldiring: {missing.map((f) => f.label).join(", ")}</small>}
          <button type="submit" className="btn primary" disabled={saving || missing.length > 0}>{saving ? "Saqlanmoqda…" : "Saqlash"}</button>
        </footer>
      </form>
    </div>
  );
}

function Input({ f, value, onChange, dna, records, refEl }: {
  f: Field; value: string; onChange: (v: string) => void; dna: Blueprint; records: RecordRow[];
  refEl?: (el: HTMLInputElement | HTMLSelectElement | null) => void;
}) {
  if (f.type === "select" || f.type === "status")
    return <select ref={refEl} value={value} onChange={(e) => onChange(e.target.value)}><option value="">Tanlang</option>{f.options.map((o) => <option key={o}>{o}</option>)}</select>;
  if (f.type === "boolean")
    return <select ref={refEl} value={value} onChange={(e) => onChange(e.target.value)}><option value="">—</option><option>ha</option><option>yo&apos;q</option></select>;
  if (f.type === "ref") {
    const target = dna.entities.find((x) => x.id === f.ref);
    const opts = target ? records.filter((r) => r.entity === target.id).map((r) => r.values[target.titleField]).filter(Boolean) : [];
    return (
      <>
        <input ref={refEl} list={`ref-${f.id}`} value={value} onChange={(e) => onChange(e.target.value)} placeholder={target ? `${target.singular} tanlang` : ""} />
        <datalist id={`ref-${f.id}`}>{opts.map((o) => <option key={o} value={o} />)}</datalist>
      </>
    );
  }
  const type = f.type === "date" ? "date" : f.type === "phone" ? "tel" : f.type === "money" || f.type === "number" ? "number" : "text";
  return (
    <div className={f.type === "money" ? "with-unit" : ""}>
      <input ref={refEl} type={type} inputMode={type === "number" ? "numeric" : undefined} value={value} onChange={(e) => onChange(e.target.value)}
        placeholder={f.type === "phone" ? "+998 90 123 45 67" : ""} />
      {f.type === "money" && <span>so&lsquo;m</span>}
    </div>
  );
}

/* ================= Jarayonlar ================= */
function Process({ dna, records }: { dna: Blueprint; records: RecordRow[] }) {
  return (
    <div className="stack">
      {dna.workflows.map((w) => {
        const e = dna.entities.find((x) => x.id === w.entity)!;
        const df = deadlineField(e);
        return (
          <section key={w.id} className="panel">
            <header><h2>{w.name}</h2><span className="muted">{e.name}</span></header>
            <ol className="proc">
              {w.steps.map((s, i) => (
                <li key={s.id}>
                  <span className="pn" style={{ color: TONE[s.tone].fg, background: TONE[s.tone].bg }}>{i + 1}</span>
                  <div><b>{s.label}</b><small>{s.slaDays > 0 ? `Me'yor: ${s.slaDays} kun` : "Muddat cheklanmagan"}</small></div>
                  <em>{records.filter((r) => r.entity === e.id && r.values[w.field] === s.label).length}</em>
                </li>
              ))}
            </ol>
            {df && <p className="muted small">Kechikish «{df.label}» maydoni bo&lsquo;yicha kuzatiladi.</p>}
          </section>
        );
      })}
    </div>
  );
}

function Automations({ dna }: { dna: Blueprint }) {
  const [off, setOff] = useState<Record<string, boolean>>({});
  const KIND: Record<string, string> = { reminder: "Eslatma", alert: "Ogohlantirish", report: "Hisobot", task: "Vazifa" };
  const CH: Record<string, string> = { telegram: "Telegram", sms: "SMS", panel: "Panel" };
  return (
    <div className="autos">
      {dna.automations.map((a) => (
        <article key={a.id} className={`auto ${off[a.id] ? "off" : ""}`}>
          <header><span className={`dot ${a.kind}`} />{KIND[a.kind]}<small>{CH[a.channel]}</small>
            <label className="switch"><input type="checkbox" checked={!off[a.id]} onChange={() => setOff((o) => ({ ...o, [a.id]: !o[a.id] }))} /><i /><span className="sr">Yoqish</span></label>
          </header>
          <p><span>Qachon</span>{a.when}</p>
          <p><span>Nima qiladi</span>{a.then}</p>
        </article>
      ))}
    </div>
  );
}

function Team({ dna }: { dna: Blueprint }) {
  return (
    <div className="team">
      {dna.roles.map((r) => (
        <article key={r.id} className="role">
          <header><h3>{r.name}</h3><span>{r.people} kishi</span></header>
          <ul>{r.duties.map((d) => <li key={d}>{d}</li>)}</ul>
          <footer>{r.entities.map((id) => dna.entities.find((e) => e.id === id)?.name).filter(Boolean).join(", ")}</footer>
        </article>
      ))}
    </div>
  );
}

function Law({ dna }: { dna: Blueprint }) {
  const [done, setDone] = useState<Record<string, boolean>>({});
  const SEV: Record<string, string> = { high: "Yuqori xavf", medium: "O'rta", low: "Past" };
  return (
    <div className="stack">
      <p className="muted">Sohangiz uchun 2026-yilda amal qiladigan talablar. Bajarilganini belgilang — tizim qolganlarini eslatib turadi.</p>
      <ul className="law">
        {dna.compliance.map((c) => (
          <li key={c.id} className={done[c.id] ? "done" : ""}>
            <label>
              <input type="checkbox" checked={!!done[c.id]} onChange={() => setDone((d) => ({ ...d, [c.id]: !d[c.id] }))} />
              <div><b>{c.title}</b><p>{c.why}</p></div>
              <span className={`sev ${c.severity}`}>{SEV[c.severity]}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ================= Telegram bot ================= */
type Msg = { me: boolean; text: string; who?: string; at: number };
function Bot({ doc, onDoc }: { doc: SystemDoc; onDoc: (d: SystemDoc, recordId?: string) => void }) {
  const dna = doc.dna;
  const [role, setRole] = useState(dna.roles[1]?.name || dna.roles[0]?.name || "Xodim");
  const [msgs, setMsgs] = useState<Msg[]>([{ me: false, at: Date.now(), text: `Assalomu alaykum! Men ${dna.business.name} botiman. Ishingizni oddiy gap bilan yozing — men tizimga kiritaman.` }]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const speech = useSpeech((t) => setText((s) => (s ? s + " " : "") + t));
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs, busy]);

  async function send(t = text) {
    const body = t.trim(); if (!body || busy) return;
    if (speech.listening) speech.stop();
    setText(""); setMsgs((m) => [...m, { me: true, text: body, who: role, at: Date.now() }]); setBusy(true);
    try {
      const r = await fetch(`/api/s/${doc.slug}/bot`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: body, role }) });
      const data = await r.json();
      setMsgs((m) => [...m, { me: false, text: data.reply, at: Date.now() }]);
      if (data.doc) onDoc(data.doc, data.recordId || undefined);
    } finally { setBusy(false); }
  }

  return (
    <div className="botv">
      <div className="phone">
        <header><span className="ava">{initials(dna.business.name)}</span><div><b>{dna.business.name}</b><small>@{dna.bot.username}</small></div></header>
        <div className="chat" aria-live="polite">
          {msgs.map((m, i) => (
            <div key={i} className={`bub ${m.me ? "me" : ""}`}>{m.me && <small>{m.who}</small>}{m.text}<time>{new Date(m.at).toLocaleTimeString("uz", { hour: "2-digit", minute: "2-digit" })}</time></div>
          ))}
          {busy && <div className="bub typing" aria-label="Bot yozmoqda"><i /><i /><i /></div>}
          <div ref={end} />
        </div>
        <form className="compose" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <input value={text + (speech.interim ? " " + speech.interim : "")} onChange={(e) => setText(e.target.value)} placeholder="Xabar yozing…" aria-label="Xabar" />
          {speech.supported && <button type="button" className={`mic ${speech.listening ? "on" : ""}`} onClick={() => (speech.listening ? speech.stop() : speech.start())} aria-label="Ovoz bilan yozish"><Icon name="mic" /></button>}
          <button type="submit" disabled={busy || !text.trim()} aria-label="Yuborish"><Icon name="send" /></button>
        </form>
      </div>
      <aside className="bot-help">
        <label className="fld"><span>Kim nomidan yozilmoqda</span>
          <select value={role} onChange={(e) => setRole(e.target.value)}>{dna.roles.map((r) => <option key={r.id}>{r.name}</option>)}</select>
        </label>
        <h3>Shunday yozish mumkin</h3>
        <ul>
          {dna.bot.commands.map((c) => (
            <li key={c.example}><button onClick={() => { setRole(c.role && dna.roles.some((r) => r.name === c.role) ? c.role : role); send(c.example); }}>{c.example}</button><small>{c.effect}</small></li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

/* ================= Tizimni o'zgartirish ================= */
function Evolve({ doc, onClose, onDone }: { doc: SystemDoc; onClose: () => void; onDone: (d: SystemDoc, note: string) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [progress, setProgress] = useState(0);
  const speech = useSpeech((t) => setText((s) => (s ? s + " " : "") + t));
  const ideas = useMemo(() => [
    "Yetkazib berish narxi va manzilini ham qo'sh",
    "Har bir xodimning oylik bonusini hisoblaydigan bo'lim qo'sh",
    "Mijozga buyurtma tayyor bo'lganda SMS ketsin",
  ], []);
  async function go() {
    if (speech.listening) speech.stop();
    const request = text.trim(); if (!request) return;
    setBusy(true); setErr(""); setProgress(0);
    try {
      const r = await fetch(`/api/s/${doc.slug}/evolve`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ request }) });
      if (!r.body) throw new Error("Aloqa uzildi");
      const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = ""; let n = 0;
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = /^event: (.*)$/m.exec(block)?.[1];
          const data = JSON.parse(/^data: (.*)$/m.exec(block)?.[1] || "null");
          if (ev === "delta") { n += (data as string).length; setProgress(Math.min(96, Math.round((n / (JSON.stringify(doc.dna).length * 1.05)) * 100))); }
          if (ev === "done") onDone(data.doc, data.change);
          if (ev === "error") throw new Error(data.message);
        }
      }
    } catch (e) { setErr(e instanceof Error ? e.message : "Xato"); setBusy(false); }
  }
  return (
    <div className="drawer-bg center" onClick={busy ? undefined : onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Tizimni o'zgartirish">
        <h2>Tizimda nimani o&lsquo;zgartiramiz?</h2>
        <p className="muted">Oddiy so&lsquo;z bilan ayting. Me&rsquo;mor yangi versiyani loyihalaydi, tekshiradi va ma&rsquo;lumotlaringizni saqlagan holda yangilaydi.</p>
        <div className="evolve-in">
          <textarea rows={3} value={text + (speech.interim ? " " + speech.interim : "")} onChange={(e) => setText(e.target.value)} disabled={busy} placeholder="Masalan: yetkazib berish bo'limini qo'sh" />
          {speech.supported && <button type="button" className={`mic ${speech.listening ? "on" : ""}`} onClick={() => (speech.listening ? speech.stop() : speech.start())} disabled={busy} aria-label="Ovoz bilan aytish"><Icon name="mic" /></button>}
        </div>
        {!busy && <div className="ideas">{ideas.map((i) => <button key={i} className="chip light" onClick={() => setText(i)}>{i}</button>)}</div>}
        {busy && <div className="prog" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${progress}%` }} /><em>Yangi versiya loyihalanmoqda…</em></div>}
        {err && <p className="miss" role="alert">{err}</p>}
        <footer>
          <button className="btn" onClick={onClose} disabled={busy}>Bekor qilish</button>
          <button className="btn primary" onClick={go} disabled={busy || !text.trim()}>{busy ? "Yangilanmoqda…" : "O'zgartirish"}</button>
        </footer>
      </div>
    </div>
  );
}

/* ================= AI xodimlar ================= */
const pendingOf = (doc: SystemDoc) => (doc.agents?.inbox || []).filter((p) => p.status === "pending");
const KIND_LABEL: Record<Proposal["action"]["kind"], string> = { message: "Xabar", update: "O'zgartirish", create: "Yangi yozuv", task: "Topshiriq" };
const SEV_LABEL = { high: "Muhim", medium: "O'rta", low: "Past" } as const;

function Monogram({ a, size = 40 }: { a: Agent; size?: number }) {
  const t = TONE[a.tone] || TONE.blue;
  return <span className="mono" style={{ width: size, height: size, color: t.fg, background: t.bg }} aria-hidden>{a.name.slice(0, 1)}</span>;
}

function hm(min: number) {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} soat${m ? ` ${m} daqiqa` : ""}` : `${m} daqiqa`;
}

function AiBand({ doc, onOpen }: { doc: SystemDoc; onOpen: () => void }) {
  const team = teamOf(doc);
  const pending = pendingOf(doc).length;
  const brief = doc.agents?.brief;
  return (
    <section className="aiband">
      <div className="aiband-team">{team.slice(0, 4).map((a) => <Monogram key={a.id} a={a} size={34} />)}</div>
      <div className="aiband-text">
        <b>{brief ? brief.headline : team.length ? `${team.length} ta AI xodim ish kunini boshlashga tayyor` : "AI xodimlar jamoasi"}</b>
        <span>{brief ? `Brifing ${ago(brief.at)} tayyorlandi` : team.map((a) => a.title).join(", ") || "Ma'lumotlaringizni har kuni tekshiradigan raqamli xodimlar"}</span>
      </div>
      {pending > 0 && <span className="pill accent">{pending} ta taklif</span>}
      <button className="btn primary" onClick={onOpen}>{brief ? "Ochish" : "Ishga tushirish"}</button>
    </section>
  );
}

type Live = Record<string, { state: "idle" | "working" | "done" | "error"; run?: AgentRun; error?: string }>;

async function readSSE(res: Response, on: (ev: string, data: any) => void) {
  if (!res.body) throw new Error("Aloqa uzildi");
  const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = "";
  for (;;) {
    const { value, done } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, i); buf = buf.slice(i + 2);
      const ev = /^event: (.*)$/m.exec(block)?.[1] || "";
      on(ev, JSON.parse(/^data: (.*)$/m.exec(block)?.[1] || "null"));
    }
  }
}

function AgentsView({ doc, onDoc, openRecord, onToast }: {
  doc: SystemDoc; onDoc: (d: SystemDoc, recordId?: string) => void;
  openRecord: (entity: string, r: RecordRow) => void; onToast: (t: string) => void;
}) {
  const dna = doc.dna;
  const [team, setTeam] = useState<Agent[]>(() => teamOf(doc));
  const [live, setLive] = useState<Live>({});
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState("");
  const [secs, setSecs] = useState(0);
  const [brief, setBrief] = useState<Brief | undefined>(doc.agents?.brief);
  const [err, setErr] = useState("");
  const [deciding, setDeciding] = useState<string | null>(null);
  useEffect(() => { if (!running) setTeam(teamOf(doc)); }, [doc, running]);
  useEffect(() => { if (!running) setBrief(doc.agents?.brief); }, [doc.agents?.brief, running]);
  useEffect(() => { if (!running) return; const t0 = Date.now(); const id = setInterval(() => setSecs(Math.round((Date.now() - t0) / 1000)), 500); return () => clearInterval(id); }, [running]);

  const lastRun = (id: string) => live[id]?.run || doc.agents?.runs.find((r) => r.agentId === id);
  const inbox = doc.agents?.inbox || [];
  const pending = inbox.filter((p) => p.status === "pending");
  const decided = inbox.filter((p) => p.status !== "pending").slice(0, 6);
  const todayRuns = team.map((a) => lastRun(a.id)).filter(Boolean) as AgentRun[];
  const savedMin = todayRuns.reduce((s, r) => s + r.timeSavedMin, 0);
  const findings = todayRuns.reduce((s, r) => s + r.findings.length, 0);

  async function run() {
    setRunning(true); setErr(""); setSecs(0); setPhase("AI xodimlar ma'lumotlarni tekshirmoqda");
    setLive(Object.fromEntries(team.map((a) => [a.id, { state: "working" as const }])));
    try {
      const res = await fetch(`/api/s/${doc.slug}/agents`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "run" }) });
      await readSSE(res, (ev, data) => {
        if (ev === "hired") { setTeam(data.team); setLive(Object.fromEntries(data.team.map((a: Agent) => [a.id, { state: "working" as const }]))); }
        if (ev === "stage" && data.id === "hire") setPhase("Biznesingiz uchun AI xodimlar tanlanmoqda");
        if (ev === "agent") setLive((l) => ({ ...l, [data.id]: { state: data.state, run: data.run, error: data.message } }));
        if (ev === "stage" && data.id === "brief") setPhase("Egasi uchun brifing tayyorlanmoqda");
        if (ev === "brief") setBrief(data);
        if (ev === "done") { onDoc(data.doc); onToast(`Ish kuni ${data.seconds} soniyada yakunlandi`); }
        if (ev === "error") throw new Error(data.message);
      });
    } catch (e) { setErr(e instanceof Error ? e.message : "Xato"); }
    finally { setRunning(false); setPhase(""); }
  }

  async function decide(p: Proposal, approve: boolean) {
    setDeciding(p.id);
    try {
      const r = await fetch(`/api/s/${doc.slug}/agents`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "decide", id: p.id, approve }) });
      const data = await r.json();
      if (data.doc) onDoc(data.doc, data.recordId);
      if (approve) onToast(p.action.kind === "message" ? "Xabar tasdiqlandi" : p.action.kind === "task" ? "Topshiriq berildi" : "Tizimga kiritildi");
    } finally { setDeciding(null); }
  }

  const findRecord = (title: string) => {
    if (!title) return null;
    const t = title.toLowerCase();
    for (const e of dna.entities) {
      const r = doc.records.find((x) => x.entity === e.id && (x.values[e.titleField] || "").toLowerCase() === t);
      if (r) return { e, r };
    }
    return null;
  };

  return (
    <div className="agents">
      <section className="shift">
        <div>
          <h2>Bugungi ish kuni</h2>
          <p className="muted">AI xodimlar tizimdagi har bir yozuvni tekshiradi: kechikish, qarz, qoldiq. Topganini pul tilida aytadi va tayyor yechim taklif qiladi. Hech narsa sizning tasdig&lsquo;ingizsiz o&lsquo;zgarmaydi.</p>
        </div>
        <div className="shift-r">
          {todayRuns.length > 0 && !running && (
            <dl className="shift-stats">
              <div><dt>Topilma</dt><dd>{findings}</dd></div>
              <div><dt>Taklif</dt><dd>{pending.length}</dd></div>
              <div><dt>Tejalgan vaqt</dt><dd>{hm(savedMin)}</dd></div>
            </dl>
          )}
          <button className="btn primary lg" onClick={run} disabled={running}>
            {running ? <>Ishlamoqda <span className="num">{clock(secs)}</span></> : todayRuns.length ? "Qayta tekshirish" : "Ish kunini boshlash"}
          </button>
        </div>
        {running && <p className="shift-phase" role="status"><i />{phase}</p>}
        {err && <p className="miss" role="alert">{err}</p>}
      </section>

      {brief && (
        <section className="brief">
          <header><h2>Ertalabki brifing</h2><time>{ago(brief.at)}</time></header>
          <p className="brief-head">{brief.headline}</p>
          <p className="brief-money">{brief.money}</p>
          <div className="brief-nums">
            {brief.numbers.map((n) => <div key={n.label}><span>{n.label}</span><b>{n.value}</b><small>{n.note}</small></div>)}
          </div>
          <div className="brief-cols">
            <div><h3>Xavflar</h3><ul>{brief.risks.map((r) => <li key={r}>{r}</li>)}</ul></div>
            <div><h3>Bugun qiling</h3><ol>{brief.today.map((r) => <li key={r}>{r}</li>)}</ol></div>
          </div>
        </section>
      )}

      {team.length === 0 && !running ? (
        <section className="panel"><p className="empty">Bu tizimda hali AI xodim yo&lsquo;q. «Ish kunini boshlash» tugmasini bosing — Me&rsquo;mor biznesingizga mos jamoani tanlab, darhol ishga tushiradi.</p></section>
      ) : (
        <div className="staff">
          {team.map((a) => {
            const l = live[a.id];
            const r = lastRun(a.id);
            const state = l?.state || (r ? "done" : "idle");
            return (
              <article key={a.id} className={`agent ${state}`}>
                <header>
                  <Monogram a={a} />
                  <div><h3>{a.name}</h3><span>{a.title}</span></div>
                  <em className={`st ${state}`}>{state === "working" ? "Ishlayapti" : state === "done" ? `${r?.findings.length || 0} ta topilma` : state === "error" ? "Xato" : a.schedule}</em>
                </header>
                {state === "working" && <div className="work-line" aria-hidden><span /></div>}
                {r && state !== "working" ? (
                  <>
                    <p className="agent-sum">{r.summary}</p>
                    {r.findings.length > 0 && (
                      <ul className="finds">
                        {r.findings.slice(0, 3).map((f, i) => {
                          const hit = findRecord(f.recordTitle);
                          return (
                            <li key={i} className={f.severity}>
                              <i title={SEV_LABEL[f.severity]} />
                              <div>
                                <b>{f.title}</b><p>{f.detail}</p>
                                {hit && <button className="link" onClick={() => openRecord(hit.e.id, hit.r)}>{hit.r.values[hit.e.titleField]}</button>}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    <small className="agent-foot">{ago(r.at)} · {hm(r.timeSavedMin)} ish tejaldi</small>
                  </>
                ) : state === "error" ? <p className="miss">{l?.error}</p> : state !== "working" && (
                  <>
                    <p className="agent-sum muted">{a.mission}</p>
                    <ul className="duties">{a.duties.map((d) => <li key={d}>{d}</li>)}</ul>
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}

      <section className="panel inbox">
        <header><h2>Tasdig&lsquo;ingizni kutmoqda</h2>{pending.length > 0 && <span className="pill accent">{pending.length}</span>}</header>
        {pending.length === 0 ? <p className="empty">{todayRuns.length ? "Hamma takliflar hal qilingan." : "AI xodimlar ish kunini boshlagach, takliflar shu yerda paydo bo'ladi."}</p> : (
          <ul className="props">
            {pending.map((p) => {
              const a = team.find((x) => x.id === p.agentId);
              const e = dna.entities.find((x) => x.id === p.action.entity);
              const label = (f: string) => e?.fields.find((x) => x.id === f)?.label || f;
              return (
                <li key={p.id}>
                  <div className="prop-who">{a && <Monogram a={a} size={30} />}<span><b>{a?.name}</b> · {KIND_LABEL[p.action.kind]}</span></div>
                  <p className="prop-why">{p.action.reason}</p>
                  {p.action.kind === "message" && (
                    <div className="prop-msg"><small>Kimga: {p.action.to} · {p.action.channel === "sms" ? "SMS" : "Telegram"}</small><blockquote>{p.action.text}</blockquote></div>
                  )}
                  {p.action.kind === "task" && <div className="prop-msg"><small>Kimga: {p.action.to}</small><blockquote>{p.action.text}</blockquote></div>}
                  {(p.action.kind === "update" || p.action.kind === "create") && (
                    <div className="prop-chg">
                      <small>{p.action.kind === "create" ? `Yangi ${e?.singular.toLowerCase() || "yozuv"}` : p.action.recordTitle}</small>
                      <ul>{p.action.cells.map((c) => <li key={c.f}><span>{label(c.f)}</span><b>{e?.fields.find((x) => x.id === c.f)?.type === "money" ? `${money(c.v)} so'm` : c.v}</b></li>)}</ul>
                    </div>
                  )}
                  <div className="prop-act">
                    <button className="btn" disabled={deciding === p.id} onClick={() => decide(p, false)}>Rad etish</button>
                    <button className="btn primary" disabled={deciding === p.id} onClick={() => decide(p, true)}>{p.action.kind === "message" ? "Yuborishni tasdiqlash" : p.action.kind === "task" ? "Topshiriq berish" : "Tizimga kiritish"}</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {decided.length > 0 && (
          <>
            <h3 className="sub">Hal qilinganlar</h3>
            <ul className="decided">{decided.map((p) => <li key={p.id} className={p.status}><span>{p.status === "approved" ? "Tasdiqlandi" : "Rad etildi"}</span>{p.action.reason}</li>)}</ul>
          </>
        )}
      </section>
    </div>
  );
}

/* ================= Biznesimdan so'rash ================= */
type AskRes = { answer: string; speak: string; numbers: { label: string; value: string }[]; rows: { title: string; value: string; note: string }[]; chart: { label: string; value: number }[]; error?: string };
function AskButton({ doc }: { doc: SystemDoc }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn ask-btn" onClick={() => setOpen(true)}><Icon name="mic" /> Biznesimdan so&lsquo;rash</button>
      {open && <AskModal doc={doc} onClose={() => setOpen(false)} />}
    </>
  );
}
function AskModal({ doc, onClose }: { doc: SystemDoc; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<AskRes | null>(null);
  const speech = useSpeech((t) => setQ((s) => (s ? s + " " : "") + t));
  const ideas = useMemo(() => {
    const out = ["Bugun nimaga e'tibor berishim kerak?"];
    if (doc.dna.entities.some((e) => /qarz|nasiya|tolov|to'lov/i.test(e.id + e.name))) out.push("Kim menga qarzdor va qancha?");
    if (doc.dna.workflows[0]) out.push(`Qaysi ${doc.dna.entities.find((e) => e.id === doc.dna.workflows[0].entity)?.name.toLowerCase()} kechikyapti?`);
    out.push("Bu oy qancha pul tushdi?");
    return out.slice(0, 4);
  }, [doc.dna]);
  async function ask(text = q) {
    const question = text.trim(); if (!question) return;
    if (speech.listening) speech.stop();
    setQ(question); setBusy(true); setRes(null);
    try {
      const r = await fetch(`/api/s/${doc.slug}/ask`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question }) });
      const data: AskRes = await r.json(); setRes(data);
      if (data.speak) speakUz(data.speak);
    } finally { setBusy(false); }
  }
  const max = Math.max(1, ...(res?.chart || []).map((c) => c.value));
  return (
    <div className="drawer-bg center" onClick={onClose}>
      <div className="modal ask" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Biznesimdan so'rash">
        <h2>Biznesingizdan so&lsquo;rang</h2>
        <div className="evolve-in">
          <textarea rows={2} value={q + (speech.interim ? " " + speech.interim : "")} onChange={(e) => setQ(e.target.value)} placeholder="Masalan: kim menga qarzdor?"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(); } }} />
          {speech.supported && <button type="button" className={`mic ${speech.listening ? "on" : ""}`} onClick={() => (speech.listening ? speech.stop() : speech.start())} aria-label="Ovoz bilan so'rash"><Icon name="mic" /></button>}
        </div>
        {!res && !busy && <div className="ideas">{ideas.map((i) => <button key={i} className="chip light" onClick={() => ask(i)}>{i}</button>)}</div>}
        {busy && <p className="muted">Yozuvlar hisoblanmoqda…</p>}
        {res && (res.error ? <p className="miss">{res.error}</p> : (
          <div className="ask-res">
            <p className="ask-ans">{res.answer}</p>
            {res.numbers.length > 0 && <div className="ask-nums">{res.numbers.map((n) => <div key={n.label}><span>{n.label}</span><b>{n.value}</b></div>)}</div>}
            {res.chart.length > 0 && <div className="ask-chart">{res.chart.map((c) => <div key={c.label}><span>{c.label}</span><i style={{ width: `${(c.value / max) * 100}%` }} /><b>{nf.format(c.value)}</b></div>)}</div>}
            {res.rows.length > 0 && <ul className="ask-rows">{res.rows.map((r) => <li key={r.title}><b>{r.title}</b><span>{r.value}</span><small>{r.note}</small></li>)}</ul>}
          </div>
        ))}
        <footer><button className="btn" onClick={onClose}>Yopish</button><button className="btn primary" onClick={() => ask()} disabled={busy || !q.trim()}>So&lsquo;rash</button></footer>
      </div>
    </div>
  );
}
