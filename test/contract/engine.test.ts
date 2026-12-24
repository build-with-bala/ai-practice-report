// The engine surface the report app is built on: pinned types at compile time, pinned shapes at run time.
import { describe, expect, test } from "bun:test";
import type { SessionTable } from "../../core/analysis/types";
import { briefScore } from "../../core/analysis/walk";
import { analyze, buildSessionTable, childType, exportPayload, isAction, modelExportId, REPO_SIGNALS_DESCRIBE, type Analysis, type ComponentResult,
  type CoveragePanel, type DimensionResult, type Forensics, type Metric, type Overall, type RepoFacts } from "../../core/index";
import { mcpExportName, mcpLabels } from "../../core/privacy/allowlists";
import { loadReference } from "../../core/scoring/reference";
import { WEIGHTS } from "../../core/scoring/overall";
import { personaScan } from "../fixtures/personas";

const raw = personaScan("intermediate");
const a: Analysis = analyze(raw, { timeZone: "UTC" });

describe("the engine contract the report app consumes", () => {
  test("dimensions, components and the overall", () => {
    expect(a.dimensions).toHaveLength(7);
    const d: DimensionResult = a.dimensions[0]!;
    const c: ComponentResult = d.components[0]!;
    const o: Overall = a.overall;
    expect([typeof d.ratio, typeof d.n, typeof d.needs, typeof d.part, typeof c.raw, typeof o.coverage]).toEqual(["number", "number", "number", "string", "number", "string"]);
    expect(a.dimensions.reduce((s, x) => s + WEIGHTS[x.id], 0)).toBeCloseTo(1, 12);
    expect(Object.keys(loadReference("v0").components)).toHaveLength(21);
  });

  test("signals carry their window; turns per work is shown, never scored", () => {
    const m: Metric = a.signals.turnsPerWork;
    expect([m.window, typeof m.n]).toEqual(["detail", "number"]);
    expect(a.dimensions.flatMap((d) => d.components).some((c) => c.id === "ste.turnsPerWork")).toBe(false);
    for (const k of ["vae", "closure", "landedShare", "reworkShare", "prsPerWeek", "guardrails", "actionsPerTurn", "uncheckedCommandShare"] as const) expect(a.signals[k]).toHaveProperty("value");
  });

  test("the export round-trips, and a check in it carries no question", () => {
    const e = exportPayload(a, { schema: "aiprof/2" });
    expect(JSON.parse(e.json)).toEqual(e.value);
    const checks = (e.value as { forensics: { checks: Record<string, unknown>[] } }).forensics.checks;
    expect(Object.keys(checks[0]!).sort()).toEqual(["id", "n", "reason", "status", "tools", "values"]);
  });

  test("the session table takes no analysis time, and its activity is per tool", () => {
    const t: SessionTable = buildSessionTable(raw, { timeZone: "UTC" });
    expect(Object.keys(t.activity.byTool)).toEqual(["claude-code"]);
    expect([typeof isAction, typeof briefScore, childType("Explore")]).toEqual(["function", "function", "explore"]);
  });

  test("labels, names and repo roots", () => {
    expect([mcpExportName("github"), modelExportId("ft:gpt-4o:x:y:z")]).toEqual(["github", "fine-tuned"]);
    expect(mcpLabels(a.private.config)).toBeInstanceOf(Map);
    expect(raw.repos.roots).toBeInstanceOf(Map);
    const has: Array<keyof RepoFacts> = ["repoKey", "projectKeys", "hooks", "ci", "precommit", "instructions"];
    for (const k of has) expect(raw.repos.repos[0]).toHaveProperty(k);
    expect(REPO_SIGNALS_DESCRIBE.reads.length).toBeGreaterThan(0);
  });

  test("coverage rows list each source; the integrity band is one of four", () => {
    const row: CoveragePanel["rows"][number] = a.coverage.rows[0]!;
    expect(row.sources[0]).toHaveProperty("status");
    const bands: Forensics["band"][] = ["consistent", "consistent-with-notes", "inconsistent", "unverifiable"];
    expect(bands).toContain(a.forensics.band);
  });
});
