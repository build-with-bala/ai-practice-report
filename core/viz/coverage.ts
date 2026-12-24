import type { CoverageEv } from "../model/events";
import type { ToolId, Window } from "../model/ids";
import { swatch } from "./chart";
import { esc } from "./html";
import { icon } from "./icons";
import { TOOL_LABEL, WINDOW_LABEL } from "./labels";

export interface CoverageCell { window: Window; status: CoverageEv["status"] | "none"; beta: boolean; span: string }
export interface CoverageRow { tool: ToolId; cells: CoverageCell[] }

const flag = `<span class="c-vermilion">${icon("flag")}</span>`;
const STATE: Readonly<Record<CoverageEv["status"], readonly [string, string]>> = {
  ok: [swatch('<rect class="m-solid" x="2" y="2" width="8" height="8"/>'), "read"],
  empty: [swatch('<rect class="m-hollow" x="2" y="2" width="8" height="8"/>'), "empty"],
  absent: [swatch('<circle class="m-axis" cx="6" cy="6" r="2"/>'), "not found"],
  "present-undecodable": [swatch('<rect class="m-hatch" x="1" y="1" width="10" height="10"/>'), "found, not decodable"],
  drift: [flag, "format changed?"],
  error: [flag, "could not read"],
};
const WINDOWS: readonly Window[] = ["detail", "lifetime"];

/** What was read, tool by window: one mark, its meaning in words and the span covered. */
export function coverageStrip(rows: readonly CoverageRow[]): string {
  const cell = (c: CoverageCell | undefined): string => {
    if (c === undefined || c.status === "none") return '<td class="c-faint">—</td>';
    const [mark, word] = STATE[c.status];
    return `<td><span class="mark-text">${mark}${esc(word)}</span>${c.span === "" ? "" : ` <span class="c-muted">${esc(c.span)}</span>`}${c.beta ? ' <span class="tag">beta</span>' : ""}</td>`;
  };
  return `<div class="scroll-x"><table class="coverage"><thead><tr><th>Tool</th>${WINDOWS.map((w) => `<th>${WINDOW_LABEL[w]}</th>`).join("")}</tr></thead><tbody>`
    + rows.map((r) => `<tr><td>${esc(TOOL_LABEL[r.tool])}</td>${WINDOWS.map((w) => cell(r.cells.find((c) => c.window === w))).join("")}</tr>`).join("") + "</tbody></table></div>";
}
