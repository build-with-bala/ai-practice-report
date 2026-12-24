import type { ToolId } from "../core/index";
import { parseCardFields, type CardField } from "./share/fields";

export interface CliOptions { explain: boolean; json: boolean; shareCard?: CardField[]; exportForEmployer: boolean; tools?: ToolId[];
  /** Epoch ms of the first moment read. */ since?: number; open: boolean; out?: string; name?: string; anonymize: boolean; repoSignals: boolean }
export type Parsed = { kind: "run"; options: CliOptions } | { kind: "help" } | { kind: "version" } | { kind: "error"; message: string };

const MAX_NAME = 80;
const SWITCHES = new Set(["--no-open", "--anonymize", "--no-repo-signals", "--json", "--export-for-employer", "--explain", "--version", "--help", "-h"]);
const VALUED = new Set(["--out", "--name", "--tools", "--since"]);
/** Flags of a later version, refused by name so a typo is never blamed. */
const LATER = new Set(["--keep-history", "--coach", "--purge"]);

/** Local midnight of a real calendar day, or undefined. */
function localMidnight(s: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return undefined;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const at = new Date(y, mo - 1, d);
  return at.getFullYear() === y && at.getMonth() === mo - 1 && at.getDate() === d ? at.getTime() : undefined;
}

/** Reads the command line. Values are `--flag value` or `--flag=value`; `--share-card` takes its fields after `=` only. */
export function parseArgs(argv: readonly string[], o: { tools: readonly ToolId[]; now: number }): Parsed {
  const error = (message: string): Parsed => ({ kind: "error", message });
  const seen = new Set<string>();
  const values = new Map<string, string>();
  let card: { fields: string | undefined } | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    const eq = arg.startsWith("--") ? arg.indexOf("=") : -1;
    const flag = eq < 0 ? arg : arg.slice(0, eq);
    const inline = eq < 0 ? undefined : arg.slice(eq + 1);
    if (LATER.has(flag)) return error(`${flag} is not available in this version`);
    if (flag === "--share-card") { card = { fields: inline }; continue; }
    if (SWITCHES.has(flag)) {
      if (inline !== undefined) return error(`${flag} takes no value`);
      seen.add(flag);
    } else if (VALUED.has(flag)) {
      const v = inline ?? argv[++i];
      if (v === undefined || v === "" || (inline === undefined && v.startsWith("--"))) return error(`${flag} needs a value`);
      values.set(flag, v);
    } else return error(flag.startsWith("-") ? `unknown option ${flag}` : "this command takes options only");
  }
  if (seen.has("--help") || seen.has("-h")) return { kind: "help" };
  if (seen.has("--version")) return { kind: "version" };

  const options: CliOptions = { explain: seen.has("--explain"), json: seen.has("--json"), exportForEmployer: seen.has("--export-for-employer"), open: !seen.has("--no-open"),
    anonymize: seen.has("--anonymize"), repoSignals: !seen.has("--no-repo-signals") };
  const name = values.get("--name");
  if (name !== undefined) {
    if ([...name].length > MAX_NAME) return error(`--name takes at most ${MAX_NAME} characters`);
    if (/\p{Cc}/u.test(name) || name.trim() === "") return error("--name needs plain text, with no control characters");
    options.name = name;
  }
  const tools = values.get("--tools");
  if (tools !== undefined) {
    const ids = [...new Set(tools.split(",").map((t) => t.trim()))];
    if (!ids.every((t): t is ToolId => (o.tools as readonly string[]).includes(t))) return error(`--tools takes ${o.tools.join(", ")}`);
    options.tools = ids;
  }
  const since = values.get("--since");
  if (since !== undefined) {
    const at = localMidnight(since);
    if (at === undefined) return error("--since needs a real day, as YYYY-MM-DD");
    if (at > o.now) return error("--since is in the future");
    options.since = at;
  }
  if (card) {
    const fields = parseCardFields(card.fields, name !== undefined);
    if ("error" in fields) return error(fields.error);
    options.shareCard = fields;
  }
  if (values.has("--out")) options.out = values.get("--out")!;
  return { kind: "run", options };
}
