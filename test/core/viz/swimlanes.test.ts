import { describe, expect, test } from "bun:test";
import type { DayLoupe } from "../../../core/exhibits/types";
import { swimlanes } from "../../../core/viz/swimlanes";
import { auditOf, CLEAN, elementsIn, worstLoupe } from "../../kit/viz";

const SMALL: DayLoupe = {
  kind: "typical", spanMs: 5.5 * 3_600_000, binMs: 60_000, bins: 330, moreLanes: 0,
  lanes: [{ tool: "claude-code", origin: "human", prompts: [0, 40], work: [0, 29, 60, 89], waiting: [30, 39], children: [{ from: 5, to: 9, type: "explore", background: true }], moreChildren: 0 }],
  stats: { peakConcurrency: 1, medianUnattendedMs: 1_800_000, busyShare2: 0 }, n: { sessions: 1, actions: 40, prompts: 2 },
};

describe("swimlanes", () => {
  const out = swimlanes(SMALL, { id: "swim-a" });

  test("the element count follows the lanes and the ticks, never the data", () => {
    const [full, sparse] = [swimlanes(worstLoupe(), { id: "s" }), swimlanes(worstLoupe({ sparse: true }), { id: "s" })];
    expect(auditOf(full).elements).toBeLessThanOrEqual(150);
    expect(elementsIn(sparse)).toBe(elementsIn(full));
    expect(full.length).toBeLessThan(150_000);
  });

  test("one work path a lane, a relative axis, and nothing that names a day", () => {
    expect(out.match(/class="m-solid" d="M160 29H232V39H160zM304 29H376V39H304z"/g)?.length).toBe(1); // 30 minutes are 72 units
    expect([...out.matchAll(/>T\+(\d+)h</g)].map((m) => m[1])).toEqual(["0", "1", "2", "3", "4", "5"]);
    expect([...swimlanes(worstLoupe(), { id: "s" }).matchAll(/>T\+(\d+)h</g)].map((m) => m[1])).toEqual(["0", "2", "4", "6", "8", "10", "12", "14", "16", "18", "20", "22"]);
    expect(out).toContain('aria-label="1 session over 5 h 30 min, at most 1 working at once"');
  });

  test("it scrolls on screen and prints as two segments of the same groups", () => {
    expect(out).toContain('<div class="scroll-x" data-print="wrap"><svg class="mw-960" viewBox="0 0 952 52"');
    expect(out).toContain('<div class="print-chart" aria-hidden="true">');
    expect(out.match(/<use href="#swim-a-labels"\/>/g)?.length).toBe(2);
    expect([...out.matchAll(/viewBox="(\d+) 0 396 52"/g)].map((m) => m[1])).toEqual(["160", "556"]);
  });

  test("more sessions than lanes are counted; a clean page", () => {
    expect(swimlanes(worstLoupe(), { id: "s" })).toContain("+9 more sessions");
    expect(auditOf(swimlanes(worstLoupe(), { id: "s" }))).toMatchObject(CLEAN);
  });
});
