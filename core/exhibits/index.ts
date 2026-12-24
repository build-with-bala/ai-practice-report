import { resolveExclusions } from "../analysis/labels";
import { buildSessionTable } from "../analysis/sessions";
import type { Exclusions } from "../analysis/types";
import type { Analysis } from "../analyze";
import type { ScanResult } from "../scan";
import { delegation } from "./delegation";
import { habit } from "./habit";
import { loupes } from "./loupe";
import { thenNow } from "./thennow";
import { treesOf } from "./trees";
import type { Exhibits, ExhibitsLocal } from "./types";
import { verification } from "./verification";

export type * from "./types";

/**
 * The exhibits of an analysis: pure and deterministic. `exclude` must be what `analyze` was given (labels or keys), so
 * both read the same sessions; the zone and the analysis time are the analysis's.
 */
export function computeExhibits(raw: ScanResult, a: Analysis, o: { exclude?: Exclusions } = {}): { exhibits: Exhibits; local: ExhibitsLocal } {
  const t = buildSessionTable(raw, { timeZone: a.meta.timeZone, exclude: resolveExclusions(raw, o.exclude).exclude });
  const trees = treesOf(t, raw.store);
  return {
    exhibits: { a: loupes(trees, t.activity.detailDays, a.meta.timeZone), b: delegation(trees, a), c: verification(a), d: habit(t, a), e: thenNow(t, raw, a) },
    local: { activeRepoKeys: [...new Set(t.detailTop.flatMap((r) => (r.repoKey === undefined ? [] : [r.repoKey])))].sort() },
  };
}
