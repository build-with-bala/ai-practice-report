import { registry, REPO_SIGNALS_DESCRIBE, VERSION, type Env } from "../core/index";
import { appSupport, homesToScan, joinFor, tildify, vscodeUser } from "../core/env/paths";
import { METHOD_LIMITS, NEVER_OPENED, PRIVACY_STATEMENT, wrap } from "./copy";

/** The placeholders a source's description uses for a name that varies. */
export const PLACEHOLDER_WILDCARDS: readonly string[] = ["<session>", "<conversation>", "<N>", "<name>", "<id>", "<workspace>", "<marketplace>", "<plugin>", "<composer>", "<ide>"];

/** The folders a source's description names, as they are on this machine, with the home as `~`. */
export function placeholderRoots(env: Env): Record<string, string> {
  const home = (...p: string[]): string => joinFor(env, env.home, ...p);
  const roots: Record<string, string> = {
    "<home>": env.home, "<claude>": env.vars.CLAUDE_CONFIG_DIR ?? home(".claude"), "<codex>": env.vars.CODEX_HOME ?? home(".codex"), "<config>": env.xdgConfig,
    "<VS Code user>": vscodeUser(env, "Code"), "<Cursor user>": vscodeUser(env, "Cursor"),
    "<Antigravity user>": joinFor(env, appSupport(env, "Antigravity"), "User"), "<Antigravity IDE user>": joinFor(env, appSupport(env, "Antigravity IDE"), "User"),
  };
  return Object.fromEntries(Object.entries(roots).map(([k, v]) => [k, tildify(env, v)]));
}

/** What a run would read, said without reading it: folders are only looked for, and no file is opened. */
export function explain(env: Env, o: { repoSignals: boolean; outDir: string }): string {
  const homes = homesToScan(env, false);
  const bullets = (items: readonly string[]): string[] => items.flatMap((i) => wrap(i, 6).map((l, n) => (n === 0 ? `    - ${l.trimStart()}` : l)));
  const out: string[] = [`ai-practice ${VERSION}: what a run would read (nothing has been read)`, "", "Where"];
  for (const [k, v] of Object.entries(placeholderRoots(env))) out.push(`  ${k.padEnd(24)}${v}`);
  for (const p of registry) {
    let found: string;
    try { found = String(p.locate(env, homes).length); } catch { found = "could not look"; }
    out.push("", `${p.id} (${p.tier}${p.beta ? ", beta" : ""}), found ${found}`, "  Reads", ...bullets(p.describe.reads), "  Never keeps or never reads", ...bullets(p.describe.neverReads));
  }
  out.push("", `Repo signals: ${o.repoSignals ? "on" : "off"}`);
  if (o.repoSignals) out.push("  only in the repositories your sessions ran in, found from the sessions themselves", "  Reads", ...bullets(REPO_SIGNALS_DESCRIBE.reads), "  Runs", ...bullets(REPO_SIGNALS_DESCRIBE.runs));
  out.push("", "Never opened", ...bullets(NEVER_OPENED), "", "Writes", `    ${tildify(env, o.outDir)}`, "", "What the numbers cannot say", ...bullets(METHOD_LIMITS), "", ...PRIVACY_STATEMENT.flatMap((s) => wrap(s)), "");
  return out.join("\n");
}
