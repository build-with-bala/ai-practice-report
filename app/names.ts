import type { Analysis, Platform, RepoFacts, ScanResult } from "../core/index";
import type { ExhibitsLocal } from "../core/exhibits/types";
import { mcpLabels } from "../core/privacy/allowlists";
import { normalizePath } from "../core/text/hash";

/** The names the private report shows: projects by label, config entries by key. */
export interface NameBook { projects: Record<string, string>; config: Record<string, string> }
/** One repo of the repo signals, as the report names and judges it. */
export interface RepoSummary { repoKey: string; label: string; name: string; projectLabels: string[]; sessions: number; active: boolean;
  has: { hook: boolean; ci: boolean; testInInstructions: boolean; maintained: boolean } }
export interface NameOptions { anonymize: boolean; home: string; platform: Platform }

const MAX = 40;
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * A name made safe to print: control and invisible formatting characters become `?`, white space collapses, and it is
 * cut to 40 characters. Still raw text: the renderer escapes it.
 */
export function cleanName(s: string): string {
  const chars = [...s.replace(/\s+/gu, " ").trim().replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, "?")];
  return chars.length <= MAX ? chars.join("") : chars.slice(0, MAX - 1).join("") + "…";
}

/** The last segment of a folder's path, `~` for the home folder; "" when the path names none (a root). */
function folderName(cwd: string, o: { home: string; platform: Platform }): string {
  if (normalizePath(cwd) === normalizePath(o.home)) return "~";
  const parts = cwd.split(o.platform === "win32" ? /[\\/]+/ : /\/+/).filter((p) => p !== "" && !/^[A-Za-z]:$/.test(p));
  return cleanName(parts.at(-1) ?? "");
}

export function buildNames(raw: ScanResult, a: Analysis, o: NameOptions): NameBook {
  const projects: Record<string, string> = {};
  const named = a.projects.map((p) => ({ label: p.label, name: o.anonymize ? "" : folderName(raw.cwds.get(p.key) ?? "", o) }));
  const uses = new Map<string, number>();
  for (const p of named) uses.set(p.name, (uses.get(p.name) ?? 0) + 1);
  for (const p of named) projects[p.label] = p.name === "" ? p.label : uses.get(p.name)! > 1 ? `${p.name} · ${p.label}` : p.name;

  const config: Record<string, string> = {};
  if (!o.anonymize) {
    for (const c of a.private.config) config[c.key] = cleanName(c.name);
  } else {
    // servers are labelled as the export labels them; everything else is numbered per kind in keyed-hash order
    const servers = mcpLabels(a.private.config);
    const numbers = new Map<string, number>();
    for (const c of [...a.private.config].sort((x, y) => cmp(x.kind, y.kind) || cmp(x.key, y.key))) {
      if (c.kind === "mcp-server") { config[c.key] = servers.get(c.key) ?? "custom"; continue; }
      if (config[c.key] !== undefined) continue;
      const n = (numbers.get(c.kind) ?? 0) + 1;
      numbers.set(c.kind, n);
      config[c.key] = `${c.kind} #${n}`;
    }
  }
  return { projects, config };
}

/** What a repo's own files hold it to. */
const has = (r: RepoFacts): RepoSummary["has"] => ({
  hook: r.hooks.checks.length > 0 && !r.hooks.disabled, ci: r.ci.checks.length > 0 || r.precommit.checks.length > 0,
  testInInstructions: r.instructions.namesChecks.includes("test"), maintained: r.instructions.files.length > 0 && r.instructions.touched >= 1,
});

/**
 * Every repo with a project in the report, busiest first. A repo is labelled by its busiest project, and named by its
 * root folder (by that label under `anonymize`, or when its root is not known).
 */
export function repoSummaries(raw: ScanResult, a: Analysis, local: ExhibitsLocal, o: NameOptions): RepoSummary[] {
  const byKey = new Map(a.projects.map((p) => [p.key, p]));
  const active = new Set(local.activeRepoKeys);
  return raw.repos.repos.flatMap((r): RepoSummary[] => {
    const own = r.projectKeys.flatMap((k) => byKey.get(k) ?? []).sort((x, y) => y.sessions - x.sessions || cmp(x.label, y.label));
    if (own.length === 0) return []; // only excluded projects: the repo is not in this report
    const root = raw.repos.roots.get(r.repoKey);
    return [{
      repoKey: r.repoKey, label: own[0]!.label, name: (o.anonymize || root === undefined ? "" : folderName(root, o)) || own[0]!.label,
      projectLabels: own.map((p) => p.label), sessions: own.reduce((s, p) => s + p.sessions, 0), active: active.has(r.repoKey), has: has(r),
    }];
  }).sort((x, y) => y.sessions - x.sessions || cmp(x.label, y.label));
}
