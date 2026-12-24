import { dayEnd, dayKey, dayStart } from "../analysis/activity";
import { analysisScope } from "../analysis/scope";
import type { SessionTable } from "../analysis/types";
import { briefScore, OPENER_INTENTS } from "../analysis/walk";
import type { Analysis } from "../analyze";
import type { PromptEv } from "../model/events";
import type { ToolId } from "../model/ids";
import type { ScanResult } from "../scan";
import { lexiconFits } from "../signals/compute";
import { THEN_NOW_NEEDS_DAYS, type ThenNow, type ThenNowRow } from "./types";

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 90;
/** A brief that carries at least two of the five marks. */
const BRIEF_MIN = 0.4;
const MIN_BRIEFS = 20;
const MIN_PROMPTS = 50;
const EPS = 1e-9;

const utc = (day: string): number => Date.parse(`${day}T00:00:00Z`);
const shift = (day: string, days: number): string => new Date(utc(day) + days * DAY_MS).toISOString().slice(0, 10);

/**
 * Exhibit E: the first 90 days of the lifetime window against the 90 days ending now, once the window spans
 * `THEN_NOW_NEEDS_DAYS`. Lifetime data only, so both sides are read the same way. A row short of evidence on either side
 * is n/a; so are the corrections of a person whose prompts the English opener lexicon does not fit.
 */
export function thenNow(t: SessionTable, raw: ScanResult, a: Analysis): ThenNow {
  const days = t.activity.lifetimeDays;
  const spanDays = days.length === 0 ? 0 : Math.round((utc(days.at(-1)!) - utc(days[0]!)) / DAY_MS) + 1;
  if (spanDays < THEN_NOW_NEEDS_DAYS) return { status: "insufficient", spanDays, needs: THEN_NOW_NEEDS_DAYS, rows: [] };
  const today = dayKey(a.meta.now, a.meta.timeZone);
  const then = { from: days[0]!, to: shift(days[0]!, WINDOW_DAYS - 1) };
  const now = { from: shift(today, 1 - WINDOW_DAYS), to: today };

  const human = analysisScope(raw, t).human;
  const prompts = raw.store.all("prompt").filter((p) => p.window === "lifetime" && human(p));
  const side = (w: { from: string; to: string }) => {
    const [lo, hi] = [dayStart(w.from, t.timeZone), dayEnd(w.to, t.timeZone)];
    const own = prompts.filter((p) => p.ts >= lo && p.ts <= hi);
    const active = (ds: readonly string[]): number => ds.filter((d) => d >= w.from && d <= w.to).length;
    const activeDays = active(days);
    const starts = own.filter((p) => p.features.isTaskStart);
    return {
      activeDays, perWeek: activeDays / (WINDOW_DAYS / 7),
      tools: (Object.keys(t.activity.byTool) as ToolId[]).filter((id) => active(t.activity.byTool[id]!.lifetimeDays) > 0).length,
      starts: starts.length, briefs: share(starts, (p) => briefScore(p.features) >= BRIEF_MIN - EPS),
      prompts: own.length, corrections: share(own, (p) => p.intent === "correction"),
      practices: Object.values(a.exposure.firstSeen).filter((ms) => ms <= hi).length,
    };
  };
  const [x, y] = [side(then), side(now)];
  const fits = lexiconFits(prompts.length, prompts.filter((p) => OPENER_INTENTS.has(p.intent)).length);
  const row = (id: ThenNowRow["id"], v: readonly [number | null, number | null], n: readonly [number, number], better: "higher" | "lower",
    o: { same: number; min?: number; measurable?: boolean }): ThenNowRow => {
    const short = o.measurable === false || Math.min(...n) < (o.min ?? 0) || v[0] === null || v[1] === null;
    const base = { id, nThen: n[0], nNow: n[1], better };
    if (short) return { ...base, then: null, now: null, verdict: "n/a" };
    const d = v[1]! - v[0]!;
    // `same` 0: only an equal value is the same
    const same = o.same === 0 ? d === 0 : Math.abs(d) < o.same - EPS;
    return { ...base, then: v[0], now: v[1], verdict: same ? "same" : d > 0 === (better === "higher") ? "better" : "worse" };
  };
  return {
    status: "ok", spanDays, needs: THEN_NOW_NEEDS_DAYS, then: months(then), now: months(now),
    rows: [
      row("active-days", [x.perWeek, y.perWeek], [x.activeDays, y.activeDays], "higher", { same: 0.5 }),
      row("tools", [x.tools, y.tools], [x.activeDays, y.activeDays], "higher", { same: 0 }),
      row("briefs", [x.briefs, y.briefs], [x.starts, y.starts], "higher", { same: 0.05, min: MIN_BRIEFS }),
      row("corrections", [x.corrections, y.corrections], [x.prompts, y.prompts], "lower", { same: 0.05, min: MIN_PROMPTS, measurable: fits }),
      row("practices", [x.practices, y.practices], [x.activeDays, y.activeDays], "higher", { same: 0 }),
    ],
  };
}

const share = (xs: readonly PromptEv[], is: (p: PromptEv) => boolean): number | null => (xs.length === 0 ? null : xs.filter(is).length / xs.length);
const months = (w: { from: string; to: string }): { from: string; to: string } => ({ from: w.from.slice(0, 7), to: w.to.slice(0, 7) });
