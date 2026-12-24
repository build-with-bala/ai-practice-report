import { barList, smallMultiples, type BarItem } from "../../../core/viz/bars";
import { delegationOutline } from "../../../core/viz/delegation";
import { figure } from "../../../core/viz/figure";
import { fmt } from "../../../core/viz/fmt";
import { verificationFunnel } from "../../../core/viz/funnel";
import { habitLanes } from "../../../core/viz/habit";
import { icon } from "../../../core/viz/icons";
import { TOOL_LABEL, WINDOW_LABEL } from "../../../core/viz/labels";
import { swimlanes } from "../../../core/viz/swimlanes";
import { thenNowTable } from "../../../core/viz/thennow";
import { FUNNEL_LABELS, THEN_NOW_LABEL } from "../../copy";
import type { ReportModel } from "../model";
import { chapter, h3, p, table } from "./html";

const MIN_EDIT_TURNS = 20;
const s = (n: number, one: string, many = `${one}s`): string => `${fmt.count(n)} ${n === 1 ? one : many}`;
const barsOf = (rows: ReadonlyArray<readonly [string, number]>): string => barList(rows.map(([label, value]): BarItem => ({ label, value, display: fmt.count(value) })));

function exhibitA(m: ReportModel): string {
  const [typical, peak] = m.exhibits.a;
  const frame = { id: "ex-a", letter: "A", title: "A day under the loupe" };
  if (!typical) return figure({ ...frame, tag: "Detail", state: "empty", note: "not enough data yet: n=0, needs 1 active day", caption: "A typical working day, session by session, shows here once there is one.", body: "" });
  const st = typical.stats;
  const ran = `On a typical active day ${s(typical.n.sessions, "session")} ran`;
  const caption = st.peakConcurrency === 0 ? `${ran}, with no agent action recorded.`
    : `${ran}; at the busiest moment ${fmt.count(st.peakConcurrency)} worked at once${st.medianUnattendedMs === null ? "" : `, and the median unattended run lasted ${fmt.duration(st.medianUnattendedMs)}`}.`;
  return figure({ ...frame, tag: `Detail · n=${fmt.count(typical.n.actions)} actions`, caption, body: swimlanes(typical, { id: "swim-typical" })
    + (peak ? `<details class="rp-more"><summary class="t-mono-14">Your busiest day: ${fmt.count(peak.stats.peakConcurrency)} sessions at once</summary>${swimlanes(peak, { id: "swim-peak" })}</details>` : "") });
}

function exhibitB(m: ReportModel): string {
  const b = m.exhibits.b;
  const frame = { id: "ex-b", letter: "B", title: "Delegation" };
  if (!b.root) return figure({ ...frame, tag: `Detail · n=${fmt.count(b.n)}`, state: "empty", note: `no delegated work found: n=${fmt.count(b.n)} sessions`, caption: "Work sent to subagents and workflows shows here.", body: "" });
  const kinds = new Set(b.root.groups.map((g) => g.type)).size;
  return figure({ ...frame, tag: `Detail · n=${fmt.count(b.n)} sessions`, body: delegationOutline(b),
    caption: `${fmt.count(b.sessionsWithChildren)} of ${s(b.n, "session")} delegated; the busiest sent work to ${s(kinds, "kind")} of subagent.` });
}

function exhibitC(m: ReportModel): string {
  const c = m.exhibits.c;
  const frame = { id: "ex-c", letter: "C", title: "Verification loop", tag: `Detail · n=${fmt.count(c.editTurns)} edit turns` };
  if (c.editTurns === 0) return figure({ ...frame, state: "empty", note: `not enough data yet: n=0, needs ${MIN_EDIT_TURNS} edit turns`, caption: "How often edits are checked, and checks brought back to green, shows here.", body: "" });
  const checked = c.checked === null ? "Whether edit work was checked could not be measured" : `${fmt.share(c.checked)} of edit work was checked after the last edit`;
  return figure({ ...frame, body: verificationFunnel(c, { labels: FUNNEL_LABELS }), caption: `${checked}${c.closed === null ? "" : `, and ${fmt.share(c.closed)} of failing checks passed again in the same episode`}.`,
    ...(c.editTurns < MIN_EDIT_TURNS ? { state: "thin" as const, note: `thin evidence: n=${fmt.count(c.editTurns)}, needs ${MIN_EDIT_TURNS} edit turns` } : {}) });
}

function exhibitD(m: ReportModel): string {
  const d = m.exhibits.d;
  const active = d.all.filter((n) => n > 0).length;
  const frame = { id: "ex-d", letter: "D", title: "Habit and rotation", tag: `Lifetime · n=${s(active, "week")}` };
  if (d.tools.length === 0) return figure({ ...frame, state: "empty", note: "not enough data yet: n=0, needs 1 active week", caption: "Your active days, week by week and tool by tool, show here.", body: "" });
  const parts = m.exhibits.dayParts;
  const arcs = d.arcs;
  const total = (r: Record<string, number>): number => Object.values(r).reduce((a, b) => a + b, 0);
  const panels = [
    ...(parts ? [{ title: "Prompts by local hour", body: barsOf([["Night 0 to 6", parts.night], ["Morning 6 to 12", parts.morning], ["Afternoon 12 to 18", parts.afternoon], ["Evening 18 to 24", parts.evening]]) }] : []),
    ...(total(arcs.prompts) > 0 ? [{ title: "Sessions by prompts", body: barsOf(["1", "2-3", "4-10", "11-30", "31+"].map((k) => [k.replace("-", " to "), arcs.prompts[k as "1"]] as const)) }] : []),
    ...(total(arcs.durations) > 0 ? [{ title: "Sessions by length", body: barsOf([["under 10 min", arcs.durations["<10m"]], ["10 to 60 min", arcs.durations["10-60m"]], ["1 to 4 h", arcs.durations["1-4h"]], ["over 4 h", arcs.durations[">4h"]]]) }] : []),
  ];
  return figure({ ...frame, caption: `You were active in ${fmt.count(active)} of the last ${fmt.count(d.weeks.length)} weeks, across ${s(d.tools.length + d.moreTools, "tool")}.`,
    body: habitLanes(d) + (panels.length > 0 ? `<div class="rp-gap">${smallMultiples(panels)}</div>` : "") });
}

