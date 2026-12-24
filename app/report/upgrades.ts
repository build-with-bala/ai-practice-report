import type { ExhibitId } from "../../core/exhibits/types";
import type { Analysis, DimensionId } from "../../core/index";
import { WEIGHTS } from "../../core/scoring/overall";
import { fmt } from "../../core/viz/fmt";
import { COMPONENT } from "../copy";
import type { RepoSummary } from "../names";

export interface Upgrade { component: string; dimension: DimensionId; title: string; evidence: string; cites: ExhibitId; why: string; steps: string[]; repos: string[] }

/** A component at or above this adjusted z needs no upgrade. */
const GOOD = 0.5;
const MAX_UPGRADES = 3;
const MAX_REPOS = 5;
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** A component's raw value as the ledger and the upgrades print it; `—` for none. */
export function componentValue(id: string, raw: number | null): string {
  if (raw === null) return "—";
  switch (COMPONENT[id]?.unit) {
    case "share": return fmt.share(raw);
    case "rate": return fmt.decimal(raw, 1);
    case "count": return id === "ctx.artifacts" ? fmt.decimal(raw, 1) : fmt.count(raw);
    case "tokens": return fmt.tokens(raw);
    case "of3": return `${fmt.decimal(3 * raw, 1)} of 3`;
    case "of5": return `${fmt.decimal(5 * raw, 1)} of 5 marks`;
    default: return fmt.decimal(raw, 2); // rho, log2
  }
}

/** The repos an upgrade is about, busiest first. */
function reposFor(id: string, repos: readonly RepoSummary[]): string[] {
  const active = repos.filter((r) => r.active);
  const lacking = id === "ver.guardrails" ? active.filter((r) => !r.has.ci || !r.has.testInInstructions) : id === "ctx.instructions" ? active.filter((r) => !r.has.maintained) : [];
  return lacking.slice(0, MAX_REPOS).map((r) => r.name);
}

/**
 * At most three upgrades, one per dimension: the measured components of scored dimensions whose z, shrunk by the
 * dimension's evidence as its score is, falls short of `GOOD`, by how much they would move the overall. Fewer when
 * fewer fall short; never padded.
 */
export function pickUpgrades(a: Analysis, repos: readonly RepoSummary[]): Upgrade[] {
  const candidates = a.dimensions.filter((d) => d.status === "scored").flatMap((d) => d.components
    .filter((c) => c.status === "ok" && c.z !== null && COMPONENT[c.id] !== undefined)
    .map((c) => ({ d, c, z: (c.z! * d.ratio) / (d.ratio + 1) })))
    .filter((x) => x.z < GOOD)
    .map((x) => ({ ...x, priority: WEIGHTS[x.d.id] * x.c.weight * (GOOD - x.z) }))
    .sort((x, y) => y.priority - x.priority || cmp(x.c.id, y.c.id));
  const out: Upgrade[] = [];
  const taken = new Set<DimensionId>();
  for (const { d, c } of candidates) {
    if (out.length === MAX_UPGRADES) break;
    if (taken.has(d.id)) continue;
    taken.add(d.id);
    const copy = COMPONENT[c.id]!;
    const apt = a.signals.actionsPerTurn.value;
    const fill: Record<string, string> = { v: componentValue(c.id, c.raw), inv: c.raw === null ? "—" : fmt.share(1 - c.raw), n: fmt.count(c.n), apt: apt === null ? "—" : fmt.decimal(apt, 1) };
    out.push({ component: c.id, dimension: d.id, title: copy.title, evidence: copy.evidence.replace(/\{(\w+)\}/g, (_, k: string) => fill[k] ?? "—"),
      cites: copy.cites, why: copy.why, steps: [...copy.steps], repos: reposFor(c.id, repos) });
  }
  return out;
}
