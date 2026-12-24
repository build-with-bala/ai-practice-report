import { dayEnd, dayStart } from "../analysis/activity";
import { childType } from "../analysis/tiers";
import { BUCKET_MS, TASK_GAP_MS } from "../model/constants";
import type { Tree } from "./trees";
import { LOUPE_MAX_BINS, LOUPE_MAX_CHILDREN, LOUPE_MAX_LANES, type DayLoupe, type LoupeLane, type Spans } from "./types";

const MIN_MS = 60_000;
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The index of the first element of ascending `xs` that is at least `v`. */
function lowerBound(xs: readonly number[], v: number): number {
  let lo = 0;
  let hi = xs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (xs[mid]! < v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
const within = (xs: readonly number[], from: number, to: number): number[] => xs.slice(lowerBound(xs, from), lowerBound(xs, to + 1));

/** The middle value (the mean of the two middle ones); null for none. */
export function median(xs: readonly number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

interface Day { day: string; from: number; to: number; actions: number; peak: number }

/**
 * Exhibit A: the typical day (the lower median active day by actions) and the peak day (the most top-level sessions with
 * an action in one ten-minute bucket; ties go to more actions, then the later day). One loupe when they are the same day
 * or no day holds an action. Every time is relative to the day's first event.
 */
export function loupes(trees: readonly Tree[], days: readonly string[], timeZone: string): DayLoupe[] {
  if (days.length === 0) return [];
  // every action of a tree, once, in time order
  const work = trees.map((t) => (t.descendants.length === 0 ? t.actions : [t.actions, ...t.descendants.map((d) => d.actions)].flat().sort((a, b) => a - b)));
  const all: Day[] = days.map((day) => {
    const from = dayStart(day, timeZone);
    const to = dayEnd(day, timeZone);
    const buckets = new Map<number, number>();
    let actions = 0;
    for (const w of work) {
      const own = within(w, from, to);
      actions += own.length;
      for (const b of new Set(own.map((ts) => Math.floor(ts / BUCKET_MS)))) buckets.set(b, (buckets.get(b) ?? 0) + 1);
    }
    let peak = 0;
    for (const n of buckets.values()) if (n > peak) peak = n;
    return { day, from, to, actions, peak };
  });
  const typical = [...all].sort((a, b) => a.actions - b.actions || cmp(a.day, b.day))[Math.floor((all.length - 1) / 2)]!;
  const peak = [...all].sort((a, b) => b.peak - a.peak || b.actions - a.actions || cmp(b.day, a.day))[0]!;
  const out = [loupeOf("typical", typical, trees, work)];
  if (peak.day !== typical.day && peak.peak > 0) out.push(loupeOf("peak", peak, trees, work));
  return out.filter((l) => l !== null);
}

function loupeOf(kind: DayLoupe["kind"], d: Day, trees: readonly Tree[], work: readonly (readonly number[])[]): DayLoupe | null {
  const active = trees.map((t, i) => ({ t, actions: within(work[i]!, d.from, d.to), prompts: within(t.prompts, d.from, d.to) }))
    .filter((x) => x.actions.length + x.prompts.length > 0)
    .map((x) => ({ ...x, first: Math.min(x.actions[0] ?? Infinity, x.prompts[0] ?? Infinity), last: Math.max(x.actions.at(-1) ?? -Infinity, x.prompts.at(-1) ?? -Infinity) }))
    .sort((a, b) => a.first - b.first || cmp(a.t.row.id, b.t.row.id));
  if (active.length === 0) return null;
  const start = active[0]!.first;
  const spanMs = Math.max(...active.map((x) => x.last)) - start;
  const binMs = Math.max(MIN_MS, Math.ceil(spanMs / LOUPE_MAX_BINS / MIN_MS) * MIN_MS);
  const bins = Math.max(1, Math.ceil(spanMs / binMs));
  const bin = (ts: number): number => Math.min(bins - 1, Math.floor((ts - start) / binMs));
  const binsOf = (xs: readonly number[]): number[] => [...new Set(xs.map(bin))]; // ascending: `xs` is

  const busy = new Uint32Array(bins);
  const unattended: number[] = [];
  const lanes: LoupeLane[] = [];
  let actions = 0;
  let prompts = 0;
  for (const x of active) {
    actions += x.actions.length;
    prompts += x.prompts.length;
    const at = binsOf(x.prompts);
    const runs: Spans = [];
    for (const b of binsOf(x.actions)) {
      busy[b]!++;
      if (runs.length > 0 && runs.at(-1) === b - 1) runs[runs.length - 1] = b;
      else runs.push(b, b);
    }
    const waiting: Spans = [];
    for (let i = 0; i < runs.length; i += 2) {
      const [from, to] = [runs[i]!, runs[i + 1]!];
      const next = at[lowerBound(at, from + 1)];
      if (next === undefined || next > to) unattended.push((to - from + 1) * binMs);
      const prompt = at[lowerBound(at, to + 1)];
      if (prompt !== undefined && prompt > to + 1 && prompt <= (runs[i + 2] ?? Infinity) && (prompt - to) * binMs < TASK_GAP_MS) waiting.push(to + 1, prompt - 1);
    }
    if (lanes.length >= LOUPE_MAX_LANES) continue;
    const children = x.t.descendants.map((c) => ({ c, own: within(c.actions, d.from, d.to) })).filter((c) => c.own.length > 0)
      .sort((a, b) => a.own[0]! - b.own[0]! || cmp(a.c.row.id, b.c.row.id));
    lanes.push({
      tool: x.t.row.tool, origin: x.t.row.origin, prompts: at, work: runs, waiting,
      children: children.slice(0, LOUPE_MAX_CHILDREN).map(({ c, own }) => ({ from: bin(own[0]!), to: bin(own.at(-1)!), type: childType(c.row.agentType), background: c.row.background === true })),
      moreChildren: Math.max(0, children.length - LOUPE_MAX_CHILDREN),
    });
  }
  let working = 0;
  let two = 0;
  let peakConcurrency = 0;
  for (const n of busy) {
    if (n > 0) working++;
    if (n > 1) two++;
    if (n > peakConcurrency) peakConcurrency = n;
  }
  return {
    kind, spanMs, binMs, bins, lanes, moreLanes: active.length - lanes.length,
    stats: { peakConcurrency, medianUnattendedMs: median(unattended), busyShare2: working > 0 ? Math.round((two / working) * 1e4) / 1e4 : null },
    n: { sessions: active.length, actions, prompts },
  };
}