function exhibitE(m: ReportModel): string {
  const e = m.exhibits.e;
  const frame = { id: "ex-e", letter: "E", title: "Then and now", tag: "Lifetime" };
  if (e.status === "insufficient") return figure({ ...frame, state: "empty", note: `not enough data yet: n=${fmt.count(e.spanDays)} days, needs ${e.needs}`, caption: "Your first 90 days against your last 90 show here.", body: "" });
  const n = (v: string): string => fmt.count(e.rows.filter((r) => r.verdict === v).length);
  return figure({ ...frame, caption: `Compared with your first 90 days: ${n("better")} better, ${n("same")} the same, ${n("worse")} worse.`, body: thenNowTable(e, {
    rowLabel: (id) => THEN_NOW_LABEL[id], value: (r, v) => (r.id === "briefs" || r.id === "corrections" ? fmt.share(v) : r.id === "active-days" ? fmt.decimal(v, 1) : fmt.count(v)) }) });
}

const mark = (on: boolean): { html: string } => ({ html: on ? `<span class="c-verdigris">${icon("check", { label: "yes" })}</span>` : '<span class="c-faint">no</span>' });

function exhibitF(m: ReportModel): string {
  const f = m.exhibits.f;
  const frame = { id: "ex-f", letter: "F", title: "Range and setup", tag: "Detail and lifetime" };
  if (f.tools.length === 0) return figure({ ...frame, state: "empty", note: "not enough data yet: n=0 tools", caption: "Languages, tools, projects and setup show here.", body: "" });
  const panels = [["Agent edits by language", f.languages], ["Checks by toolchain", f.toolchains], ["Prompt topics", f.techCategories], ["Sessions by model", f.models],
    ...f.risk.map((r) => [{ permission: "Permission modes", approval: "Approval policies", sandbox: "Sandbox modes" }[r.kind], r.items] as const)] as ReadonlyArray<readonly [string, BarItem[]]>;
  const shown = panels.filter(([, items]) => items.length > 0);
  const projects = f.projects.length + f.moreProjects;
  const tools = new Set(f.tools.map((t) => t.tool)).size;
  const reach = `${s(tools, "tool")} and ${s(projects, "project")} appear in this history`;
  return figure({ ...frame, caption: f.languages[0] ? `Most agent edits were in ${f.languages[0].label}; ${reach}.` : `${reach}.`,
    body: (shown.length > 0 ? smallMultiples(shown.map(([title, items]) => ({ title, body: barList(items) }))) : "")
      + h3("Tools") + table([{ head: "Tool" }, { head: "Window" }, { head: "Sessions", num: true }, { head: "Prompts", num: true }, { head: "Actions", num: true }, { head: "Span" }],
        f.tools.map((t) => [TOOL_LABEL[t.tool], WINDOW_LABEL[t.window], fmt.count(t.sessions), fmt.count(t.prompts), fmt.count(t.actions), t.span]))
      + (f.projects.length === 0 ? "" : h3("Projects") + table([{ head: "Project" }, { head: "Sessions", num: true }, { head: "Active weeks", num: true }, { head: "Tools" }, { head: "Hook" }, { head: "CI" }, { head: "Tests named" }, { head: "Instructions" }],
        f.projects.map((x) => [x.name, fmt.count(x.sessions), fmt.count(x.activeWeeks), x.tools.map((t) => TOOL_LABEL[t]).join(", "),
          ...(x.guardrails ? [mark(x.guardrails.hook), mark(x.guardrails.ci), mark(x.guardrails.testInInstructions), mark(x.guardrails.maintained)] : ["—", "—", "—", "—"])]))
        + (f.moreProjects > 0 ? p(`+${fmt.count(f.moreProjects)} more projects`, "t-mono-14 c-muted") : ""))
      + (f.setup.length === 0 ? "" : h3("Setup") + table([{ head: "Kind" }, { head: "Your own", num: true }, { head: "Installed", num: true }, { head: "Other", num: true }, { head: "In use", num: true }, { head: "In use, by name" }],
        f.setup.map((k) => [k.kind, fmt.count(k.authored), fmt.count(k.installed), fmt.count(k.other), fmt.count(k.used), k.names.join(", ")])))
      + (f.memoryFiles > 0 ? p(`${s(f.memoryFiles, "memory file")} kept by your agents (shown, never scored)`, "t-mono-14 c-muted") : "")
      + (f.hooksDisabled ? p("Hooks are switched off in the settings, so none runs.", "t-mono-14 c-vermilion") : "") });
}

export const exhibits = (m: ReportModel): string => chapter("exhibits", "Exhibits", [exhibitA, exhibitB, exhibitC, exhibitD, exhibitE, exhibitF].map((f) => f(m)).join(""));
