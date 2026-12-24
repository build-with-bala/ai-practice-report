import { describe, expect, test } from "bun:test";
import { KIT_CLASSES } from "../../../core/viz/css";
import { barList, smallMultiples } from "../../../core/viz/bars";
import { coverageStrip, type CoverageCell } from "../../../core/viz/coverage";
import { delegationOutline } from "../../../core/viz/delegation";
import { verificationFunnel } from "../../../core/viz/funnel";
import { habitLanes } from "../../../core/viz/habit";
import { swimlanes } from "../../../core/viz/swimlanes";
import { thenNowTable } from "../../../core/viz/thennow";
import { auditOf, cappedTree, CLEAN, elementsIn, FUNNEL, HABIT, LABELS, THEN_NOW, worstLoupe } from "../../kit/viz";

const funnel = (over: Partial<typeof FUNNEL>): string => verificationFunnel({ ...FUNNEL, ...over }, { labels: LABELS });
const row = (html: string, label: string): string => html.split("<li>").find((r) => r.includes(`>${label}<`))!;
const table = (d = THEN_NOW): string => thenNowTable(d, { rowLabel: (id) => `row ${id}`, value: (_, v) => String(v) });
const strip = (status: CoverageCell["status"], beta = false): string => coverageStrip([{ tool: "codex", cells: [{ window: "detail", status, beta, span: "Mar 2026" }] }]);

describe("the verification funnel", () => {
  test("a quarter of the edit work unchecked raises the flag, exactly there", () => {
    expect(row(funnel({ checked: 0.8 }), "Not checked")).not.toContain("m-flag");
    expect(row(funnel({ checked: 0.75 }), "Not checked")).toContain("m-flag");
    expect(row(funnel({ checked: 0.75 }), "Not checked")).toContain('aria-label="flag"');
  });
  test("four in five failures closed is a pass", () => {
    expect(row(funnel({ closed: 0.8 }), "Closed")).toContain("m-pass");
    expect(row(funnel({ closed: 0.79 }), "Closed")).not.toContain("m-pass");
  });
  test("what was not measured is hatched and says so, never zero; PRs do not need the repos", () => {
    const off = funnel({ repoSignals: "off", guardrails: null, landed: null, reworked: null });
    for (const l of [LABELS.guardrails, LABELS.landed, LABELS.reworked]) expect(row(off, l)).toMatch(/m-hatch.*not measured/);
    expect(row(off, LABELS.prs)).toContain("2.4");
    expect(row(funnel({ checked: null }), "Not checked")).toMatch(/m-hatch.*not measured/);
    expect(row(funnel({}), LABELS.guardrails)).toContain("1.5 of 3");
  });
});

describe("the delegation outline", () => {
  test("nested lists, a count of what is not shown, and the runs by type", () => {
    const out = delegationOutline(cappedTree());
    expect(out).toContain("Explore × 3 · 12 actions");
    expect(out).toContain('<li class="c-muted">+12 more</li>');
    expect(out).toContain('aria-label="Subagent runs by type: Explore 140, Custom 72, Review 9"');
    expect(out.match(/<ol/g)!.length).toBeGreaterThan(8);
  });
  test("at its caps at most 500 elements, whatever the counts", () => {
    expect(elementsIn(delegationOutline(cappedTree()))).toBeLessThanOrEqual(500);
    expect(elementsIn(delegationOutline(cappedTree(10)))).toBe(elementsIn(delegationOutline(cappedTree())));
  });
  test("no delegation draws nothing", () => {
    expect(delegationOutline({ root: null, byType: {}, sessionsWithChildren: 0, n: 4 })).toBe("");
  });
});

describe("then and now", () => {
  test("each verdict has its mark and its word", () => {
    const out = table();
    for (const [mark, word] of [["m-pass", "better"], ["m-axis", "same"], ["m-flag", "worse"], ["m-hatch", "not enough data"]]) expect(out).toMatch(new RegExp(`${mark}"[^/]*/></svg>${word}`));
    expect(out).toContain("Oct 2025 to Jan 2026");
  });
  test("a short history says what it needs", () => {
    expect(table({ status: "insufficient", spanDays: 100, needs: 180, rows: [] })).toContain("needs 180 days of history; this one spans 100");
  });
});

describe("the coverage strip", () => {
  test("every state has a mark and words", () => {
    const states: [CoverageCell["status"], string, string][] = [["ok", "m-solid", "read"], ["empty", "m-hollow", "empty"], ["absent", "m-axis", "not found"],
      ["present-undecodable", "m-hatch", "found, not decodable"], ["drift", "c-vermilion", "format changed?"], ["error", "c-vermilion", "could not read"]];
    for (const [s, mark, word] of states) { expect(strip(s)).toContain(mark); expect(strip(s)).toContain(word); }
    expect(strip("none")).not.toContain("<svg");
    expect(strip("ok", true)).toContain(">beta<");
  });
});

describe("bars", () => {
  test("widths are shares of the largest value or of max", () => {
    const items = [{ label: "a<b", value: 4, display: "4" }, { label: "c", value: 1, display: "1" }];
    expect([...barList(items).matchAll(/class="m-solid" width="([\d.]+)"/g)].map((m) => m[1])).toEqual(["100", "25"]);
    expect([...barList(items, { max: 8 }).matchAll(/class="m-solid" width="([\d.]+)"/g)].map((m) => m[1])).toEqual(["50", "12.5"]);
    expect(barList(items)).toContain("a&lt;b");
    expect(barList([])).toBe('<ol class="bars"></ol>');
  });
});

test("every primitive on one page: canonical, covered by the fonts, no class the kit does not style", () => {
  const body = [swimlanes(worstLoupe(), { id: "s1" }), delegationOutline(cappedTree()), funnel({}), habitLanes(HABIT), table(), strip("drift", true),
    smallMultiples([{ title: "Languages", body: barList([{ label: "Go", value: 2, display: "2" }]) }])].join("");
  expect(auditOf(body)).toMatchObject(CLEAN);
  const used = new Set([...body.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1]!.split(" ")));
  expect([...used].filter((c) => !KIT_CLASSES.includes(c))).toEqual([]);
});
