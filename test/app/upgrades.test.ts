import { describe, expect, test } from "bun:test";
import { COMPONENT } from "../../app/copy";
import { repoSummaries, type RepoSummary } from "../../app/names";
import { componentValue, pickUpgrades } from "../../app/report/upgrades";
import { sealState, verdict } from "../../app/report/verdict";
import { VERDICT_FORMING, VERDICT_NONE, VERDICT_PHRASE } from "../../app/copy";
import { analyze, computeExhibits, type Analysis } from "../../core/index";
import { personaScan, type PersonaKind } from "../fixtures/personas";
import { scanResultOf } from "../kit/scanresult";

const cache = new Map<PersonaKind, { a: Analysis; repos: RepoSummary[] }>();
const of = (kind: PersonaKind) => {
  let v = cache.get(kind);
  if (!v) {
    const raw = personaScan(kind);
    const a = analyze(raw, { timeZone: "UTC", bootstrap: 40 });
    cache.set(kind, (v = { a, repos: repoSummaries(raw, a, computeExhibits(raw, a).local, { anonymize: false, home: "/home/dev", platform: "linux" }) }));
  }
  return structuredClone(v);
};

describe("upgrades", () => {
  test("three for the intermediate practice, each in its own dimension, with evidence filled in and an exhibit cited", () => {
    const { a, repos } = of("intermediate");
    const up = pickUpgrades(a, repos);
    expect(up).toHaveLength(3);
    expect(new Set(up.map((u) => u.dimension)).size).toBe(3);
    for (const u of up) {
      expect(u.evidence).not.toMatch(/[{}—]/);
      expect("abcdef").toContain(u.cites);
      const c = a.dimensions.flatMap((d) => d.components).find((x) => x.id === u.component)!;
      if (COMPONENT[u.component]!.evidence.includes("{v}")) expect(u.evidence).toContain(componentValue(c.id, c.raw));
    }
  });

  test("the weakest guardrails come first and name the active repos that lack them, busiest first", () => {
    const { a } = of("intermediate");
    for (const d of a.dimensions) for (const c of d.components) c.z = c.id === "ver.guardrails" ? -3 : 0.4;
    const repo = (name: string, sessions: number, ci: boolean, active = true): RepoSummary =>
      ({ repoKey: name, label: name, name, projectLabels: [], sessions, active, has: { hook: false, ci, testInInstructions: ci, maintained: true } });
    const [first] = pickUpgrades(a, [repo("busy", 9, false), repo("fine", 8, true), repo("quiet", 1, false), repo("old", 1, false, false)]);
    expect([first!.component, first!.repos]).toEqual(["ver.guardrails", ["busy", "quiet"]]);
  });

  test("nothing is padded: a practice above the bar has none", () => {
    const { a, repos } = of("expert");
    for (const d of a.dimensions) { d.ratio = 10; for (const c of d.components) c.z = 0.6; }
    expect(pickUpgrades(a, repos)).toEqual([]);
  });

  test("values print by their unit", () => {
    expect([componentValue("ver.vae", 0.39), componentValue("jud.cost", 600_000), componentValue("jud.rho", 0.153), componentValue("ctx.briefs", 0.4), componentValue("ver.guardrails", 0.5), componentValue("lev.run", 12), componentValue("ctx.artifacts", 3.6), componentValue("jud.rho", null)])
      .toEqual(["39%", "600k", "0.15", "2.0 of 5 marks", "1.5 of 3", "12", "3.6", "—"]);
  });
});

describe("the verdict", () => {
  test("an expert: the two strongest dimensions and the habit, one sentence", () => {
    const { a } = of("expert");
    const v = verdict(a);
    const top = [...a.dimensions].filter((d) => d.confidence !== "low").sort((x, y) => y.z! - x.z!).slice(0, 2);
    for (const d of top) expect(v.toLowerCase()).toContain(VERDICT_PHRASE[d.id].toLowerCase());
    expect(v).toMatch(/^[A-Z].*\.$/);
    expect(v).toMatch(/most weeks for \d+ months\.$/);
  });
  test("the habit is read from the lifetime window alone", () => {
    const { a } = of("expert");
    a.exposure.tenureWeeks.window = "detail";
    expect(verdict(a)).not.toMatch(/weeks/);
    a.exposure.tenureWeeks.window = "lifetime";
    a.exposure.activeWeeks.lifetime.value = 5;
    expect(verdict(a)).toMatch(/, over 5 active weeks\.$/);
  });
  test("nothing strong yet, or nothing scored", () => {
    expect(verdict(of("novice").a)).toBe(VERDICT_FORMING);
    expect(verdict(analyze(scanResultOf([], { finishedAt: 1.7e12 }), { timeZone: "UTC", bootstrap: 5 }))).toBe(VERDICT_NONE);
  });
});

test("the seal: flagged by a failed check, provisional without evidence, struck otherwise (an unverifiable history is neutral)", () => {
  const { a } = of("expert");
  a.forensics.band = "unverifiable";
  expect(sealState(a)).toEqual({ state: "struck", label: "EXCEPTIONAL" });
  a.forensics.band = "inconsistent";
  expect(sealState(a)).toEqual({ state: "flagged", label: "CHECK DATA" });
  a.forensics.band = "consistent";
  a.overall = { ...a.overall, status: "insufficient" };
  expect(sealState(a)).toEqual({ state: "provisional", label: "PROVISIONAL" });
});
