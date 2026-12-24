import { describe, expect, test } from "bun:test";
import { analyze, computeExhibits, type Exclusions, type Exhibits, type ScanResult } from "../../../core/index";
import { personaScan } from "../../fixtures/personas";
import { expectNoCanaries } from "../../kit/canary";
import { scanResultOf } from "../../kit/scanresult";
import { synthStore } from "../../kit/synth";

const run = (raw: ScanResult, exclude?: Exclusions) =>
  computeExhibits(raw, analyze(raw, { timeZone: "UTC", bootstrap: 20, ...(exclude ? { exclude } : {}) }), exclude ? { exclude } : {});
/** Every number in a value is finite (JSON would turn NaN into null). */
const finite = (v: unknown): boolean => (typeof v === "number" ? Number.isFinite(v) : v !== null && typeof v === "object" ? Object.values(v).every(finite) : true);

describe("computeExhibits", () => {
  const raw = personaScan("expert");
  const x: Exhibits = run(raw).exhibits;

  test("is deterministic, and is plain JSON with finite numbers", () => {
    expect(run(raw)).toEqual(run(raw));
    expect(JSON.parse(JSON.stringify(x))).toEqual(x);
    expect(finite(x)).toBe(true);
  });

  test("shows the expert's practice", () => {
    expect(x.a.map((l) => l.kind)).toEqual(["typical", "peak"]);
    expect(x.b.root!.groups.length).toBeGreaterThan(0);
    expect(x.c.checked).toBeCloseTo(0.75, 1);
    expect(x.d.tools.map((t) => t.tool)).toEqual(["claude-code"]);
  });

  test("holds no name, id or path; the repos are keyed hashes", () => {
    const c = run(personaScan("expert", { canaries: true }));
    expectNoCanaries(c);
    expect(c.local.activeRepoKeys.length).toBe(5);
    for (const k of c.local.activeRepoKeys) expect(k).toMatch(/^[0-9a-f]{16}$/);
  });

  test("an exclusion, by label or by key, leaves the same exhibits; an unknown project throws", () => {
    const p = analyze(raw, { timeZone: "UTC", bootstrap: 20 }).projects[0]!;
    const byLabel = run(raw, { projects: [p.label] });
    expect(byLabel).toEqual(run(raw, { projects: [p.key] }));
    expect(byLabel.local.activeRepoKeys.length).toBe(4);
    expect(() => computeExhibits(raw, analyze(raw, { timeZone: "UTC", bootstrap: 20 }), { exclude: { projects: ["P-0000"] } })).toThrow();
  });

  test("a date range clips every exhibit", () => {
    const from = raw.finishedAt - 14 * 86_400_000;
    const cut = run(raw, { from }).exhibits;
    expect(cut.d.all.slice(0, -4).every((n) => n === 0)).toBe(true);
    expect(cut.b.n).toBeLessThan(x.b.n);
    expect(cut.e.status).toBe("insufficient");
  });

  test("an empty history: nothing drawn, nothing broken", () => {
    const e = run(scanResultOf([], { finishedAt: Date.UTC(2026, 10, 18) })).exhibits;
    expect([e.a, e.b.root, e.e.status, e.d.all.every((n) => n === 0), e.d.tools]).toEqual([[], null, "insufficient", true, []]);
    expect(finite(e)).toBe(true);
  });

  test("300,000 events stay within the payload's bounds", () => {
    const big = synthStore(300_000);
    const a = analyze(big, { timeZone: "UTC", bootstrap: 1 });
    const at = performance.now();
    const { exhibits } = computeExhibits(big, a);
    const ms = performance.now() - at;
    expect(JSON.stringify(exhibits).length).toBeLessThan(120_000);
    expect(ms).toBeLessThan(process.env.CI === "true" ? 20_000 : 5_000); // a runaway guard: about a second alone
  }, 60_000);
});
