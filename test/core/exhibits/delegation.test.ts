import { describe, expect, test } from "bun:test";
import { analyze, computeExhibits, type DelegationGroup, type Ev, type SessionRow } from "../../../core/index";
import { action, prompt, session } from "../../kit/events";
import { scanResultOf } from "../../kit/scanresult";

const T0 = Date.UTC(2026, 5, 1, 9);
const HOUR = 3_600_000;
const outline = (evs: Ev[]) => {
  const raw = scanResultOf([session("top", T0, T0 + HOUR), prompt("top", T0), action("top", T0 + 1), ...evs]);
  return computeExhibits(raw, analyze(raw, { timeZone: "UTC", bootstrap: 20 })).exhibits.b;
};
let ids = 0;
/** A subagent under `parent` with `actions` actions. */
const kid = (parent: string, over: Partial<Pick<SessionRow, "agentType" | "workflowId" | "background">>, actions = 1, id = `k${++ids}`): Ev[] =>
  [session(id, T0, T0 + HOUR, { parentId: parent, origin: "subagent", ...over }), ...Array.from({ length: actions }, (_, i) => action(id, T0 + i))];
const count = (gs: DelegationGroup[]): number => gs.reduce((s, g) => s + 1 + count(g.children), 0);

describe("the delegation outline", () => {
  test("siblings group by type, a workflow is one group of its agents, most actions first", () => {
    const b = outline([...[1, 2, 3].flatMap(() => kid("top", { agentType: "Explore" }, 2)), ...[1, 2, 3, 4].flatMap((i) => kid("top", { agentType: "0123456789abcdef", workflowId: "wf", background: i === 1 }, 3))]);
    expect(b.root).toEqual({ tool: "claude-code", actions: 19, more: 0, groups: [
      { type: "workflow", count: 1, actions: 12, background: 1, more: 0, children: [{ type: "custom", count: 4, actions: 12, background: 1, children: [], more: 0 }] },
      { type: "explore", count: 3, actions: 6, background: 0, children: [], more: 0 },
    ] });
    expect([b.sessionsWithChildren, b.n]).toEqual([1, 1]);
  });

  test("at most 8 groups a level, the rest counted; 20 agent types make at most 6", () => {
    const flows = outline(Array.from({ length: 300 }, (_, i) => kid("top", { agentType: "Explore", workflowId: `w${i % 20}` })).flat());
    expect([flows.root!.groups.length, flows.root!.more]).toEqual([8, 12]);
    const types = ["Explore", "Plan", "code-reviewer", "implementer", ...Array.from({ length: 16 }, (_, i) => `own-${i}`)];
    const typed = outline(Array.from({ length: 300 }, (_, i) => kid("top", { agentType: types[i % 20]! })).flat());
    expect(typed.root!.groups.length).toBeLessThanOrEqual(6);
    expect(typed.root!.groups.reduce((s, g) => s + g.count, 0)).toBe(300);
  });

  test("at most 48 groups in the whole tree, breadth first, and 3 levels", () => {
    const evs: Ev[] = [];
    for (let i = 0; i < 8; i++) {
      evs.push(...kid("top", { workflowId: `a${i}`, agentType: "x" }, 1, `a${i}`));
      for (let j = 0; j < 8; j++) evs.push(...kid(`a${i}`, { workflowId: `a${i}b${j}`, agentType: "x" }, 1, `a${i}b${j}`));
    }
    const { root } = outline(evs);
    expect([root!.groups.length, count(root!.groups)]).toEqual([8, 48]);
    expect(root!.groups.every((g) => g.children.length === 1)).toBe(true); // the agents of each workflow, before any goes deeper
    const deep = root!.groups.map((g) => g.children[0]!);
    expect(deep.reduce((s, g) => s + g.children.length + g.more, 0)).toBe(64);
    expect(deep.every((g) => g.children.every((c) => c.children.length === 0 && c.more === 1))).toBe(true); // a fourth level is counted, not drawn
  });

  test("no delegation: no root", () => {
    expect(outline([])).toMatchObject({ root: null, sessionsWithChildren: 0, n: 1 });
  });
});
