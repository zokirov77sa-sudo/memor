import { getSystem, saveSystem } from "@/lib/store";
import { agentShift, ownerBrief, hireTeam, type BotAction } from "@/lib/engine";
import { applyBotAction, feed, rid, teamOf } from "@/lib/records";
import { kpiValue } from "@/lib/compute";
import { money, nf } from "@/lib/format";
import { sseResponse } from "@/lib/sse";
import type { AgentRun, AgentState, Brief, Proposal, SystemDoc } from "@/lib/dna";

export const maxDuration = 300;

const stateOf = (doc: SystemDoc): AgentState => (doc.agents ??= { runs: [], inbox: [] });

export async function POST(req: Request, ctx: RouteContext<"/api/s/[slug]/agents">) {
  const { slug } = await ctx.params;
  const body = (await req.json()) as { op: "run" | "decide" | "hire"; id?: string; approve?: boolean };
  const doc = await getSystem(slug);
  if (!doc) return Response.json({ error: "Tizim topilmadi" }, { status: 404 });

  if (body.op === "hire") {
    stateOf(doc).team = await hireTeam(doc.dna);
    feed(doc, `${stateOf(doc).team!.length} ta AI xodim ishga olindi`, "system");
    await saveSystem(doc);
    return Response.json({ doc });
  }

  if (body.op === "decide") {
    const st = stateOf(doc);
    const p = st.inbox.find((x) => x.id === body.id);
    if (!p || p.status !== "pending") return Response.json({ doc });
    const agent = teamOf(doc).find((a) => a.id === p.agentId);
    const who = agent ? `${agent.name} (AI)` : "AI xodim";
    let recordId: string | undefined;
    if (body.approve) {
      const a = p.action;
      if (a.kind === "update" || a.kind === "create") {
        const r = applyBotAction(doc, { action: a.kind, entity: a.entity, recordTitle: a.recordTitle, cells: a.cells, reply: "" } as BotAction, who);
        recordId = r?.id;
      } else if (a.kind === "message") {
        feed(doc, `${who}: ${a.to} uchun xabar tasdiqlandi — «${a.text.slice(0, 90)}${a.text.length > 90 ? "…" : ""}»`, "auto");
      } else {
        feed(doc, `${who}: ${a.to} ga topshiriq — ${a.text}`, "auto");
      }
      p.status = "approved";
    } else p.status = "rejected";
    await saveSystem(doc);
    return Response.json({ doc, recordId });
  }

  // op === "run": ish kuni — barcha AI xodimlar parallel ishlaydi, keyin egasiga brifing
  return sseResponse(async (send) => {
    let team = teamOf(doc);
    if (team.length === 0) {
      send("stage", { id: "hire" });
      team = await hireTeam(doc.dna);
      stateOf(doc).team = team;
      send("hired", { team });
    }
    const started = Date.now();
    const runs: AgentRun[] = [];
    const proposals: Proposal[] = [];
    await Promise.all(team.map(async (a) => {
      send("agent", { id: a.id, state: "working" });
      try {
        const s = await agentShift(doc.dna, doc.records, a);
        const run: AgentRun = { agentId: a.id, at: Date.now(), summary: s.summary, timeSavedMin: Math.max(0, Math.round(s.timeSavedMin)), findings: s.findings };
        const mine = s.actions.slice(0, 5).map<Proposal>((action) => ({ id: rid(), agentId: a.id, at: Date.now(), action, status: "pending" }));
        runs.push(run); proposals.push(...mine);
        send("agent", { id: a.id, state: "done", run, proposals: mine });
      } catch (err) {
        send("agent", { id: a.id, state: "error", message: err instanceof Error ? err.message : "Xato" });
      }
    }));

    send("stage", { id: "brief" });
    let brief: Brief | undefined;
    try {
      const kpis = doc.dna.kpis.map((k) => {
        const v = kpiValue(k, doc.records);
        return { label: k.label, value: k.format === "money" ? `${money(v, true)} so'm` : k.format === "percent" ? `${Math.round(v)}%` : nf.format(Math.round(v)) };
      });
      const shifts = runs.map((r) => ({ agent: team.find((a) => a.id === r.agentId)?.title || r.agentId, summary: r.summary, findings: r.findings.map((f) => `${f.title}: ${f.detail}`) }));
      brief = { at: Date.now(), ...(await ownerBrief(doc.dna, doc.records, kpis, shifts)) };
      send("brief", brief);
    } catch (err) {
      send("brief_error", { message: err instanceof Error ? err.message : "Xato" });
    }

    // Ish davomida panelda kiritilgan o'zgarishlarni yo'qotmaslik uchun yangi nusxani olib, faqat AI qismini yozamiz
    const fresh = (await getSystem(slug)) || doc;
    const st = stateOf(fresh);
    if (!fresh.dna.team?.length && team.length) st.team = team;
    const ranIds = new Set(runs.map((r) => r.agentId));
    st.inbox = [...proposals, ...st.inbox.filter((p) => !(p.status === "pending" && ranIds.has(p.agentId)))].slice(0, 80);
    st.runs = [...runs, ...st.runs].slice(0, 40);
    if (brief) st.brief = brief;
    const saved = runs.reduce((s, r) => s + r.timeSavedMin, 0);
    feed(fresh, `AI xodimlar ish kunini yakunladi: ${runs.reduce((s, r) => s + r.findings.length, 0)} ta topilma, ${proposals.length} ta taklif, ${saved} daqiqa ish tejaldi`, "auto");
    await saveSystem(fresh);
    send("done", { doc: fresh, seconds: Math.round((Date.now() - started) / 1000) });
  });
}
