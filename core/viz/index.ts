import pkg from "../../package.json" with { type: "json" };
import { auditHtml } from "./audit";
import { barList, smallMultiples } from "./bars";
import { contrast } from "./contrast";
import { coverageStrip } from "./coverage";
import { cssString } from "./css";
import { delegationOutline } from "./delegation";
import { figure } from "./figure";
import { fmt } from "./fmt";
import { fontFaceCss, fontLicenses, uncoveredChars } from "./fonts";
import { verificationFunnel } from "./funnel";
import { habitLanes, heatmap } from "./habit";
import { attr, displayText, esc, jsonIsland } from "./html";
import { icon } from "./icons";
import { CHILD_LABEL, FEATURE_LABEL, TOOL_LABEL, WINDOW_LABEL } from "./labels";
import { confidenceDots, ledger, ledgerLegend } from "./ledger";
import { cspFor, page } from "./page";
import { seal } from "./seal";
import { swimlanes } from "./swimlanes";
import { thenNowTable } from "./thennow";
import { heatLevel, SPACE, THEMES, TYPE_SCALE } from "./tokens";

/*
 * The viz kit both products render with (`ai-practice-report/viz`): the page shell and its audit, and every primitive.
 * Pure: strings in, strings out, the same bytes for the same input.
 */

const version: string = pkg.version;
const themes = THEMES;
const typeScale = TYPE_SCALE;
const space = SPACE;
/** The domain nouns the primitives print. */
const labels = Object.freeze({ tool: TOOL_LABEL, child: CHILD_LABEL, feature: FEATURE_LABEL, window: WINDOW_LABEL });

export const renderKit = Object.freeze({
  version, themes, typeScale, space, page, cspFor, auditHtml, figure, seal, ledger, ledgerLegend, confidenceDots,
  swimlanes, delegationOutline, verificationFunnel, heatmap, habitLanes, thenNowTable, barList, smallMultiples, coverageStrip,
  icon, esc, attr, jsonIsland, displayText, fmt, cssString, fontFaceCss, fontLicenses, uncoveredChars, contrast, heatLevel, labels,
});

export {
  version, themes, typeScale, space, page, cspFor, auditHtml, figure, seal, ledger, ledgerLegend, confidenceDots,
  swimlanes, delegationOutline, verificationFunnel, heatmap, habitLanes, thenNowTable, barList, smallMultiples, coverageStrip,
  icon, esc, attr, jsonIsland, displayText, fmt, cssString, fontFaceCss, fontLicenses, uncoveredChars, contrast, heatLevel, labels,
};
// what the share card and a report's markup need beyond the kit object
export { capsText, cite } from "./html";
export { ledgerRuleSvg } from "./ledger";
export { sealSvg } from "./seal";
export type * from "./types";
export type * from "../exhibits/types";
export type { Audit } from "./audit";
export type { BarItem } from "./bars";
export type { CoverageCell, CoverageRow } from "./coverage";
export type { FontFamily, FontLicense } from "./fonts";
export type { FunnelLabels } from "./funnel";
export type { IconName } from "./icons";
export type { PageOptions } from "./page";
export type { ColorToken, ThemeName } from "./tokens";
