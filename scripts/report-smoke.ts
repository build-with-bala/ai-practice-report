// Makes a whole report from this machine's real history, checks it, and deletes it. It prints PASS or FAIL per check,
// the time and the memory: never a name, a path, a score or an id.
//   bun scripts/report-smoke.ts
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import type { CliOptions } from "../app/args";
import { PAYLOAD_MAX_BYTES, payloadBytes, type ReportModel } from "../app/report/model";
import { run } from "../app/run";
import { detectEnv } from "../core/index";
import { readAsset } from "../core/io/asset";
import { auditHtml } from "../core/viz/audit";
import { FONT_FILES } from "../core/viz/fonts/manifest";

const BUDGET_SECONDS = 60;
const BUDGET_RSS_MIB = 1024;
const MAX_EXPORT_BYTES = 300_000;
const FONTS = path.join(import.meta.dir, "..", "core", "viz", "fonts");
const scanFolders = (tmp: string): Set<string> => { try { return new Set(readdirSync(tmp).filter((n) => n.startsWith("aipr-scan-"))); } catch { return new Set(); } };
/** The characters of the person's own names: the only ones the fonts may lack. */
const nameChars = (m: ReportModel): Set<string> => new Set([...m.exhibits.f.projects.map((p) => p.name), ...m.exhibits.f.setup.flatMap((s) => s.names), ...m.upgrades.flatMap((u) => u.repos)].join(""));

export async function main(): Promise<number> {
  const env = detectEnv();
  const before = scanFolders(env.tmp);
  const dir = mkdtempSync(path.join(env.tmp, "ai-practice-smoke-"));
  const checks: Array<readonly [string, boolean]> = [];
  let seconds = 0;
  try {
    let model: ReportModel | undefined;
    const options: CliOptions = { explain: false, json: false, exportForEmployer: true, shareCard: ["roles", "ledger", "date"], open: false, anonymize: false, repoSignals: true, out: path.join(dir, "r.html") };
    const started = performance.now();
    let code = 1;
    try { code = await run(options, { env, stdout: () => {}, stderr: () => {}, isTTY: false, open: () => {}, now: Date.now, onModel: (m) => { model = m; } }); } catch { /* the exit check says so */ }
    seconds = (performance.now() - started) / 1000;
    const read = (f: string): string => { try { return readFileSync(path.join(dir, f), "utf8"); } catch { return ""; } };
    const html = read("r.html");
    const a = auditHtml(html);
    const ids = new Set([...html.matchAll(/<figure[^>]* id="([^"]+)"/g)].map((m) => m[1]!));
    const own = model ? nameChars(model) : new Set<string>();
    const bundle = Buffer.byteLength(read("r.aiprof"));
    checks.push(["exit", code === 0], ["csp", a.cspOk], ["no-external-refs", a.externalRefs.length === 0 && a.styleAttrs === 0 && a.inlineHandlers === 0], ["elements-under-5000", a.elements > 0 && a.elements < 5_000],
      ["html-under-1500kb", html !== "" && a.bytes <= 1_500_000], ["payload-under-300kb", model !== undefined && payloadBytes(model) <= PAYLOAD_MAX_BYTES], ["export-under-300kb", bundle > 0 && bundle <= MAX_EXPORT_BYTES],
      ["fonts-embedded", FONT_FILES.every((f) => html.includes(Buffer.from(readAsset(path.join(FONTS, f.file))).toString("base64")))],
      ["glyphs-covered", a.uncovered.every((c) => own.has(c))], ["upgrades-cite-exhibits", model !== undefined && model.upgrades.every((u) => ids.has(`ex-${u.cites}`))]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  checks.push(["temp-clean", [...scanFolders(env.tmp)].every((n) => before.has(n))]);
  const maxRss = process.resourceUsage().maxRSS; // bytes on macOS, KiB on Linux
  const mib = Math.ceil((process.platform === "linux" ? maxRss * 1024 : process.platform === "darwin" ? maxRss : process.memoryUsage().rss) / 1024 / 1024);
  checks.push([`under-${BUDGET_SECONDS}s`, seconds <= BUDGET_SECONDS], ["rss-under-1gib", mib <= BUDGET_RSS_MIB]);
  for (const [k, ok] of checks) console.log(`${k}=${ok ? "PASS" : "FAIL"}`);
  console.log(`elapsed=${seconds.toFixed(1)}\npeak-rss-mb=${mib}`);
  return checks.every(([, ok]) => ok) ? 0 : 1;
}

if (import.meta.main) {
  try { process.exitCode = await main(); } catch (e) { console.log("exit=FAIL"); console.error(e instanceof Error ? e.constructor.name : "Error"); process.exitCode = 1; }
}
