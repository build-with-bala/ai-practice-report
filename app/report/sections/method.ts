import { attr, esc } from "../../../core/viz/html";
import { TOOL_LABEL } from "../../../core/viz/labels";
import { DIMENSION_LABEL } from "../../copy";
import type { MethodModel, ReportModel } from "../model";
import { chapter, h3, list, p, table } from "./html";

const more = (summary: string, html: string, o: { skip?: boolean } = {}): string =>
  `<details class="rp-more"${o.skip ? ' data-print="skip"' : ""}><summary class="t-mono-14">${esc(summary)}</summary>${html}</details>`;

function sources(rows: MethodModel["sources"]): string {
  return rows.map((s) => more(`${TOOL_LABEL[s.tool]}: ${s.source}, ${s.status}`, `<h4 class="tag">Reads</h4>${list(s.reads, "rp-list t-mono-14")}<h4 class="tag">Never keeps or never reads</h4>${list(s.neverReads, "rp-list t-mono-14")}`)).join("");
}

/** How every number was made, what was read, and what was promised. */
export function method(m: ReportModel, csp: string): string {
  const x = m.method;
  const b = x.build;
  return chapter("method", "Method", h3("Privacy") + list(x.privacy, "rp-list t-serif-16") + h3("Never opened") + list(x.neverOpened, "rp-list t-mono-14")
    + h3("Two windows") + p(x.windows.detail) + p(x.windows.lifetime)
    + h3("Scoring") + x.scoring.map((s) => p(s)).join("")
    + h3("Dimensions, as implemented") + table([{ head: "Dimension" }, { head: "Formula" }, { head: "Minimum evidence" }], x.formulas.map((f) => [DIMENSION_LABEL[f.dimension], { html: `<code>${esc(f.formula)}</code>` }, f.minimum]))
    + h3("Limits") + list(x.limits)
    + more("Reference v0, component by component", table([{ head: "Component" }, { head: "Dimension" }, { head: "Transform" }, { head: "p50", num: true }, { head: "p90", num: true }, { head: "Why these values" }],
      x.reference.map((r) => [r.label, DIMENSION_LABEL[r.dimension], r.transform, r.p50, r.p90, r.rationale])))
    + `<div data-print="skip">${h3("Sources, one by one")}${sources(x.sources)}</div>`
    + h3("Build") + p(`version ${b.version} · core ${b.core} · reference ${b.reference} · ${b.bootstrap} resamples · seed ${b.seed} · time zone ${b.timeZone}`, "t-mono-14")
    + p("This page makes no requests; its own policy forbids them:", "t-serif-16") + `<p class="t-mono-14 rp-break"><code>${esc(csp)}</code></p>`
    + h3("Typefaces") + x.fonts.map((f) => p(`${f.family}: ${f.copyright}, ${f.license}`, "t-mono-14 rp-break") + `<details class="rp-more" data-print="skip"${attr("data-license", f.family)}><summary class="t-mono-14">License text</summary><pre class="rp-pre">${esc(f.text)}</pre></details>`).join(""));
}
