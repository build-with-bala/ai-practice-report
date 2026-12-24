// Writes synthetic reports for a visual check: invented people only, never real data.
//   bun scripts/qa-reports.ts <folder outside the repository>
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { renderReport } from "../app/report/render";
import type { ScanResult } from "../core/index";
import { reportFixture, type FixtureKind, type FixtureOptions } from "../test/kit/report";

/** Folder names that strain a layout: very long, right to left, emoji, and a script the fonts do not hold. */
export const ODD_NAMES: readonly string[] = ["a-very-long-folder-name-".repeat(5), "مشروع التقارير", "🚀 launch 🚀", "分析工具"];
const odd = (r: ScanResult): ScanResult => ({ ...r, cwds: new Map([...r.cwds].map(([k, v], i) => [k, ODD_NAMES[i] ? `/home/dev/${ODD_NAMES[i]}` : v])) });

const REPORTS: ReadonlyArray<readonly [string, FixtureKind, FixtureOptions]> = [
  ["expert", "expert", { name: "Jordan Example" }], ["expert-anonymized", "expert", { anonymize: true }], ["intermediate", "intermediate", {}], ["novice", "novice", {}],
  ["empty", "empty", {}], ["lifetime-only", "lifetime-only", {}], ["repo-off", "repo-off", {}], ["odd-names", "expert", { raw: odd, name: "Ƶoë 分析 von Example-Hyphenated" }],
];

export async function writeQaReports(dir: string): Promise<Array<{ id: string; file: string }>> {
  mkdirSync(dir, { recursive: true });
  return REPORTS.map(([id, kind, o]) => {
    const file = path.join(dir, `${id}.html`);
    writeFileSync(file, renderReport(reportFixture(kind, o).model));
    return { id, file };
  });
}

if (import.meta.main) {
  const dir = process.argv[2];
  if (!dir) { console.error("usage: bun scripts/qa-reports.ts <folder>"); process.exit(2); }
  for (const r of await writeQaReports(dir)) console.log(r.id);
}
