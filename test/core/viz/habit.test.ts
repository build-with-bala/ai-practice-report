import { describe, expect, test } from "bun:test";
import { habitLanes, heatmap } from "../../../core/viz/habit";
import { auditOf, CLEAN, HABIT } from "../../kit/viz";

const cells = (path: string): number => path.match(/M/g)?.length ?? 0;
const paths = (html: string): [string, number][] => [...html.matchAll(/<path class="(m-(?:heat-\d|hatch))" d="([^"]*)"\/>/g)].map((m) => [m[1]!, cells(m[2]!)]);

describe("habit lanes", () => {
  const out = habitLanes(HABIT);

  test("52 cells a row, one path per level used, the weeks not retained hatched", () => {
    const all = paths(out.split('<div class="print-chart"')[0]!);
    expect(all.reduce((s, [, n]) => s + n, 0)).toBe(3 * 52);
    expect(all.filter(([c]) => c === "m-hatch").map(([, n]) => n)).toEqual([20, 30]);
    const one = habitLanes({ ...HABIT, all: Array(52).fill(7), tools: [], features: [] });
    expect(paths(one)).toEqual([["m-heat-4", 52]]);
  });

  test("features: one diamond path, a list with each week, and none from before the weeks drawn", () => {
    // week 10 is column 15: x = 160 + 15 × 14 + 6
    expect(out).toContain('d="M376 6.5l3.5 3.5l-3.5 3.5l-3.5-3.5zM656 6.5');
    expect(out).toContain('<li>skills <span class="c-muted">W10 2026</span></li>');
    expect(out).not.toContain("scripted runs");
  });

  test("a DETAIL bracket over the detail weeks, whole when they begin before the first week, none without them", () => {
    expect(out).toContain('d="M734.5 75V80H885.5V75"');
    expect(habitLanes({ ...HABIT, detailFrom: "2024-W01" })).toContain('d="M160.5 75V80H885.5V75"');
    expect(habitLanes({ ...HABIT, detailFrom: undefined })).not.toContain("DETAIL");
  });

  test("it opens at the current week, and says what is not shown; a clean page", () => {
    expect(out).toContain('data-scroll="end"');
    expect(out).toContain("+2 more tools");
    expect(out).toContain("W47 2025 to W46 2026");
    expect(auditOf(out)).toMatchObject(CLEAN);
  });

  test("heatmap: one path per level, null hatched", () => {
    const h = heatmap([0, 1, null], { columns: 3 });
    expect(paths(h)).toEqual([["m-hatch", 1], ["m-heat-0", 1], ["m-heat-1", 1]]);
    expect(h).toContain('viewBox="0 0 40 12"');
    expect(paths(heatmap([4, 4, 4, 4], { columns: 2 }))).toEqual([["m-heat-4", 4]]);
    expect(heatmap([], { columns: 0 })).toContain("<svg");
  });
});
