import { chmodSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Env } from "../core/index";
import { joinFor } from "../core/env/paths";
import type { CliOptions } from "./args";

/** Where the run's files go. `stem` is the name they share. */
export interface OutputPaths { dir: string; stem: string; report: string; json?: string; card?: string; export?: string; isDefaultDir: boolean }

/** The default folder is in the home, never the current one: a report that shows real names must not land in a repository. */
export const defaultDir = (env: Env): string => joinFor(env, env.home, ".ai-practice", "reports");

export function outputPaths(env: Env, o: Pick<CliOptions, "out" | "json" | "shareCard" | "exportForEmployer">, day: string): OutputPaths {
  const out = o.out === undefined ? undefined : path.resolve(o.out);
  const dir = out === undefined ? defaultDir(env) : path.dirname(out);
  const stem = out === undefined ? `ai-practice-report-${day}` : path.basename(out).replace(/\.html?$/i, "");
  const at = (ext: string): string => path.join(dir, stem + ext);
  return { dir, stem, report: out ?? at(".html"), isDefaultDir: out === undefined, ...(o.json ? { json: at(".json") } : {}), ...(o.shareCard ? { card: at(".share-card.svg") } : {}), ...(o.exportForEmployer ? { export: at(".aiprof") } : {}) };
}

/** Writes a file only its owner can read, one written over included. */
export function writePrivate(file: string, data: string | Uint8Array): void {
  writeFileSync(file, data, { mode: 0o600 });
  if (process.platform !== "win32") chmodSync(file, 0o600); // the mode above applies to a new file only
}
