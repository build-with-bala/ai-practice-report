import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { auditHtml } from "../../core/viz/audit";
import { ODD_NAMES, writeQaReports } from "../../scripts/qa-reports";
import { CLEAN } from "../kit/viz";

test("the QA reports: eight synthetic pages, each clean and within its budgets", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "qa-reports-"));
  try {
    const made = await writeQaReports(dir);
    expect(made.map((m) => m.id)).toEqual(["expert", "expert-anonymized", "intermediate", "novice", "empty", "lifetime-only", "repo-off", "odd-names"]);
    for (const { id, file } of made) {
      const { uncovered, ...a } = auditHtml(readFileSync(file, "utf8"));
      const { uncovered: _, ...clean } = CLEAN;
      expect([id, a]).toEqual([id, expect.objectContaining(clean)]);
      expect(a.elements).toBeLessThan(5_000);
      expect(a.bytes).toBeLessThanOrEqual(1_500_000);
      const names = id === "odd-names" ? new Set([...ODD_NAMES.join(""), ..."Ƶoë 分析"].flatMap((c) => [...c])) : new Set<string>();
      expect([id, uncovered.filter((c) => !names.has(c))]).toEqual([id, []]);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
}, 60_000);
