import type { HabitExhibit } from "../exhibits/types";
import { cut, legend, LABEL_WIDTH, num, PLOT_X, swatch, timeChart } from "./chart";
import { fmt } from "./fmt";
import { attr, esc } from "./html";
import { FEATURE_LABEL, TOOL_LABEL } from "./labels";
import { heatLevel } from "./tokens";

type Level = 0 | 1 | 2 | 3 | 4;
const CELL = 12;
const PITCH = 14;
const ROW = 18;
const TOP = 20;

/** One path per level used, and one hatch path for the cells that hold null. `at` places cell `i`. */
function cellPaths(cells: ReadonlyArray<Level | null>, at: (i: number) => { x: number; y: number }): string {
  const d = new Map<string, string>();
  cells.forEach((c, i) => {
    const cls = c === null ? "m-hatch" : `m-heat-${c}`;
    const p = at(i);
    d.set(cls, `${d.get(cls) ?? ""}M${num(p.x)} ${num(p.y)}h${CELL}v${CELL}h-${CELL}z`);
  });
  return [...d].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([cls, path]) => `<path${attr("class", cls)} d="${path}"/>`).join("");
}

/** A grid of fixed heat levels, `columns` wide; null cells are hatched (not retained). Marks only: the caller names it. */
export function heatmap(cells: ReadonlyArray<Level | null>, o: { columns: number }): string {
  const columns = Math.max(1, Math.floor(o.columns));
  const rows = Math.ceil(cells.length / columns);
  const size = (n: number): number => Math.max(CELL, n * PITCH - (PITCH - CELL));
  return `<svg viewBox="0 0 ${size(columns)} ${size(rows)}" width="${size(columns)}" height="${size(rows)}" aria-hidden="true" focusable="false">`
    + cellPaths(cells, (i) => ({ x: (i % columns) * PITCH, y: Math.floor(i / columns) * PITCH })) + "</svg>";
}

/** Active days a week over 52 weeks, for everything and per tool, with the week each feature first shows. */
export function habitLanes(d: HabitExhibit, o: { id?: string } = {}): string {
  const rows: { label: string; days: ReadonlyArray<number | null> }[] = [{ label: "All tools", days: d.all }, ...d.tools.map((t) => ({ label: TOOL_LABEL[t.tool], days: t.days }))];
  const x = (week: number): number => PLOT_X + week * PITCH;
  const plotWidth = d.weeks.length * PITCH;
  const bottom = TOP + ROW * rows.length;
  const index = new Map(d.weeks.map((w, i) => [w, i]));
  const shown = d.features.filter((f) => index.has(f.week));
  const diamonds = [...new Set(shown.map((f) => index.get(f.week)!))].map((i) => `M${num(x(i) + 6)} 6.5l3.5 3.5l-3.5 3.5l-3.5-3.5z`).join("");
  const first = d.weeks[0];
  // the detail data can begin before the first week drawn; one that begins after the last draws nothing
  const from = d.detailFrom === undefined || first === undefined ? undefined : d.detailFrom <= first ? 0 : index.get(d.detailFrom);
  const plot = (diamonds === "" ? "" : `<path class="m-solid" d="${diamonds}"/>`)
    + rows.map((r, j) => cellPaths(r.days.map((n) => (n === null ? null : heatLevel(n))), (i) => ({ x: x(i), y: TOP + j * ROW }))).join("")
    + (from === undefined ? "" : `<path class="m-axis" d="M${num(x(from) + 0.5)} ${bottom + 1}V${bottom + 6}H${num(PLOT_X + plotWidth - 2.5)}V${bottom + 1}"/>`
      // the label sits under the bracket's end, where the box opens and the last segment prints
      + `<text class="t-mono-12 c-faint" x="${num(PLOT_X + plotWidth - 2)}" y="${bottom + 19}" text-anchor="end">DETAIL</text>`);
  const labels = rows.map((r, j) => `<text class="t-mono-12 c-muted" x="0" y="${TOP + j * ROW + 10}">${esc(cut(r.label, Math.floor(LABEL_WIDTH / 8.16)))}</text>`).join("");
  const active = d.all.filter((n) => n > 0).length;
  const heat = (n: Level): string => swatch(`<rect class="m-heat-${n}" width="12" height="12"/>`);
  const range = first === undefined ? "" : `<p class="t-mono-14 c-muted">${esc(`${fmt.week(first)} to ${fmt.week(d.weeks.at(-1)!)}`)}</p>`;
  return timeChart({ id: o.id ?? "habit", label: `Active days a week: active in ${active} of ${d.weeks.length} weeks`, labels, plot, plotWidth, height: bottom + 24, minWidth: "mw-888", end: true, segments: 2 })
    + range + (d.moreTools > 0 ? `<p class="t-mono-14 c-muted">+${fmt.count(d.moreTools)} more tools</p>` : "")
    + legend([[heat(0), "0 days"], [heat(1), "1 to 2"], [heat(2), "3 to 4"], [heat(3), "5 to 6"], [heat(4), "7"], [swatch('<rect class="m-hatch" width="12" height="12"/>'), "not retained"],
      ...(shown.length > 0 ? [[swatch('<path class="m-solid" d="M6 1L11 6L6 11L1 6Z"/>'), "first seen"] as const] : [])])
    + (shown.length === 0 ? "" : `<ul class="firsts t-mono-14">${shown.map((f) => `<li>${esc(FEATURE_LABEL[f.feature])} <span class="c-muted">${esc(fmt.week(f.week))}</span></li>`).join("")}</ul>`);
}
