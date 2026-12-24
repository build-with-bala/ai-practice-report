import { barRow } from "./chart";
import { esc } from "./html";

export interface BarItem { label: string; value: number; display: string }

/** Labelled bars, each a share of the largest value or of `max`. */
export function barList(items: readonly BarItem[], o: { max?: number } = {}): string {
  const max = o.max ?? Math.max(0, ...items.map((i) => i.value));
  return `<ol class="bars">${items.map((i) => barRow({ label: i.label, share: max > 0 ? i.value / max : 0, value: i.display })).join("")}</ol>`;
}

/** Small charts side by side, each under its title. */
export function smallMultiples(panels: ReadonlyArray<{ title: string; body: string }>): string {
  return `<div class="multiples">${panels.map((p) => `<section><h4 class="tag">${esc(p.title)}</h4>${p.body}</section>`).join("")}</div>`;
}
