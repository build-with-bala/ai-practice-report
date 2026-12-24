import type { Analysis } from "../../core/index";
import { fmt } from "../../core/viz/fmt";
import { BAND_LABEL, VERDICT_FORMING, VERDICT_NONE, VERDICT_PHRASE } from "../copy";

const MIN_SCORE = 60;
const MIN_TENURE_WEEKS = 8;
const STEADY = 0.6;
const WEEKS_PER_MONTH = 4.345;
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** How long the practice was kept up, from the lifetime window alone: a share is never taken across two windows. */
function habitClause(a: Analysis): string | undefined {
  const { tenureWeeks, activeWeeks } = a.exposure;
  const tenure = tenureWeeks.value;
  const active = activeWeeks.lifetime.value;
  if (tenureWeeks.window !== "lifetime" || tenure === null || active === null || tenure < MIN_TENURE_WEEKS) return undefined;
  return active / tenure >= STEADY ? `you have kept that up most weeks for ${fmt.count(Math.max(2, Math.round(tenure / WEEKS_PER_MONTH)))} months` : `over ${fmt.count(active)} active weeks`;
}

/** One sentence: the two strongest dimensions with solid evidence, and how long it lasted. */
export function verdict(a: Analysis): string {
  const scored = a.dimensions.filter((d) => d.status === "scored");
  if (scored.length === 0) return VERDICT_NONE;
  const top = scored.filter((d) => (d.confidence === "medium" || d.confidence === "high") && d.score! >= MIN_SCORE).sort((x, y) => y.z! - x.z! || cmp(x.id, y.id)).slice(0, 2);
  if (top.length === 0) return VERDICT_FORMING;
  const habit = habitClause(a);
  const phrases = top.map((d) => VERDICT_PHRASE[d.id]);
  // "over N active weeks" is no clause of its own: it follows the last one
  const clauses = habit === undefined ? phrases : habit.startsWith("over ") ? [...phrases.slice(0, -1), `${phrases.at(-1)}, ${habit}`] : [...phrases, habit];
  const text = clauses.length === 3 ? `${clauses[0]}, ${clauses[1]}, and ${clauses[2]}.` : `${clauses.join(" and ")}.`;
  return text[0]!.toUpperCase() + text.slice(1);
}

/** The seal: flagged by a failed check, provisional without enough evidence, else struck with the overall band. */
export function sealState(a: Analysis): { state: "struck" | "provisional" | "flagged"; label: string } {
  if (a.forensics.band === "inconsistent") return { state: "flagged", label: "CHECK DATA" };
  if (a.overall.status !== "scored") return { state: "provisional", label: "PROVISIONAL" };
  return { state: "struck", label: BAND_LABEL[a.overall.band].toUpperCase() };
}
