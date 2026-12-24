import type { ExportResult } from "./export";
import { canonicalJson } from "./jcs";

/**
 * An export a person hands over themselves: the `aiprof/2` payload with no signature, and marked self-reported, so the
 * hiring product recognises it and never takes it for a signed bundle.
 */
export interface SelfReportedBundle { format: "aiprof/2"; meta: { producer: "ai-practice-report"; version: string; core: string;
  /** The day of the analysis, "YYYY-MM-DD". */ createdAt: string; selfReported: true }; payload: unknown; signature: null }

/** The bundle of an export: `json` is its canonical bytes, the ones written and the ones previewed. */
export function selfReportedBundle(exported: ExportResult, meta: { version: string; core: string; createdAt: string }): { value: SelfReportedBundle; json: string; bytes: number } {
  const value: SelfReportedBundle = {
    format: "aiprof/2", meta: { producer: "ai-practice-report", version: meta.version, core: meta.core, createdAt: meta.createdAt, selfReported: true },
    payload: exported.value, signature: null,
  };
  const json = canonicalJson(value);
  return { value, json, bytes: Buffer.byteLength(json) };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Whether `v` is a self-reported bundle by its envelope. It says nothing about the payload, which the reader checks itself. */
export function isSelfReported(v: unknown): v is SelfReportedBundle {
  return isObject(v) && v.format === "aiprof/2" && v.signature === null && isObject(v.payload) && isObject(v.meta)
    && v.meta.producer === "ai-practice-report" && v.meta.selfReported === true
    && typeof v.meta.version === "string" && typeof v.meta.core === "string" && typeof v.meta.createdAt === "string";
}
