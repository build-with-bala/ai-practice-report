import type { Analysis, Confidence, DimensionId, DimensionResult } from "../../core/index";
import { localDay } from "../../core/io/time";
import { fmt } from "../../core/viz/fmt";
import { FONT_STACK, fontFaceCss } from "../../core/viz/fonts";
import { attr, displayText, esc } from "../../core/viz/html";
import { ledgerRuleSvg } from "../../core/viz/ledger";
import { sealSvg } from "../../core/viz/seal";
import { THEMES } from "../../core/viz/tokens";
import { DIMENSION_LABEL, LEDGER_GROUPS } from "../copy";
import { cleanName } from "../names";
import { sealState } from "../report/verdict";
import type { CardField } from "./fields";

/*
 * The share card: 1200 × 630, always in the ink palette. It holds no count, project, tool or path: only the fields below,
 * and only those the person chose are in the file at all.
 */

export interface ShareCard { name?: string; roles: string[];
  ledger: Array<{ id: DimensionId; label: string; status: DimensionResult["status"]; score: number | null; interval: [number, number] | null; openTail: boolean; confidence: Confidence | null }>;
  band: { state: "struck" | "provisional" | "flagged"; label: string; score: number | null; interval: [number, number] | null; coverage: string };
  /** The month only: "Nov 2026". */
  date: string }

export function shareCardModel(a: Analysis, o: { name?: string }): ShareCard {
  const byId = new Map(a.dimensions.map((d) => [d.id, d]));
  return {
    ...(o.name === undefined ? {} : { name: cleanName(o.name) }), roles: [...a.personas],
    ledger: LEDGER_GROUPS.flatMap((g) => g.dims).map((id) => {
      const d = byId.get(id)!;
      return { id, label: DIMENSION_LABEL[id], status: d.status, score: d.score, interval: d.interval, openTail: d.openTail, confidence: d.confidence };
    }),
    band: { ...sealState(a), score: a.overall.score, interval: a.overall.interval, coverage: `${a.overall.coverage} dimensions` },
    date: fmt.month(localDay(a.meta.now, a.meta.timeZone).slice(0, 7)),
  };
}

const C = THEMES.ink;
const mono = (px: number, weight: number, caps = false): string =>
  `font-family:${FONT_STACK.mono};font-size:${px}px;font-weight:${weight};letter-spacing:${caps ? ".08em" : "0"};text-transform:${caps ? "uppercase" : "none"};font-variant-numeric:tabular-nums slashed-zero`;
const display = (px: number, weight: number, tracking: string): string =>
  `font-family:${FONT_STACK.display};font-size:${px}px;font-weight:${weight};font-stretch:125%;letter-spacing:${tracking};text-transform:uppercase`;
const rules: ReadonlyArray<readonly [string, string]> = [
  ["text", `fill:${C.ink}`], ["[hidden]", "display:none"],
  [".card-bg", `fill:${C.bg}`], [".card-line", `stroke:${C.rule};fill:none`],
  [".t-disp-44", display(44, 760, ".02em")], [".t-disp-28", display(28, 720, ".06em")],
  [".t-mono-64", mono(64, 600)], [".t-mono-44", mono(44, 600)], [".t-mono-20", mono(20, 500)], [".t-mono-16", mono(16, 500)], [".t-mono-14", mono(14, 400)], [".t-mono-12", mono(12, 500, true)],
  [".card-brand", `fill:${C.gold}`], [".card-muted", `fill:${C.muted}`], [".card-faint", `fill:${C.faint}`],
  [".m-solid", `fill:${C.gold};color:${C.gold}`], [".m-hollow", `fill:${C.bg};stroke:${C.gold};stroke-width:1.5`], [".m-hatch", "fill:url(#kit-hatch)"],
  [".m-ref", `fill:none;stroke:${C.ref};stroke-width:1;stroke-dasharray:2 2`], [".m-axis", `fill:none;stroke:${C.axis};stroke-width:1`], [".m-stroke", "fill:none;stroke:currentColor"],
  [".kit-hatch-line", `stroke:${C.ref};stroke-width:1`],
  [".card-seal", `color:${C.gold}`], [".seal--flagged", `color:${C.vermilion}`], [".seal-ring", "fill:none;stroke:currentColor"], [".seal-disc", "fill:none"], [".seal-text", "fill:currentColor"],
  [".seal-band", "letter-spacing:.08em;text-transform:uppercase"], [".seal-ringtext", `display:inline;fill:currentColor;${mono(12, 500, true)}`],
  [".seal--struck", "animation:none"], [".seal--struck .seal-disc", "fill:currentColor"], [".seal--struck .seal-text", `fill:${C.onAccent}`],
  [".seal-outline", "fill:none;stroke:currentColor;stroke-width:1"], [".seal-dash", "fill:none;stroke:currentColor;stroke-width:1.5"],
];
/** The card's own styles in fixed ink colours: inside the standalone SVG, and in the report page for its preview, whatever the page's theme. */
export const CARD_CSS: string = rules.map(([sel, decl]) => `.share-card ${sel}{${decl}}`).join("\n");

