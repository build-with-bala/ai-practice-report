import type { Analysis } from "../analyze";
import type { VerificationExhibit } from "./types";

/** Exhibit C: the verification loop, read from the signals. */
export function verification(a: Analysis): VerificationExhibit {
  const s = a.signals;
  return {
    editTurns: s.evidence.editTurns, checked: s.vae.value, failing: s.closure.n, closed: s.closure.value, medianFixCycles: s.medianFixCycles,
    guardrails: s.guardrails.value, landed: s.landedShare.value, reworked: s.reworkShare.value, prsPerWeek: s.prsPerWeek.value,
    uncheckedCommands: s.uncheckedCommandShare.value, repoSignals: a.meta.repoSignals,
  };
}
