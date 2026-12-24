import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { PRIVACY_STATEMENT } from "../../app/copy";
import { VERSION } from "../../core/index";
import { readAsset } from "../../core/io/asset";
import { auditHtml } from "../../core/viz/audit";
import { FONT_FILES } from "../../core/viz/fonts/manifest";
import { buildHost } from "../../scripts/build";
import { appHome } from "../kit/apphome";
import type { FakeHome } from "../kit/home";
import { CLEAN } from "../kit/viz";

const FONTS = path.join(import.meta.dir, "..", "..", "core", "viz", "fonts");
let h: FakeHome;
let cleanup: () => void = () => {};
let bin = "";
let bins = "";
beforeAll(async () => { ({ h, cleanup } = appHome()); bins = path.join(h.root, "bin"); mkdirSync(bins); bin = await buildHost({ outDir: bins }); }, 180_000);
afterAll(() => { rmSync(bins, { recursive: true, force: true }); cleanup(); });

/** The binary, with every folder it could look in pointed into the fake home. */
async function exec(...args: string[]): Promise<{ code: number; out: string; err: string }> {
  const home = h.env.home;
  const p = Bun.spawn([bin, ...args], { cwd: h.root, stdout: "pipe", stderr: "pipe", env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: home, USERPROFILE: home,
    APPDATA: path.join(home, "AppData", "Roaming"), LOCALAPPDATA: path.join(home, "AppData", "Local"), XDG_CONFIG_HOME: path.join(home, ".config"), XDG_DATA_HOME: path.join(home, ".local", "share"),
    XDG_STATE_HOME: path.join(home, ".local", "state"), TMPDIR: h.env.tmp, TEMP: h.env.tmp, TMP: h.env.tmp } });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  return { code, out, err };
}

describe("the compiled binary", () => {
  test("version, help and explain", async () => {
    expect(await exec("--version")).toEqual({ code: 0, out: `${VERSION}\n`, err: "" });
    const help = (await exec("--help")).out.replace(/\s+/g, " ");
    for (const s of PRIVACY_STATEMENT) expect(help).toContain(s);
    const explained = await exec("--explain");
    expect([explained.code, explained.out.includes("~"), explained.out.includes(h.env.home)]).toEqual([0, true, false]);
  }, 60_000);

  test("a report and its sidecars, with the fonts it carries", async () => {
    const at = path.join(h.root, "r");
    const r = await exec("--no-open", "--out", `${at}.html`, "--share-card", "--export-for-employer");
    expect([r.code, r.err]).toEqual([0, ""]);
    const html = readFileSync(`${at}.html`, "utf8");
    expect(auditHtml(html)).toMatchObject(CLEAN);
    for (const f of FONT_FILES) expect([f.file, html.includes(Buffer.from(readAsset(path.join(FONTS, f.file))).toString("base64"))]).toEqual([f.file, true]);
    const card = readFileSync(`${at}.share-card.svg`, "utf8");
    for (const f of FONT_FILES) expect([f.file, card.includes(Buffer.from(readAsset(path.join(FONTS, f.file))).toString("base64"))]).toEqual([f.file, f.family !== "serif"]);
    expect(existsSync(`${at}.aiprof`)).toBe(true);
    expect(html).toContain("plain-repo"); // the sessions of the fake home, not of this machine
  }, 120_000);
});