const HATCH = '<defs><pattern id="kit-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="kit-hatch-line" x1="0" y1="0" x2="0" y2="4"/></pattern></defs>';
const text = (x: number, y: number, cls: string, s: string, anchor?: "end"): string => `<text${attr("class", cls)} x="${x}" y="${y}"${anchor ? ` text-anchor="${anchor}"` : ""}>${esc(s)}</text>`;

/** A name's type class: display when the face covers it, a size smaller when it is long, so 40 characters fit the card. */
function nameClass(name: string): string {
  const cls = displayText(name, 44);
  return cls === "t-disp-44" && [...name].length > 26 ? "t-disp-28" : cls;
}

const GROUP: Readonly<Record<CardField, (c: ShareCard) => string>> = {
  name: (c) => (c.name === undefined ? "" : text(56, 164, nameClass(c.name), c.name)),
  roles: (c) => text(56, 226, "t-mono-12 card-faint", "Reads as") + (c.roles.length > 0 ? c.roles : ["not enough data yet"]).map((r, i) => text(56, 256 + 30 * i, "t-mono-20", r)).join(""),
  ledger: (c) => c.ledger.map((l, i) => {
    const y = 226 + 46 * i;
    return text(500, y, "t-mono-16", l.label) + ledgerRuleSvg({ ...l, window: "detail", components: [] }, { x: 656, y: y - 18, width: 420 })
      + text(1144, y, `t-mono-16${l.score === null ? " card-faint" : ""}`, l.score === null ? "—" : fmt.score(l.score), "end");
  }).join(""),
  band: (c) => `<g class="card-seal" transform="translate(56 346)">${sealSvg({ ...c.band, ringText: "AI practice report · vs reference v0" }, { size: 184, idPrefix: "card-seal" })}</g>`,
  date: (c) => text(1144, 90, "t-mono-14 card-muted", c.date, "end"),
};

/**
 * The card as SVG. A field that was not chosen is not in the file. `inline` is the preview in the private report: no
 * styles and no fonts of its own, since the page carries `CARD_CSS`; there `hidden` fields are drawn but not shown, so
 * the reader can turn them on (a download leaves the hidden ones out).
 */
export function shareCardSvg(card: ShareCard, fields: readonly CardField[], o: { fonts: "embed" | "none"; inline?: boolean; hidden?: readonly CardField[] }): string {
  const style = o.inline ? "" : `<style>${o.fonts === "embed" ? fontFaceCss({ families: ["display", "mono"] }) + "\n" : ""}${CARD_CSS}</style>${HATCH}`;
  const groups = (Object.keys(GROUP) as CardField[]).filter((f) => fields.includes(f) || (o.inline && o.hidden?.includes(f)))
    .map((f) => `<g${attr("data-field", f)}${fields.includes(f) ? "" : ' hidden=""'}>${GROUP[f](card)}</g>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" class="share-card" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="AI practice report share card">${style}`
    + '<rect class="card-bg" width="1200" height="630"/><path class="card-line" d="M56 562H1144"/>'
    + text(56, 96, "t-disp-28 card-brand", "AI practice report") + groups
    + text(56, 594, "t-mono-12 card-faint", "ai-practice-report · scores vs reference v0, not a population · github.com/build-with-bala/ai-practice-report") + "</svg>";
}
