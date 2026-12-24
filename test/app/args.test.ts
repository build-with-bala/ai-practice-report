import { describe, expect, test } from "bun:test";
import { parseArgs, type CliOptions } from "../../app/args";
import { helpText, PRIVACY_STATEMENT, wrap } from "../../app/copy";
import type { ToolId } from "../../core/index";

const TOOLS: ToolId[] = ["claude-code", "codex"];
const NOW = new Date(2026, 10, 18, 12).getTime();
const parse = (...argv: string[]) => parseArgs(argv, { tools: TOOLS, now: NOW });
const options = (...argv: string[]): CliOptions => { const p = parse(...argv); if (p.kind !== "run") throw new Error(JSON.stringify(p)); return p.options; };
const refused = (...argv: string[]): string => { const p = parse(...argv); return p.kind === "error" ? p.message : p.kind; };

describe("the command line", () => {
  test("nothing given: a report, opened, repo signals read", () => {
    expect(options()).toEqual({ explain: false, json: false, exportForEmployer: false, open: true, anonymize: false, repoSignals: true });
  });
  test("switches and values, either form", () => {
    expect(options("--no-open", "--anonymize", "--no-repo-signals", "--json", "--export-for-employer")).toMatchObject({ open: false, anonymize: true, repoSignals: false, json: true, exportForEmployer: true });
    expect(options("--tools", "codex, claude-code,codex").tools).toEqual(["codex", "claude-code"]);
    expect(options("--out=a b.html", "--name", "Jo")).toMatchObject({ out: "a b.html", name: "Jo" });
    expect(options("--name=-- Jo").name).toBe("-- Jo");
    expect(options("--since", "2026-06-01").since).toBe(new Date(2026, 5, 1).getTime());
  });
  test("the share card's fields", () => {
    expect(options("--share-card").shareCard).toEqual(["roles", "ledger", "date"]);
    expect(options("--share-card", "--name", "Jo").shareCard).toEqual(["name", "roles", "ledger", "date"]);
    expect(options("--share-card=band,roles").shareCard).toEqual(["roles", "band"]);
    expect(refused("--share-card=name")).toContain("needs --name");
    expect(refused("--share-card=salary")).toContain("takes name, roles");
  });
  test("help and version win over the rest", () => { expect([parse("-h").kind, parse("--json", "--help").kind, parse("--version").kind]).toEqual(["help", "help", "version"]); });
  test("what is refused, and why", () => {
    expect(refused("--tools", "nope")).toBe("--tools takes claude-code, codex");
    for (const day of ["2026-02-30", "18-11-2026", "2026-1-1", "soon"]) expect(refused("--since", day)).toContain("real day");
    expect(refused("--since", "2026-11-19")).toContain("future");
    expect([refused("--name", "x".repeat(81)), refused("--name", "a\nb"), refused("--name", "  ")]).toEqual([expect.stringContaining("80"), expect.stringContaining("control"), expect.stringContaining("plain text")]);
    for (const f of ["--coach", "--keep-history", "--purge", "--coach=claude"]) expect(refused(f)).toContain("not available in this version");
    expect([refused("--out"), refused("--out", "--json"), refused("--out=")]).toEqual(Array(3).fill("--out needs a value"));
    expect([refused("--json=1"), refused("--nope"), refused("report.html")]).toEqual(["--json takes no value", "unknown option --nope", "this command takes options only"]);
  });
});

test("the help names every tool and the whole privacy statement, in lines of at most 100 columns", () => {
  const help = helpText(TOOLS);
  for (const t of TOOLS) expect(help).toContain(t);
  for (const s of PRIVACY_STATEMENT) expect(help.replace(/\s+/g, " ")).toContain(s);
  expect(help.split("\n").filter((l) => l.length > 100)).toEqual([]);
  expect(wrap(`a ${"b".repeat(120)} c`, 2)).toEqual(["  a", `  ${"b".repeat(120)}`, "  c"]);
});
