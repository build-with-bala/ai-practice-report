import { buildReportModel, type ReportInput, type ReportModel } from "../../app/report/model";
import { parseCardFields, type CardField } from "../../app/share/fields";
import { analyze, computeExhibits, exportPayload, type ScanResult } from "../../core/index";
import { personaScan } from "../fixtures/personas";
import { CANARY } from "./canary";
import { scanResultOf } from "./scanresult";

export type FixtureKind = "novice" | "intermediate" | "expert" | "empty" | "lifetime-only" | "repo-off";
export interface FixtureOptions { anonymize?: boolean; canaries?: boolean; name?: string; cardFields?: CardField[]; raw?: (r: ScanResult) => ScanResult }

function scanOf(kind: FixtureKind, canaries: boolean): ScanResult {
  if (kind === "empty") return scanResultOf([], { finishedAt: Date.UTC(2026, 10, 16) });
  if (kind === "novice" || kind === "intermediate" || kind === "expert") return personaScan(kind, { canaries });
  const raw = personaScan("intermediate", { canaries });
  if (kind === "repo-off") return { ...raw, repos: { status: "off", repos: [], roots: new Map(), skipped: {}, ms: 0 } };
  // what stays when every transcript has been pruned
  const kept = [...raw.store.all("prompt").filter((p) => p.window === "lifetime"), ...raw.store.all("config"), ...raw.coverage.filter((c) => c.window === "lifetime")];
  return scanResultOf(kept, { finishedAt: raw.finishedAt });
}

/** The home folder a fixture's projects sit under. */
export const fixtureHome = (canaries: boolean): string => (canaries ? CANARY.path.split("/").slice(0, 3).join("/") : "/home/dev");

/** What the app would build a report from, for a synthetic person. `raw` changes the scan before it is analyzed. */
export function reportFixture(kind: FixtureKind, o: FixtureOptions = {}): { input: ReportInput; model: ReportModel } {
  const raw = (o.raw ?? ((r) => r))(scanOf(kind, o.canaries === true));
  return fixtureOf(raw, o);
}

export function fixtureOf(raw: ScanResult, o: FixtureOptions = {}): { input: ReportInput; model: ReportModel } {
  const analysis = analyze(raw, { timeZone: "UTC", bootstrap: 40 });
  const { exhibits, local } = computeExhibits(raw, analysis);
  const input: ReportInput = {
    raw, analysis, exhibits, local, exported: exportPayload(analysis, { schema: "aiprof/2" }), env: { home: fixtureHome(o.canaries === true), platform: "linux" },
    options: { ...(o.name === undefined ? {} : { name: o.name }), anonymize: o.anonymize === true, cardFields: o.cardFields ?? (parseCardFields(undefined, o.name !== undefined) as CardField[]),
      outputs: { stem: "ai-practice-report-2026-11-16", report: "ai-practice-report-2026-11-16.html" } },
  };
  return { input, model: buildReportModel(input) };
}
