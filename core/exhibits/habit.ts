import { dayKey, isoWeek } from "../analysis/activity";
import type { Feature } from "../analysis/exposure";
import type { SessionTable } from "../analysis/types";
import type { Analysis } from "../analyze";
import type { ToolId } from "../model/ids";
import { HABIT_MAX_TOOLS, type HabitExhibit } from "./types";

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Exhibit D: active days per week over the 52 weeks of `Exposure.weekly`, for everything and per tool (most active days
 * in those weeks first), and the week each feature first shows. A week that ends before a tool's data begins is null.
 */
export function habit(t: SessionTable, a: Analysis): HabitExhibit {
  const tz = a.meta.timeZone;
  const weekOf = (ms: number): string => isoWeek(dayKey(ms, tz));
  const weeks = a.exposure.weekly.map((w) => w.week);
  const from = new Map<ToolId, number>();
  let detailFrom: number | undefined;
  for (const r of a.coverage.rows) {
    if (r.from === undefined) continue;
    from.set(r.tool, Math.min(from.get(r.tool) ?? Infinity, r.from));
    if (r.window === "detail") detailFrom = Math.min(detailFrom ?? Infinity, r.from);
  }
  const tools = (Object.entries(t.activity.byTool) as [ToolId, { detailDays: string[]; lifetimeDays: string[] }][]).map(([tool, d]) => {
    const perWeek = new Map<string, number>();
    for (const day of new Set([...d.detailDays, ...d.lifetimeDays])) perWeek.set(isoWeek(day), (perWeek.get(isoWeek(day)) ?? 0) + 1);
    const begins = from.has(tool) ? weekOf(from.get(tool)!) : undefined;
    // a week with an active day was retained, whatever the coverage says
    const days = weeks.map((w) => perWeek.get(w) ?? (begins !== undefined && w < begins ? null : 0));
    return { tool, days, total: days.reduce<number>((s, x) => s + (x ?? 0), 0) };
  }).sort((x, y) => y.total - x.total || cmp(x.tool, y.tool));
  return {
    weeks, all: a.exposure.weekly.map((w) => w.activeDays), tools: tools.slice(0, HABIT_MAX_TOOLS).map(({ tool, days }) => ({ tool, days })),
    moreTools: Math.max(0, tools.length - HABIT_MAX_TOOLS),
    features: (Object.entries(a.exposure.firstSeen) as [Feature, number][]).map(([feature, ms]) => ({ feature, week: weekOf(ms) }))
      .sort((x, y) => cmp(x.week, y.week) || cmp(x.feature, y.feature)),
    ...(detailFrom === undefined ? {} : { detailFrom: weekOf(detailFrom) }), arcs: a.exposure.arcs,
  };
}
