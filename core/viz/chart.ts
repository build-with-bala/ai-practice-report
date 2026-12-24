import { attr, capsText, esc } from "./html";

/*
 * What the exhibit renderers share: coordinates, the bar, the legend, and the print form of a chart with a time axis.
 *
 * A wide chart (a label column, then a plot) scrolls inside its box on screen. On paper it can neither scroll nor shrink:
 * 12 px labels would fall under the 7.5 pt minimum. So it prints as segments, each showing the label column and one part
 * of the plot at a readable scale. A segment draws nothing twice: it refers to the screen chart's groups with `<use>`,
 * so the element count does not grow with the data.
 */

/** A number as SVG coordinate text: at most two decimals, no trailing zeros, no `-0`. */
export const num = (x: number): string => String(Math.round(x * 100) / 100 + 0);

/** The label column of a chart with a time axis, and where its plot starts. */
export const LABEL_WIDTH = 152;
export const PLOT_X = 160;

/** A label cut to the column: mono 12 caps with its tracking is 8.16 units a character. */
export function cut(s: string, max = 18): string {
  const chars = [...s];
  return chars.length <= max ? s : chars.slice(0, max - 1).join("") + "…";
}

/** A share of a full bar, 6 units high, on its track. Stretches with its column: it has no text and no round mark. */
export function barSvg(share: number | null, cls = "m-solid"): string {
  const w = share === null || !Number.isFinite(share) ? null : 100 * Math.min(1, Math.max(0, share));
  return '<svg class="bar" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true" focusable="false">'
    + (w === null ? '<rect class="m-hatch" width="100" height="6"/>' : `<rect class="m-track" width="100" height="6"/><rect${attr("class", cls)} width="${num(w)}" height="6"/>`) + "</svg>";
}

/** One row of a bar table: label, bar, value. A row with no `share` is a plain figure, with no bar; `lead` is markup before the value (an icon). */
export function barRow(r: { label: string; share?: number | null; value: string; cls?: string; lead?: string }): string {
  return `<li><span class="bars__label t-mono-14">${esc(r.label)}</span>${r.share === undefined ? "<span></span>" : barSvg(r.share, r.cls)}<span class="bars__value t-mono-14">${r.lead ?? ""}${esc(r.value)}</span></li>`;
}

/** One legend mark on the 12 × 12 icon grid. */
export const swatch = (body: string): string => `<svg class="icon" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">${body}</svg>`;

/** A chart's legend: each mark with its meaning. */
export function legend(items: readonly (readonly [string, string])[]): string {
  return '<p class="legend">' + items.map(([mark, label]) => `<span>${mark}${capsText(label)}</span>`).join("") + "</p>";
}

/**
 * A chart with a label column and a plot from `PLOT_X`: the screen SVG in its scroll box, and its print segments. The
 * screen box starts at its end when `end` is set.
 */
export function timeChart(o: { id: string; label: string; labels: string; plot: string; plotWidth: number; height: number; minWidth: "mw-960" | "mw-888"; end?: boolean; segments: number }): string {
  const width = PLOT_X + o.plotWidth;
  const part = o.plotWidth / o.segments;
  const segment = (i: number): string => `<svg viewBox="0 0 ${num(PLOT_X + part)} ${num(o.height)}" focusable="false"><use${attr("href", `#${o.id}-labels`)}/>`
    + `<svg x="${PLOT_X}" y="0" width="${num(part)}" height="${num(o.height)}" viewBox="${num(PLOT_X + i * part)} 0 ${num(part)} ${num(o.height)}"><use${attr("href", `#${o.id}-plot`)}/></svg></svg>`;
  return `<div class="scroll-x" data-print="wrap"${o.end ? ' data-scroll="end"' : ""}><svg class="${o.minWidth}" viewBox="0 0 ${num(width)} ${num(o.height)}" role="img"${attr("aria-label", o.label)} focusable="false">`
    + `<g${attr("id", `${o.id}-labels`)}>${o.labels}</g><g${attr("id", `${o.id}-plot`)}>${o.plot}</g></svg></div>`
    + `<div class="print-chart" aria-hidden="true">${Array.from({ length: o.segments }, (_, i) => segment(i)).join("")}</div>`;
}
