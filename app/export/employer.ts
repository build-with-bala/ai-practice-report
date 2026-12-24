import { selfReportedBundle, VERSION, type Analysis, type ExportResult } from "../../core/index";
import { localDay } from "../../core/io/time";

/** The employer export: the bytes `--export-for-employer` writes and the report's Share section shows. */
export function employerExport(a: Analysis, exported: ExportResult): { json: string; bytes: number } {
  const { json, bytes } = selfReportedBundle(exported, { version: VERSION, core: a.meta.core, createdAt: localDay(a.meta.now, a.meta.timeZone) });
  return { json, bytes };
}
