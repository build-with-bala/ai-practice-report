import type { ThenNow, ThenNowRow } from "../exhibits/types";
import { swatch } from "./chart";
import { fmt } from "./fmt";
import { esc } from "./html";

const MARK: Readonly<Record<ThenNowRow["verdict"], string>> = { better: "m-pass", worse: "m-flag", same: "m-axis", "n/a": "m-hatch" };
const WORD: Readonly<Record<ThenNowRow["verdict"], string>> = { better: "better", worse: "worse", same: "same", "n/a": "not enough data" };

/** The first 90 days against the last 90, row by row with a verdict; what is missing when the history is too short. */
export function thenNowTable(d: ThenNow, o: { rowLabel: (id: ThenNowRow["id"]) => string; value: (row: ThenNowRow, v: number) => string }): string {
  if (d.status === "insufficient" || !d.then || !d.now) {
    return `<p class="t-mono-14 c-muted">${esc(`needs ${d.needs} days of history; this one spans ${fmt.count(d.spanDays)}`)}</p>`;
  }
  const months = (w: { from: string; to: string }): string => (w.from === w.to ? fmt.month(w.from) : `${fmt.month(w.from)} to ${fmt.month(w.to)}`);
  const cell = (r: ThenNowRow, v: number | null): string => `<td class="num">${esc(v === null ? "—" : o.value(r, v))}</td>`;
  return '<div class="scroll-x"><table class="then-now"><thead><tr><th>Measure</th>'
    + `<th class="num">${esc(months(d.then))}</th><th class="num">${esc(months(d.now))}</th><th>Reads</th></tr></thead><tbody>`
    + d.rows.map((r) => `<tr><td>${esc(o.rowLabel(r.id))}</td>${cell(r, r.then)}${cell(r, r.now)}<td><span class="mark-text">`
      + `${swatch(`<circle class="${MARK[r.verdict]}" cx="6" cy="6" r="4"/>`)}${WORD[r.verdict]}</span></td></tr>`).join("") + "</tbody></table></div>";
}
