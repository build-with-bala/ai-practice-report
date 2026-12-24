import type { DayLoupe, DelegationExhibit, DelegationGroup, HabitExhibit, ThenNow, VerificationExhibit } from "../../core/exhibits/types";
import { auditHtml, type Audit } from "../../core/viz/audit";
import type { FunnelLabels } from "../../core/viz/funnel";
import { page } from "../../core/viz/page";

/** The audit of a page whose body is `body`: what a report holding it would give. */
export const auditOf = (body: string): Audit => auditHtml(page({ title: "t", footerLeft: "f", body, fonts: "none" }));
/** What a clean page's audit reads, apart from its size. */
export const CLEAN = { cspOk: true, externalRefs: [], styleAttrs: 0, inlineHandlers: 0, uncovered: [], nonCanonical: [] };
/** The start tags of a fragment. */
export const elementsIn = (html: string): number => html.match(/<[a-zA-Z]/g)?.length ?? 0;

export const LABELS: FunnelLabels = {
  edits: "Edit turns", checked: "Checked after the last edit", unchecked: "Not checked", unrecognised: "of those, ran a command not known as a check", failing: "Failing checks",
  closed: "Closed", still: "Still failing", cycles: "Fix cycles, median", guardrails: "Guardrails per repo", landed: "Landed within a day", reworked: "Reworked within 72 h",
  prs: "PRs a week", notMeasured: "not measured",
};
export const FUNNEL: VerificationExhibit = { editTurns: 412, checked: 0.61, failing: 88, closed: 0.84, medianFixCycles: 1.5, guardrails: 0.5, landed: 0.62, reworked: 0.09,
  prsPerWeek: 2.4, uncheckedCommands: 0.2, repoSignals: "ok" };

/** The largest loupe the engine can give: 12 lanes, 600 bins, work in every second bin, 120 prompts and 24 children a lane. */
export function worstLoupe(o: { sparse?: boolean } = {}): DayLoupe {
  const bins = 480; // 24 hours of 3-minute bins
  const every = (n: number, step: number): number[] => Array.from({ length: n }, (_, i) => i * step);
  return {
    kind: "peak", spanMs: 86_400_000, binMs: 180_000, bins, moreLanes: 9,
    lanes: Array.from({ length: 12 }, (_, i) => ({
      tool: i % 3 === 0 ? "codex" as const : "claude-code" as const, origin: "human" as const,
      prompts: o.sparse ? [i] : every(120, 4), work: o.sparse ? [i, i + 3] : every(240, 2).flatMap((b) => [b, b]), waiting: o.sparse ? [] : every(100, 4).flatMap((b) => [b + 1, b + 1]),
      children: o.sparse ? [] : every(24, 18).map((b, k) => ({ from: b, to: b + 12, type: "explore" as const, background: k % 2 === 0 })), moreChildren: 3,
    })),
    stats: { peakConcurrency: 9, medianUnattendedMs: 900_000, busyShare2: 0.6 }, n: { sessions: 21, actions: 4_000, prompts: 900 },
  };
}
/** A tree at its caps: 48 groups over 3 levels. */
export function cappedTree(scale = 1): DelegationExhibit {
  const leaf = (i: number): DelegationGroup => ({ type: "explore", count: 3 * scale, actions: 12 * scale, background: i % 2, children: [], more: 1 });
  return { root: { tool: "claude-code", actions: 900 * scale, more: 12, groups: Array.from({ length: 8 }, (_, i) => ({ type: "workflow" as const, count: 1, actions: 90 * scale, background: 0, more: 0,
    children: [{ type: "custom" as const, count: 9 * scale, actions: 80 * scale, background: 2, more: 0, children: [0, 1, 2, 3].map((k) => leaf(i + k)) }] })) },
    byType: { explore: 140 * scale, custom: 72 * scale, review: 9 * scale }, sessionsWithChildren: 40, n: 120 };
}
export const HABIT: HabitExhibit = {
  weeks: Array.from({ length: 52 }, (_, i) => (i < 6 ? `2025-W${47 + i}` : `2026-W${String(i - 5).padStart(2, "0")}`)),
  all: Array.from({ length: 52 }, (_, i) => (i < 8 ? 0 : (i * 5) % 8)),
  tools: [{ tool: "claude-code", days: Array.from({ length: 52 }, (_, i) => (i < 20 ? null : (i * 3) % 8)) }, { tool: "codex", days: Array.from({ length: 52 }, (_, i) => (i < 30 ? null : i % 4)) }],
  moreTools: 2, features: [{ feature: "skills", week: "2026-W10" }, { feature: "mcp", week: "2026-W10" }, { feature: "workflows", week: "2026-W30" }, { feature: "headless", week: "2024-W01" }],
  detailFrom: "2026-W36", arcs: { prompts: { "1": 1, "2-3": 2, "4-10": 3, "11-30": 1, "31+": 0 }, medianPrompts: 4, durations: { "<10m": 1, "10-60m": 2, "1-4h": 3, ">4h": 1 } },
};
export const THEN_NOW: ThenNow = { status: "ok", spanDays: 400, needs: 180, then: { from: "2025-10", to: "2026-01" }, now: { from: "2026-08", to: "2026-11" }, rows: [
  { id: "active-days", then: 2.1, now: 4.4, nThen: 27, nNow: 57, better: "higher", verdict: "better" }, { id: "tools", then: 1, now: 1, nThen: 27, nNow: 57, better: "higher", verdict: "same" },
  { id: "corrections", then: 0.1, now: 0.2, nThen: 90, nNow: 300, better: "lower", verdict: "worse" }, { id: "briefs", then: null, now: null, nThen: 4, nNow: 80, better: "higher", verdict: "n/a" },
] };
