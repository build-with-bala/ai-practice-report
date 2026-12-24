import { icon } from "../../core/viz/icons";
import { esc } from "../../core/viz/html";
import { page } from "../../core/viz/page";
import { CARD_CSS } from "../share/card";
import { REPORT_CLIENT } from "./client";
import { REPORT_CSS } from "./css";
import type { ReportModel } from "./model";
import { exhibits } from "./sections/exhibits";
import { health } from "./sections/health";
import { method } from "./sections/method";
import { share } from "./sections/share";
import { upgrades } from "./sections/upgrades";
import { you } from "./sections/you";

const CHAPTERS = [["you", "You"], ["upgrades", "Upgrades"], ["exhibits", "Exhibits"], ["health", "Data health"], ["share", "Share"], ["method", "Method"]] as const;
const contents = `<ol>${CHAPTERS.map(([id, label]) => `<li><a href="#${id}">${label}</a></li>`).join("")}</ol>`;

/** The private report: one self-contained page, a pure function of the model. */
export function renderReport(m: ReportModel, o: { fonts?: "embed" | "none" } = {}): string {
  const k = m.meta;
  return page({
    title: `${k.name ?? "AI Practice Report"} · ${k.date}`, footerLeft: k.footerLeft, css: `${REPORT_CSS}\n${CARD_CSS}`, script: REPORT_CLIENT, ...(o.fonts ? { fonts: o.fonts } : {}),
    body: ({ csp }) => '<a class="skip-link" href="#you">Skip to the report</a><div class="page">'
      + `<header class="masthead"><p class="t-disp-20">AI practice report</p><p class="t-mono-12 c-faint">${esc(`No. ${k.reportNo} · ${k.date} · v${k.version}`)}</p>`
      + `<div class="kit-controls"><button type="button" data-kit-theme="" aria-pressed="false">${icon("theme")}Paper</button><button type="button" data-kit-print="">${icon("print")}Print</button></div></header>`
      + `<nav class="chapter-bar" aria-label="Chapters">${contents}</nav>`
      + `<div class="layout"><nav class="rail" aria-label="Contents">${contents}</nav><main>${you(m)}${upgrades(m)}${exhibits(m)}${health(m)}${share(m)}${method(m, csp)}</main></div>`
      + `<footer class="rp-colophon t-mono-12">${esc(`ai-practice-report v${k.version} · core ${k.core} · reference ${k.reference} · offline · github.com/build-with-bala/ai-practice-report`)}</footer></div>`,
  });
}
