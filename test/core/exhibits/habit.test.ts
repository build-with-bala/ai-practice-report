import { describe, expect, test } from "bun:test";
import { analyze, computeExhibits, type Ev, type ToolId } from "../../../core/index";
import { coverage, prompt } from "../../kit/events";
import { scanResultOf } from "../../kit/scanresult";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 18, 12); // a Wednesday
const MONDAY = Date.UTC(2026, 10, 16, 12);
const habitOf = (evs: Ev[]) => {
  const raw = scanResultOf(evs, { finishedAt: NOW });
  return computeExhibits(raw, analyze(raw, { timeZone: "UTC", bootstrap: 20 })).exhibits.d;
};
const day = (ts: number, tool: ToolId = "claude-code"): Ev => prompt(undefined, ts, { tool, source: `${tool}.history`, window: "lifetime" });

describe("habit and rotation", () => {
  test("52 weeks; the days of each; weeks before a tool's data begins are not retained", () => {
    const h = habitOf([
      coverage("claude-code", { source: "claude-code.history", window: "lifetime", from: MONDAY - 9 * 7 * DAY, to: NOW }),
      coverage("claude-code", { from: MONDAY - 3 * 7 * DAY, to: NOW }),
      ...Array.from({ length: 7 }, (_, i) => day(MONDAY - 7 * DAY + i * DAY)), day(MONDAY), day(MONDAY + 1_000),
    ]);
    expect([h.weeks.length, h.all.length, h.weeks.at(-1), h.detailFrom]).toEqual([52, 52, "2026-W47", "2026-W44"]);
    const [t] = h.tools;
    expect(t!.days.slice(0, 42)).toEqual(Array(42).fill(null));
    expect(t!.days.slice(42)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 7, 1]);
    expect(h.all.slice(-2)).toEqual([7, 1]);
  });

  test("the 8 busiest tools, the rest counted", () => {
    const tools: ToolId[] = ["codex", "cursor", "copilot", "antigravity", "amp", "aider", "zed", "warp", "kiro", "goose"];
    const h = habitOf(tools.flatMap((t, i) => Array.from({ length: i + 1 }, (_, d) => day(NOW - d * DAY, t))));
    expect(h.tools.map((t) => t.tool)).toEqual([...tools].reverse().slice(0, 8));
    expect(h.moreTools).toBe(2);
  });

  test("each feature at the week it first shows, earliest first", () => {
    const mark = (ts: number, kind: "model-switch" | "compact-manual"): Ev => ({ k: "marker", tool: "claude-code", source: "claude-code.history", ts, kind });
    const h = habitOf([day(NOW - 20 * DAY), day(NOW), mark(NOW - 7 * DAY, "model-switch"), mark(NOW - 14 * DAY, "compact-manual")]);
    expect(h.features).toEqual([{ feature: "manual-compaction", week: "2026-W45" }, { feature: "model-switching", week: "2026-W46" }]);
  });
});
