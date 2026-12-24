import { mkdirSync, statSync } from "node:fs";
import path from "node:path";
import { analyze, computeExhibits, exportPayload, registry, scan, type Env } from "../core/index";
import { tildify } from "../core/env/paths";
import { localDay } from "../core/io/time";
import { TOOL_LABEL } from "../core/viz/labels";
import type { CliOptions } from "./args";
import { explain } from "./explain";
import { outputPaths, writePrivate } from "./paths";
import { buildReportModel, type ReportModel } from "./report/model";
import { renderReport } from "./report/render";
import { shareCardSvg } from "./share/card";
import { parseCardFields, type CardField } from "./share/fields";

export interface RunDeps { env: Env; stdout(s: string): void; stderr(s: string): void; /** stderr is a terminal: progress may redraw its line. */ isTTY: boolean;
  open(path: string): void; now(): number; /** Called once with the built model. */ onModel?(m: ReportModel): void }

/** An error's system code, or its class: never its message, which can hold a path. */
export const errorCode = (e: unknown): string => {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === "string" && /^[A-Z][A-Z0-9_]*$/.test(code) ? code : e instanceof Error ? e.constructor.name : "Error";
};

const isDir = (p: string): boolean => { try { return statSync(p).isDirectory(); } catch { return false; } };

/** One run: scan, analyze, build, write what was asked for, open. Returns the exit code. */
export async function run(o: CliOptions, d: RunDeps): Promise<number> {
  const { env } = d;
  const show = (p: string): string => tildify(env, p);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const pathsAt = (now: number) => outputPaths(env, o, localDay(now, timeZone));
  const planned = pathsAt(d.now());
  if (o.explain) { d.stdout(explain(env, { repoSignals: o.repoSignals, outDir: planned.dir })); return 0; }
  // before the scan, so a wrong --out costs no time
  if (!planned.isDefaultDir && !isDir(planned.dir)) { d.stderr(`error: the folder for --out does not exist: ${show(planned.dir)}\n`); return 1; }
  if (isDir(planned.report)) { d.stderr(`error: --out names a folder, not a file: ${show(planned.report)}\n`); return 1; }

  const started = performance.now();
  const clear = d.isTTY ? "\r\x1b[K" : "";
  const raw = await scan({ env, repoSignals: o.repoSignals, ...(o.tools ? { tools: o.tools } : {}), ...(o.since === undefined ? {} : { since: o.since }),
    ...(d.isTTY ? { onProgress: (p) => d.stderr(`${clear}Scanning… ${p.done}/${p.total}`) } : {}) });
  if (d.isTTY) d.stderr(clear);
  const exclude = o.since === undefined ? undefined : { from: o.since };
  // one moment for the analysis and the file's day, so a scan over midnight names the day the report shows
  const now = d.now();
  const paths = pathsAt(now);
  const analysis = analyze(raw, { timeZone, now, ...(exclude ? { exclude } : {}) });
  const { exhibits, local } = computeExhibits(raw, analysis, exclude ? { exclude } : {});
  const exported = exportPayload(analysis, { schema: "aiprof/2" });
  const file = (p: string | undefined): string | undefined => (p === undefined ? undefined : path.basename(p));
  const model = buildReportModel({ raw, analysis, exhibits, local, exported, env, options: {
    ...(o.name === undefined ? {} : { name: o.name }), anonymize: o.anonymize, cardFields: o.shareCard ?? (parseCardFields(undefined, o.name !== undefined) as CardField[]),
    outputs: { stem: paths.stem, report: file(paths.report)!, ...(paths.json ? { json: file(paths.json)! } : {}), ...(paths.card ? { card: file(paths.card)! } : {}), ...(paths.export ? { export: file(paths.export)! } : {}) } } });
  d.onModel?.(model);
  // everything is made before anything is written
  const files: Array<readonly [string, string, string]> = [["Report", paths.report, renderReport(model)],
    ...(paths.json ? [["JSON", paths.json, exported.json] as const] : []),
    ...(paths.card && o.shareCard ? [["Share card", paths.card, shareCardSvg(model.share.card, o.shareCard, { fonts: "embed" })] as const] : []),
    ...(paths.export ? [["Export", paths.export, model.share.export.json] as const] : [])];
  for (const [i, [, to, data]] of files.entries()) {
    try {
      if (i === 0 && paths.isDefaultDir) mkdirSync(paths.dir, { recursive: true, mode: 0o700 });
      writePrivate(to, data);
    } catch (e) {
      d.stderr(`error: could not write ${show(to)} (${errorCode(e)})\n`);
      return 1;
    }
  }

  for (const [label, to] of files) d.stdout(`${label.padEnd(12)}${show(to)}\n`);
  const read = new Set(raw.coverage.filter((c) => c.status === "ok" || c.status === "drift").map((c) => c.source)).size;
  d.stdout(`Read ${read} of ${registry.filter((p) => !o.tools || o.tools.includes(p.tool)).length} sources in ${((performance.now() - started) / 1000).toFixed(1)} s\n`);
  for (const s of model.health.warnings) d.stdout(`format changed? ${TOOL_LABEL[registry.find((p) => p.id === s)!.tool]} (${s})\n`);
  if (raw.store.all("session").length + raw.store.all("prompt").length === 0) d.stdout("No agent history found. Run ai-practice --explain to see where it looks.\n");
  if (o.open) {
    try { d.open(paths.report); } catch (e) { d.stderr(`note: could not open a browser (${errorCode(e)})\n`); }
  }
  return 0;
}
