// The kit as another product uses it: only the package's own entry points, only what an export holds.
import { describe, expect, test } from "bun:test";
import { analyze, computeExhibits, exportPayload, renderKit as fromCore } from "ai-practice-report/core";
import type { Exhibits, LedgerRow as CoreRow } from "ai-practice-report/core";
import { renderKit } from "ai-practice-report/viz";
import type { DayLoupe, LedgerRow, SealInput } from "ai-practice-report/viz";
import { personaScan } from "../fixtures/personas";

interface Payload {
  dimensions: Array<{ id: string; status: LedgerRow["status"]; score: number | null; interval: [number, number] | null; openTail: boolean;
    confidence: LedgerRow["confidence"]; window: LedgerRow["window"]; n: number; needs: number }>;
  overall: { score: number | null; interval: [number, number] | null; band: string; coverage: string };
}

test("both entry points give the same kit, with exactly the pinned members", () => {
  expect(fromCore).toBe(renderKit);
  expect(Object.keys(renderKit).sort()).toEqual(["attr", "auditHtml", "barList", "confidenceDots", "contrast", "coverageStrip", "cspFor", "cssString", "delegationOutline",
    "displayText", "esc", "figure", "fmt", "fontFaceCss", "fontLicenses", "habitLanes", "heatLevel", "heatmap", "icon", "jsonIsland", "labels", "ledger", "ledgerLegend", "page",
    "seal", "smallMultiples", "space", "swimlanes", "themes", "thenNowTable", "typeScale", "uncoveredChars", "verificationFunnel", "version"].sort());
});

describe("a page built from an export", () => {
  const raw = personaScan("expert");
  const a = analyze(raw, { timeZone: "UTC", bootstrap: 20 });
  const payload = exportPayload(a, { schema: "aiprof/2" }).value as Payload;
  const x: Exhibits = computeExhibits(raw, a).exhibits;
  const render = (): string => {
    const rows = payload.dimensions.map((d): LedgerRow & CoreRow => ({ id: d.id, label: d.id, status: d.status, score: d.score, interval: d.interval, openTail: d.openTail,
      confidence: d.confidence, window: d.window, n: d.n, needs: d.needs, components: [] }));
    const seal: SealInput = { state: "struck", label: payload.overall.band, score: payload.overall.score, interval: payload.overall.interval, coverage: payload.overall.coverage,
      ringText: "Dossier · 18 Nov 2026" };
    const loupe: DayLoupe = x.a[0]!;
    return renderKit.page({ title: "Dossier", footerLeft: "Dossier", body: renderKit.seal(seal) + renderKit.ledger([{ label: "All", rows }])
      + renderKit.figure({ id: "ex-a", letter: "A", title: "A day", tag: "Detail", caption: "A day.", body: renderKit.swimlanes(loupe, { id: "day" }) })
      + renderKit.figure({ id: "ex-d", letter: "D", title: "Habit", tag: "Lifetime", caption: "A year.", body: renderKit.habitLanes(x.d) }) });
  };
  test("is clean, within the element budget, and the same twice", () => {
    const audit = renderKit.auditHtml(render());
    expect(audit).toMatchObject({ cspOk: true, externalRefs: [], uncovered: [], nonCanonical: [], styleAttrs: 0, inlineHandlers: 0 });
    expect(audit.elements).toBeLessThan(5_000);
    expect(render()).toBe(render());
  });
});
