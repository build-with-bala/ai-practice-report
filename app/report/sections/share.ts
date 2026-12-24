import { fmt } from "../../../core/viz/fmt";
import { attr, esc, jsonIsland } from "../../../core/viz/html";
import { CARD_CSS, shareCardSvg } from "../../share/card";
import type { CardField } from "../../share/fields";
import type { ReportModel, ShareModel } from "../model";
import { chapter, h3, p } from "./html";

const LABEL: Readonly<Record<CardField, string>> = { name: "Name", roles: "Reads as", ledger: "Seven dimensions", band: "Overall band", date: "Month" };

/** Each field of the card in words, for a reader who cannot read the small picture. */
function fieldText(s: ShareModel, f: CardField): string {
  const c = s.card;
  if (f === "name") return c.name ?? "";
  if (f === "roles") return c.roles.length > 0 ? c.roles.join(", ") : "not enough data yet";
  if (f === "date") return c.date;
  if (f === "band") return [c.band.label, ...(c.band.score === null ? [] : [fmt.score(c.band.score)]), c.band.coverage].join(", ");
  return c.ledger.map((l) => `${l.label} ${l.score === null ? "not scored" : fmt.score(l.score)}`).join(", ");
}

/** The two things that can leave the machine, each shown whole before it does. */
export function share(m: ReportModel): string {
  const s = m.share;
  const x = s.export;
  return chapter("share", "Share", p("Nothing here has left your machine. These are the only two things made to be shared, shown exactly as they would be.")
    + h3("Share card")
    + `<figure class="rp-card">${shareCardSvg(s.card, s.fields, { fonts: "none", inline: true, hidden: s.available.filter((f) => !s.fields.includes(f)) })}<figcaption class="t-serif-16">The share card at its full content: 1200 by 630 when downloaded.</figcaption></figure>`
    + `<ul class="rp-fields t-mono-14">${s.available.map((f) => `<li${attr("data-field-text", f)}${s.fields.includes(f) ? "" : ' hidden=""'}><span class="c-muted">${esc(LABEL[f])}</span><span>${esc(fieldText(s, f))}</span></li>`).join("")}</ul>`
    + '<div class="kit-controls rp-card-controls">' + s.available.map((f) => `<button type="button"${attr("data-card-field", f)} aria-pressed="${s.fields.includes(f)}">${esc(LABEL[f])}</button>`).join("")
    + '<button type="button" data-card-save="svg">Download SVG</button><button type="button" data-card-save="png">Download PNG</button></div>'
    + jsonIsland("aipr-share", { stem: s.stem, cardCss: CARD_CSS })
    + h3("Employer export")
    + p(x.written === undefined ? "Not written. Run again with --export-for-employer to write it. It is unsigned and marked as self-reported." : `Written as ${x.written}, beside this report. It is unsigned and marked as self-reported.`)
    + `<p class="t-mono-14 c-muted">${esc(x.sections.map((k) => (k.count === undefined ? k.key : `${k.key} ${fmt.count(k.count)}`)).join(" · "))}</p>`
    + `<details class="rp-more" data-print="skip"><summary class="t-mono-14">Every byte of it: ${fmt.count(x.bytes)} bytes</summary><pre class="rp-pre">${esc(x.json)}</pre></details>`);
}
