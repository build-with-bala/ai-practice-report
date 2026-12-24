import { describe, expect, test } from "bun:test";
import { analyze, computeExhibits, type Ev, type Intent, type ToolId } from "../../../core/index";
import { prompt } from "../../kit/events";
import { scanResultOf } from "../../kit/scanresult";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 18, 12);
const FIRST = NOW - 399 * DAY;
const of = (evs: Ev[]) => {
  const raw = scanResultOf(evs, { finishedAt: NOW });
  return computeExhibits(raw, analyze(raw, { timeZone: "UTC", bootstrap: 20 })).exhibits.e;
};
interface Side { days: number; perDay?: number; corrections?: number; briefs?: number; starts?: number; intent?: Intent; tool?: ToolId }
/** One side's prompts: the first `corrections` are corrections, the first `starts` start a task, `briefs` of them structured. */
const side = (from: number, s: Side): Ev[] => Array.from({ length: s.days * (s.perDay ?? 1) }, (_, i) => prompt(undefined, from + Math.floor(i / (s.perDay ?? 1)) * DAY + i, {
  tool: s.tool ?? "claude-code", source: `${s.tool ?? "claude-code"}.history`, window: "lifetime", intent: i < (s.corrections ?? 0) ? "correction" : (s.intent ?? "continuation"),
  features: { isTaskStart: i < (s.starts ?? 0), ...(i < (s.briefs ?? 0) ? { hasContext: true, fileRefs: 1 } : {}) } }));
const compare = (then: Side, now: Side) => of([...side(FIRST, then), ...side(NOW - (now.days - 1) * DAY - DAY / 2, now)]);
const rowOf = (e: ReturnType<typeof of>, id: string) => e.rows.find((r) => r.id === id)!;

describe("then and now", () => {
  test("needs 180 days", () => {
    const e = of([prompt(undefined, NOW - 99 * DAY, { window: "lifetime" }), prompt(undefined, NOW, { window: "lifetime" })]);
    expect(e).toEqual({ status: "insufficient", spanDays: 100, needs: 180, rows: [] });
    expect(of([])).toMatchObject({ status: "insufficient", spanDays: 0 });
  });

  test("400 days: five rows, the first 90 days against the last 90", () => {
    const e = compare({ days: 10 }, { days: 10 });
    expect([e.status, e.spanDays, e.then, e.now]).toEqual(["ok", 400, { from: "2025-10", to: "2026-01" }, { from: "2026-08", to: "2026-11" }]);
    expect(e.rows.map((r) => [r.id, r.verdict])).toEqual([["active-days", "same"], ["tools", "same"], ["briefs", "n/a"], ["corrections", "n/a"], ["practices", "same"]]);
  });

  test("active days: half a day a week is the least that counts", () => {
    expect(rowOf(compare({ days: 20 }, { days: 26 }), "active-days").verdict).toBe("same"); // 0.47 a week
    expect(rowOf(compare({ days: 20 }, { days: 27 }), "active-days").verdict).toBe("better"); // 0.54
    expect(rowOf(compare({ days: 27 }, { days: 20 }), "active-days").verdict).toBe("worse");
  });

  test("corrections and briefs: 0.05 on either side, and fewer corrections is better", () => {
    const c = (a: number, b: number) => rowOf(compare({ days: 50, perDay: 2, corrections: a }, { days: 50, perDay: 2, corrections: b }), "corrections");
    expect(c(20, 10)).toEqual({ id: "corrections", then: 0.2, now: 0.1, nThen: 100, nNow: 100, better: "lower", verdict: "better" });
    expect([c(20, 16).verdict, c(20, 15).verdict, c(15, 20).verdict]).toEqual(["same", "better", "worse"]);
    const b = (x: number, y: number, starts = 20) => rowOf(compare({ days: 40, starts, briefs: x }, { days: 40, starts, briefs: y }), "briefs").verdict;
    expect([b(10, 11), b(10, 12), b(12, 10), b(10, 12, 19)]).toEqual(["better", "better", "worse", "n/a"]); // 1 in 20 is exactly 0.05
  });

  test("corrections are not read from prompts the English openers do not fit", () => {
    const plain: Side = { days: 50, perDay: 4, intent: "spec" };
    expect(rowOf(compare(plain, plain), "corrections")).toMatchObject({ then: null, now: null, verdict: "n/a", nThen: 200 });
  });

  test("tools in use on each side", () => {
    const e = of([...side(FIRST, { days: 5 }), ...side(NOW - 5 * DAY, { days: 5 }), ...side(NOW - 5 * DAY, { days: 3, tool: "codex" })]);
    expect(rowOf(e, "tools")).toMatchObject({ then: 1, now: 2, verdict: "better" });
  });
});
