import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { explain, placeholderRoots, PLACEHOLDER_WILDCARDS } from "../../app/explain";
import type { ReportModel } from "../../app/report/model";
import { isSelfReported, registry, REPO_SIGNALS_DESCRIBE, VERSION } from "../../core/index";
import { localDay } from "../../core/io/time";
import { __observeOpens } from "../../core/io/observe";
import { auditHtml } from "../../core/viz/audit";
import { appHome, runApp } from "../kit/apphome";
import { fakeHome, type FakeHome } from "../kit/home";
import { CLEAN } from "../kit/viz";

const MS = 120_000;
const posix = process.platform !== "win32";
const canBar = posix && process.getuid?.() !== 0;
let h: FakeHome;
let cleanup: () => void = () => {};
beforeAll(() => { ({ h, cleanup } = appHome()); });
afterAll(() => cleanup());
const reports = (): string => path.join(h.env.home, ".ai-practice", "reports");
const out = (name: string): string => { const dir = path.join(h.root, "out"); mkdirSync(dir, { recursive: true }); return path.join(dir, name); };
const fast = ["--no-open", "--no-repo-signals", "--tools", "antigravity"];

describe("a run", () => {
  test("writes the report and what was asked for, privately, and says where", async () => {
    const r = await runApp(h, ["--no-open", "--json", "--share-card", "--export-for-employer"]);
    expect([r.code, r.err, r.opened]).toEqual([0, "", []]);
    const stem = `ai-practice-report-${localDay(Date.now())}`;
    const names = [".aiprof", ".html", ".json", ".share-card.svg"].map((e) => stem + e);
    expect(readdirSync(reports()).sort()).toEqual(names);
    for (const n of names) expect(r.out).toContain(["~", ".ai-practice", "reports", n].join(path.sep));
    expect(r.out).toMatch(/Read \d+ of \d+ sources in [\d.]+ s/);
    expect(r.out + r.err).not.toMatch(/[\r\x1b]/);
    if (posix) {
      for (const n of names) expect([n, statSync(path.join(reports(), n)).mode & 0o777]).toEqual([n, 0o600]);
      for (const d of [reports(), path.dirname(reports())]) expect(statSync(d).mode & 0o777).toBe(0o700);
    }
    const read = (ext: string): string => readFileSync(path.join(reports(), stem + ext), "utf8");
    expect(auditHtml(read(".html"))).toMatchObject(CLEAN);
    const bundle = read(".aiprof");
    expect(isSelfReported(JSON.parse(bundle))).toBe(true);
    const pre = /<pre class="rp-pre">(\{[\s\S]*?)<\/pre>/.exec(read(".html"))![1]!.replace(/&(lt|gt|quot|#39|amp);/g, (_, k: string) => ({ lt: "<", gt: ">", quot: '"', "#39": "'", amp: "&" })[k]!);
    expect(pre).toBe(bundle);
    expect((JSON.parse(bundle) as { payload: unknown }).payload).toEqual(JSON.parse(read(".json")));
    expect(read(".share-card.svg").startsWith("<svg xmlns=")).toBe(true);
    expect(readdirSync(h.env.tmp).filter((f) => f.startsWith("aipr-"))).toEqual([]);
  }, MS);

  test("opens the report once, and a missing browser is a note", async () => {
    const to = out("open.html");
    const args = ["--out", to, ...fast.slice(1)];
    expect((await runApp(h, args)).opened).toEqual([to]);
    const r = await runApp(h, args, { open: () => { throw Object.assign(new Error("secret path"), { code: "ENOENT" }); } });
    expect([r.code, r.err]).toEqual([0, "note: could not open a browser (ENOENT)\n"]); // and a second run writes over the first
  }, MS);

  test("repo signals off, a date and a tool reach the model", async () => {
    let m: ReportModel | undefined;
    const r = await runApp(h, [...fast, "--since", localDay(Date.now() - 86_400_000), "--name", "Jo", "--out", out("a ü b.html")], { onModel: (x) => { m = x; } });
    expect([r.code, existsSync(out("a ü b.html"))]).toEqual([0, true]);
    expect([m!.meta.repoSignals, m!.health.exclusions.dateRange, m!.meta.name]).toEqual(["off", true, "Jo"]);
    expect(new Set(m!.coverage.map((c) => c.tool))).toEqual(new Set(["antigravity"]));
    expect(readFileSync(out("a ü b.html"), "utf8")).toContain("not measured — repo signals are off");
  }, MS);

  test("a folder that is missing, barred or a folder itself: an error, nothing written, no path beyond ~", async () => {
    const missing = path.join(h.env.home, "missing", "r.html");
    const a = await runApp(h, ["--out", missing]);
    expect([a.code, a.out, a.err]).toEqual([1, "", `error: the folder for --out does not exist: ${["~", "missing"].join(path.sep)}\n`]);
    expect((await runApp(h, ["--out", h.env.home])).err).toBe("error: --out names a folder, not a file: ~\n");
    if (!canBar) return;
    const barred = path.join(h.env.home, "barred");
    mkdirSync(barred, { recursive: true });
    chmodSync(barred, 0o555);
    try {
      const b = await runApp(h, [...fast, "--json", "--out", path.join(barred, "r.html")]);
      expect([b.code, b.err, readdirSync(barred)]).toEqual([1, "error: could not write ~/barred/r.html (EACCES)\n", []]);
    } finally { chmodSync(barred, 0o755); }
  }, MS);

  test("a terminal gets a progress line that is cleared", async () => {
    const r = await runApp(h, [...fast, "--out", out("tty.html")], { isTTY: true });
    expect(r.err).toMatch(/Scanning… \d+\/\d+/);
    expect(r.err.endsWith("\r\x1b[K")).toBe(true);
  }, MS);

  test("a failure says its class, never its message", async () => {
    const r = await runApp(h, [...fast, "--out", out("x.html")], { onModel: () => { throw new TypeError(h.root); } });
    expect([r.code, r.err]).toEqual([1, "error: the report could not be made (TypeError)\n"]);
  }, MS);
});

test("an empty home: a report all the same, and where to look", async () => {
  const e = fakeHome();
  try {
    const r = await runApp(e, ["--no-open"]);
    expect([r.code, r.err]).toEqual([0, ""]);
    expect(r.out).toContain("No agent history found. Run ai-practice --explain to see where it looks.");
    const dir = path.join(e.env.home, ".ai-practice", "reports");
    expect(auditHtml(readFileSync(path.join(dir, readdirSync(dir)[0]!), "utf8"))).toMatchObject(CLEAN);
  } finally { e.cleanup(); }
}, MS);

test("usage: help and version succeed, a wrong flag is 2 and points at the help", async () => {
  expect(await runApp(h, ["--version"])).toMatchObject({ code: 0, out: `${VERSION}\n` });
  expect((await runApp(h, ["--help"])).code).toBe(0);
  expect(await runApp(h, ["--nope"])).toMatchObject({ code: 2, out: "", err: "error: unknown option --nope\nRun ai-practice --help for options.\n" });
});

describe("explain", () => {
  test("opens nothing, writes nothing, and names every source with ~ paths", async () => {
    const opens: string[] = [];
    const e = fakeHome();
    try {
      __observeOpens((p) => { opens.push(p); });
      const full = await runApp(h, ["--explain"]);
      const empty = await runApp(e, ["--explain"]);
      expect([opens, full.code, empty.code, existsSync(path.join(e.env.home, ".ai-practice"))]).toEqual([[], 0, 0, false]);
      const flat = full.out.replace(/\s+/g, " ");
      for (const p of registry) expect(full.out).toContain(`${p.id} (`);
      for (const r of REPO_SIGNALS_DESCRIBE.reads) expect(flat).toContain(r.replace(/\s+/g, " "));
      expect(full.out).toContain("~");
      expect(full.out).not.toContain(h.root);
      expect(full.out.split("\n").filter((l) => l.length > 100 && l.trim().includes(" ") && !/^\s+(?:- )?\S+$/.test(l))).toEqual([]);
    } finally { __observeOpens(undefined); e.cleanup(); }
  });
  test("repo signals off; every placeholder is explained", () => {
    const text = explain(h.env, { repoSignals: false, outDir: h.env.home });
    expect(text).toContain("Repo signals: off");
    expect(text).not.toContain("git log");
    const known = new Set([...Object.keys(placeholderRoots(h.env)), ...PLACEHOLDER_WILDCARDS]);
    const used = new Set(registry.flatMap((p) => [...p.describe.reads, ...p.describe.neverReads]).join(" ").match(/<[^<>]+>/g));
    expect([...used].filter((t) => !known.has(t))).toEqual([]);
  });
});
