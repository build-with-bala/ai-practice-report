import { describe, expect, test } from "bun:test";
import { analyze, computeExhibits, type Ev } from "../../../core/index";
import { action, prompt, session } from "../../kit/events";
import { scanResultOf } from "../../kit/scanresult";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const T0 = Date.UTC(2026, 5, 1, 9);
const loupesOf = (evs: Ev[]) => {
  const raw = scanResultOf(evs);
  return computeExhibits(raw, analyze(raw, { timeZone: "UTC", bootstrap: 20 })).exhibits.a;
};
/** `n` sessions of a day working in the same ten minutes, each with `actions` actions a minute apart. */
const together = (day: number, n: number, actions: number): Ev[] => Array.from({ length: n }, (_, i) => {
  const at = T0 + day * DAY + i * MIN;
  const id = `d${day}s${i}`;
  return [session(id, at, at + actions * MIN), prompt(id, at), ...Array.from({ length: actions }, (_, k) => action(id, at + k * MIN))];
}).flat();

describe("a day under the loupe", () => {
  test("the lower median day by actions is typical, the day with most sessions at once is the peak", () => {
    const [typical, peak, ...rest] = loupesOf([...together(0, 2, 5), ...together(1, 1, 3), ...together(2, 4, 4)]);
    expect(rest).toEqual([]);
    expect([typical!.kind, typical!.n]).toEqual(["typical", { sessions: 2, actions: 10, prompts: 2 }]);
    expect([peak!.kind, peak!.n.sessions, peak!.stats.peakConcurrency]).toEqual(["peak", 4, 4]);
    expect(loupesOf(together(0, 2, 5)).map((l) => l.kind)).toEqual(["typical"]); // one day is both
    expect(loupesOf([session("a", T0, T0 + HOUR)])).toEqual([]); // no typed prompt: no active day
  });

  test("a day has at most 600 bins, each a whole number of minutes", () => {
    const at = T0 - 9 * HOUR;
    const [l] = loupesOf([session("a", at, at + 23 * HOUR), prompt("a", at), action("a", at + 23 * HOUR)]);
    expect(l!.bins).toBeLessThanOrEqual(600);
    expect([l!.binMs % MIN, l!.binMs, l!.bins, l!.spanMs]).toEqual([0, 3 * MIN, 460, 23 * HOUR]);
    expect(l!.lanes[0]!.work).toEqual([459, 459]); // the last event sits in the last bin
  });

  test("runs of work, waiting up to the next prompt, and unattended runs", () => {
    const [l] = loupesOf([session("a", T0, T0 + 200 * MIN), prompt("a", T0),
      ...[0, 1, 2, 3].map((m) => action("a", T0 + m * MIN)), // set off by the prompt, never interrupted: 4 min
      prompt("a", T0 + 10 * MIN), ...[10, 11, 12, 13, 14, 15].map((m) => action("a", T0 + m * MIN)), prompt("a", T0 + 12 * MIN), // interrupted
      action("a", T0 + 20 * MIN), prompt("a", T0 + 100 * MIN)]); // the next prompt is beyond the task gap
    const lane = l!.lanes[0]!;
    expect(lane.prompts).toEqual([0, 10, 12, 99]);
    expect(lane.work).toEqual([0, 3, 10, 15, 20, 20]);
    expect(lane.waiting).toEqual([4, 9]);
    expect(l!.stats).toEqual({ peakConcurrency: 1, medianUnattendedMs: 2.5 * MIN, busyShare2: 0 });
  });

  test("meta, denied and cancelled calls are no work", () => {
    const [l] = loupesOf([session("a", T0, T0 + HOUR), prompt("a", T0), action("a", T0 + 5 * MIN, { category: "meta" }), action("a", T0 + 6 * MIN, { outcome: "denied" })]);
    expect([l!.n.actions, l!.lanes[0]!.work, l!.stats]).toEqual([0, [], { peakConcurrency: 0, medianUnattendedMs: null, busyShare2: null }]);
  });

  test("subagents work in their session's lane; 12 lanes and 24 children at most, the rest counted", () => {
    const kid = (i: number): Ev[] => [session(`k${i}`, T0 + i * MIN, T0 + i * MIN + 1, { parentId: "d0s0", origin: "subagent", agentType: "Explore", background: i === 0 }), action(`k${i}`, T0 + i * MIN)];
    const [l] = loupesOf([...together(0, 15, 2), ...Array.from({ length: 30 }, (_, i) => kid(i)).flat()]);
    expect([l!.lanes.length, l!.moreLanes, l!.n.sessions]).toEqual([12, 3, 15]);
    expect([l!.lanes[0]!.children.length, l!.lanes[0]!.moreChildren]).toEqual([24, 6]);
    expect(l!.lanes[0]!.children[0]).toEqual({ from: 0, to: 0, type: "explore", background: true });
    expect(l!.lanes[0]!.work).toEqual([0, 28]); // the last bin takes the last event
    expect(JSON.stringify(l)).not.toMatch(/\d{13}/); // nothing absolute
  });
});
