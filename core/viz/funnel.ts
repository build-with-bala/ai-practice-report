import type { VerificationExhibit } from "../exhibits/types";
import { barRow } from "./chart";
import { fmt } from "./fmt";
import { icon } from "./icons";

export interface FunnelLabels { edits: string; checked: string; unchecked: string; unrecognised: string; failing: string; closed: string; still: string;
  cycles: string; guardrails: string; landed: string; reworked: string; prs: string; notMeasured: string }

/** From this share of unchecked edit work on, the row is flagged. */
const UNCHECKED_FLAG = 0.25;
/** From this share of closed failures on, the row is a pass. */
const CLOSED_PASS = 0.8;

/**
 * The verification loop as rows of bars: edits, what was checked after them, what failed and was closed, then delivery.
 * A value that was not measured is a hatched bar with `labels.notMeasured`, never a zero.
 */
export function verificationFunnel(d: VerificationExhibit, o: { labels: FunnelLabels }): string {
  const L = o.labels;
  const share = (label: string, v: number | null, cls?: string, lead?: string): string =>
    barRow({ label, share: v, value: v === null ? L.notMeasured : fmt.share(v), ...(v === null || cls === undefined ? {} : { cls }), ...(v === null || lead === undefined ? {} : { lead }) });
  const unchecked = d.checked === null ? null : 1 - d.checked;
  // compared on whole tenths of a percent, so 1 − 0.75 is exactly the threshold
  const reaches = (v: number | null, min: number): boolean => v !== null && Math.round(v * 1000) >= Math.round(min * 1000);
  const flagged = reaches(unchecked, UNCHECKED_FLAG);
  const some = (n: number): number | null => (n > 0 ? 1 : 0);
  return '<ol class="bars">'
    + barRow({ label: L.edits, share: some(d.editTurns), value: fmt.count(d.editTurns) })
    + share(L.checked, d.checked)
    + share(L.unchecked, unchecked, flagged ? "m-flag" : "m-solid", flagged ? icon("flag", { label: "flag" }) : undefined)
    + (d.uncheckedCommands === null ? "" : share(L.unrecognised, d.uncheckedCommands))
    + barRow({ label: L.failing, share: some(d.failing), value: fmt.count(d.failing) })
    + share(L.closed, d.closed, reaches(d.closed, CLOSED_PASS) ? "m-pass" : "m-solid")
    + share(L.still, d.closed === null ? null : 1 - d.closed)
    + (d.medianFixCycles === null ? "" : barRow({ label: L.cycles, value: fmt.decimal(d.medianFixCycles, 1) }))
    + '</ol><ol class="bars">'
    + barRow({ label: L.guardrails, share: d.guardrails, value: d.guardrails === null ? L.notMeasured : `${fmt.decimal(3 * d.guardrails, 1)} of 3` })
    + share(L.landed, d.landed) + share(L.reworked, d.reworked)
    // pull requests come from the traces, not from the repos: shown whenever a tool records them
    + (d.prsPerWeek === null ? share(L.prs, null) : barRow({ label: L.prs, value: fmt.decimal(d.prsPerWeek, 1) }))
    + "</ol>";
}
