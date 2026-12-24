import { swatch } from "../../../core/viz/chart";
import { fmt } from "../../../core/viz/fmt";
import { esc } from "../../../core/viz/html";
import { icon } from "../../../core/viz/icons";
import { TOOL_LABEL, WINDOW_LABEL } from "../../../core/viz/labels";
import type { CheckStatus, ToolId } from "../../../core/index";
import type { HealthModel, ReportModel } from "../model";
import { chapter, h3, p, table } from "./html";

const dot = (cls: string): string => swatch(`<circle class="${cls}" cx="6" cy="6" r="4"/>`);
const STATUS: Readonly<Record<CheckStatus, readonly [string, string]>> = {
  pass: [dot("m-pass"), "pass"], note: [dot("m-solid"), "note"], warn: [`<span class="c-vermilion">${icon("flag")}</span>`, "question"], fail: [`<span class="c-vermilion">${icon("flag")}</span>`, "fail"],
  "n/a": [dot("m-hatch"), "not applicable"], info: [dot("m-axis"), "count only"],
};
const SOURCE: Readonly<Record<HealthModel["coverage"][number]["sources"][number]["status"], string>> = {
  ok: "read", empty: "empty", absent: "not found", drift: "format changed?", error: "could not read", "present-undecodable": "found, not decodable",
};
const names = (tools: readonly ToolId[]): string => tools.map((t) => TOOL_LABEL[t]).join(", ");

/** What the exclusions left out, or that nothing was. */
function exclusionText(x: HealthModel["exclusions"]): string {
  const parts = [...(x.tools > 0 ? [`${fmt.count(x.tools)} tools`] : []), ...(x.projects > 0 ? [`${fmt.count(x.projects)} projects`] : []), ...(x.sessions > 0 ? [`${fmt.count(x.sessions)} sessions`] : [])];
  const range = x.dateRange ? ` A date range was set; ${fmt.count(x.weeksOutside)} active weeks lie outside it.` : "";
  return parts.length === 0 && !x.dateRange ? "Nothing was left out." : `${parts.length > 0 ? `Left out: ${parts.join(", ")}.` : "No session was left out."}${range}`;
}

/** Whether the history holds together, what was read, and what was not. */
export function health(m: ReportModel): string {
  const h = m.health;
  return chapter("health", "Data health", p(h.text, "t-serif-20") + p(h.limits, "t-serif-16 c-muted")
    + (h.serverBacked === null ? "" : p(h.serverBacked, "t-mono-14")) + (h.notAnchorable.length > 0 ? p(`${names(h.notAnchorable)}: no server-issued ids are kept, which is neutral.`, "t-mono-14 c-muted") : "")
    + h3("Integrity checks") + table([{ head: "Check" }, { head: "Result" }, { head: "What it says" }], h.checks.map((c) => {
      const [glyph, word] = STATUS[c.status];
      return [c.label, { html: `<span class="mark-text">${glyph}${word}</span>` }, { html: esc(c.reason) + (c.askAbout === undefined ? "" : `<br><span class="c-muted">${esc(c.askAbout)}</span>`) }];
    }))
    + h3("Sources") + table([{ head: "Tool" }, { head: "Window" }, { head: "Source" }, { head: "Span" }, { head: "Sessions", num: true }, { head: "Prompts", num: true }],
      h.coverage.map((r) => [TOOL_LABEL[r.tool], WINDOW_LABEL[r.window], { html: r.sources.map((s) => esc(`${s.source}: ${SOURCE[s.status]}${s.beta ? " (beta)" : ""}`)).join("<br>") }, r.span, fmt.count(r.sessions), fmt.count(r.prompts)]))
    + h.warnings.map((w) => `<p class="t-mono-14"><span class="c-vermilion">${icon("flag")}</span> ${esc(`format changed? ${w}: this version met records it does not know, so some counts may be low.`)}</p>`).join("")
    + p(h.repoSignals) + p(exclusionText(h.exclusions)));
}
