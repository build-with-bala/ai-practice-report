import { describe, expect, test } from "bun:test";
import { buildNames, cleanName, repoSummaries } from "../../app/names";
import { analyze, computeExhibits, type Ev, type RepoFacts, type RepoSignals } from "../../core/index";
import { mcpLabels } from "../../core/privacy/allowlists";
import { CANARY } from "../kit/canary";
import { config, prompt, session } from "../kit/events";
import { scanResultOf } from "../kit/scanresult";

const T0 = Date.UTC(2026, 5, 1);
const HOME = "/homes/dev";
const O = { anonymize: false, home: HOME, platform: "darwin" as const };
const facts = (repoKey: string, projectKeys: string[], over: Partial<RepoFacts> = {}): RepoFacts => ({
  repoKey, projectKeys, identity: true, commits: [], commitsTruncated: false, fileLists: true, instructions: { files: [], namesChecks: [], touched: 0 },
  hooks: { entries: 0, checks: [], disabled: false }, ci: { present: false, checks: [] }, precommit: { present: false, checks: [] }, ...over });

/** A history with one session per folder (the first folder has the most). */
function world(cwds: string[], o: { evs?: Ev[]; repos?: RepoSignals } = {}) {
  const evs = cwds.flatMap((_, i) => Array.from({ length: cwds.length - i }, (_, j) => [session(`s${i}-${j}`, T0 + i, T0 + i + 1, { projectKey: `k${i}` }), prompt(`s${i}-${j}`, T0 + i)]).flat());
  const raw = scanResultOf([...evs, ...(o.evs ?? [])], { cwds: new Map(cwds.map((c, i) => [`k${i}`, c])), ...(o.repos ? { repos: o.repos } : {}) });
  return { raw, a: analyze(raw, { timeZone: "UTC", bootstrap: 5 }) };
}
const named = (cwds: string[], anonymize = false): string[] => {
  const { raw, a } = world(cwds);
  const book = buildNames(raw, a, { ...O, anonymize });
  return cwds.map((_, i) => book.projects[a.projects.find((p) => p.key === `k${i}`)!.label]!);
};

describe("project names", () => {
  test("the folder's own name, never its path; the home folder is ~", () => {
    expect(named([CANARY.path, HOME, "/", `${HOME}/a/<img src=x onerror=alert(1)>`])).toEqual(["AcmeSecretProject", "~", expect.stringMatching(/^P-/), "<img src=x onerror=alert(1)>"]);
    expect(named([`${HOME}/clients/one/`]).join()).not.toMatch(/[/\\]|homes/);
  });
  test("two folders of one name take their labels", () => {
    const [a, b, c] = named(["/w/web", "/v/web", "/v/api"]);
    expect([a, b]).toEqual([expect.stringMatching(/^web · P-[0-9A-F]+$/), expect.stringMatching(/^web · P-[0-9A-F]+$/)]);
    expect([a === b, c]).toEqual([false, "api"]);
  });
  test("long, odd and invisible characters", () => {
    expect([...cleanName("x".repeat(300))].length).toBe(40);
    expect(cleanName("x".repeat(300)).endsWith("…")).toBe(true);
    expect(cleanName("a\u0007b\u202Ec\n d")).toBe("a?b?c d");
    expect([cleanName("مشروع"), cleanName("🚀 launch")]).toEqual(["مشروع", "🚀 launch"]);
  });
  test("a Windows path", () => {
    const { raw, a } = world(["C:\\work\\Acme"]);
    expect(Object.values(buildNames(raw, a, { ...O, home: "D:\\homes\\dev", platform: "win32" }).projects)).toEqual(["Acme"]);
  });
  test("anonymized: labels only", () => {
    expect(named(["/w/web", HOME], true).every((n) => /^P-[0-9A-F]+$/.test(n))).toBe(true);
  });
});

test("config names: the person's own, or the export's labels and a number per kind", () => {
  const { raw, a } = world(["/w/a"], { evs: [config("mcp-server", "github"), config("mcp-server", CANARY.mcp), config("skill", "deploy-acme", { uses: 2 })] });
  expect(Object.values(buildNames(raw, a, O).config).sort()).toEqual([CANARY.mcp, "deploy-acme", "github"].sort());
  const anon = buildNames(raw, a, { ...O, anonymize: true }).config;
  expect(Object.values(anon).sort()).toEqual(["custom #1", "github", "skill #1"]);
  for (const [key, label] of mcpLabels(a.private.config)) expect(anon[key]).toBe(label);
});

test("repo summaries: what each repo holds itself to, busiest first, only the report's own", () => {
  const full = facts("R1", ["k0"], { hooks: { entries: 1, checks: ["test"], disabled: false }, ci: { present: true, checks: ["test"] }, instructions: { files: ["claude"], namesChecks: ["test"], touched: 1 } });
  const bare = facts("R2", ["k1"], { hooks: { entries: 1, checks: ["test"], disabled: true }, instructions: { files: ["claude"], namesChecks: ["lint"], touched: 0 } });
  const repos: RepoSignals = { status: "ok", repos: [bare, full, facts("R3", ["gone"])], roots: new Map([["R1", "/w/shop"]]), skipped: {}, ms: 0 };
  const { raw, a } = world(["/w/shop/api", "/w/b"], { repos });
  const local = { ...computeExhibits(raw, a).local, activeRepoKeys: ["R1"] };
  const [one, two, ...rest] = repoSummaries(raw, a, local, O);
  expect(rest).toEqual([]);
  expect(one).toMatchObject({ name: "shop", sessions: 2, active: true, has: { hook: true, ci: true, testInInstructions: true, maintained: true } });
  expect(two).toMatchObject({ active: false, has: { hook: false, ci: false, testInInstructions: false, maintained: false } });
  expect(two!.name).toBe(two!.label); // no root is known for it
  expect(repoSummaries(raw, a, local, { ...O, anonymize: true })[0]!.name).toMatch(/^P-/);
});
