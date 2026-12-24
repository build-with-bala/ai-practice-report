import { coverageStrip } from "../../../core/viz/coverage";
import { attr, cite, displayText, esc } from "../../../core/viz/html";
import { WINDOW_LABEL } from "../../../core/viz/labels";
import { ledger, ledgerLegend } from "../../../core/viz/ledger";
import { seal } from "../../../core/viz/seal";
import type { ReportModel } from "../model";
import { h3, p } from "./html";

/** The first screen: who, what the practice reads as, the seal, the evidence behind it and the ledger. */
export function you(m: ReportModel): string {
  const name = m.meta.name ?? "Your practice";
  return '<section class="chapter" id="you" aria-labelledby="you-h"><div class="rp-you"><div class="rp-you__text">'
    + `<h1${attr("class", displayText(name, 44))} id="you-h">${esc(name)}</h1>`
    + `<p class="rp-roles"><span class="tag">Reads as</span> <span class="t-mono-16">${esc(m.roles.length > 0 ? m.roles.join(" · ") : "not enough data yet")}</span></p>`
    + p(m.verdict, "t-serif-20 rp-verdict")
    + m.evidence.map((e) => `<p class="rp-evidence"><span class="tag">${WINDOW_LABEL[e.window]}</span> <span class="t-mono-14">${esc(e.text)}</span></p>`).join("")
    + `</div><div class="rp-you__seal">${seal(m.seal, { idPrefix: "report-seal" })}</div></div>`
    + h3("Practice profile") + ledgerLegend() + ledger(m.ledger)
    + (m.notes.length > 0 ? `<div class="rp-notes">${m.notes.map((n) => p(n, "t-serif-16 c-muted")).join("")}</div>` : "")
    + (m.thenNowLine === null ? "" : `<p class="rp-then t-mono-14">${esc(`Then and now: ${m.thenNowLine}`)} ${cite("ex-e", "Ex. E")}</p>`)
    + h3("What was read") + (m.coverage.length > 0 ? coverageStrip(m.coverage) : p("No agent history was found.", "t-mono-14 c-muted")) + "</section>";
}
