import { attr, capsText, esc } from "../../../core/viz/html";

/** Small pieces the chapters share. Everything they take is raw text unless its name says html. */
export const p = (text: string, cls = "t-serif-16"): string => `<p${attr("class", cls)}>${esc(text)}</p>`;
export const list = (items: readonly string[], cls = "rp-list t-serif-16"): string => `<ul${attr("class", cls)}>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
export const h3 = (text: string): string => `<h3 class="rp-h3 tag">${esc(text)}</h3>`;
export const chapter = (id: string, title: string, html: string): string =>
  `<section class="chapter"${attr("id", id)}${attr("aria-labelledby", `${id}-h`)}><h2 class="t-disp-28"${attr("id", `${id}-h`)}>${esc(title)}</h2>${html}</section>`;

export interface Column { head: string; num?: boolean }
/** A table in its own scroll box. Cells are raw text, or `{ html }`. */
export function table(columns: readonly Column[], rows: ReadonlyArray<ReadonlyArray<string | { html: string }>>): string {
  const cls = (i: number): string => (columns[i]!.num ? ' class="num"' : "");
  return `<div class="scroll-x"><table class="rp-table"><thead><tr>${columns.map((c, i) => `<th${cls(i)}>${capsText(c.head)}</th>`).join("")}</tr></thead><tbody>`
    + rows.map((r) => `<tr>${r.map((c, i) => `<td${cls(i)}>${typeof c === "string" ? esc(c) : c.html}</td>`).join("")}</tr>`).join("") + "</tbody></table></div>";
}
