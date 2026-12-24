// One rule per surface: what may hold a real name, and what must hold none. The home plants a canary in every place a
// trace, a repo or a config keeps text, so a surface that leaked would show it.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { CANARY, findCanaries } from "../kit/canary";
import { appHome, runApp, type Ran } from "../kit/apphome";
import type { FakeHome } from "../kit/home";

const ALL = ["--no-open", "--json", "--share-card", "--export-for-employer"];
let h: FakeHome;
let cleanup: () => void = () => {};
interface Files { html: string; json: string; card: string; bundle: string }
let open: Ran & Files;
let anon: Ran & Files;
let explained: Ran;
beforeAll(async () => {
  ({ h, cleanup } = appHome());
  const made = async (stem: string, ...extra: string[]): Promise<Ran & Files> => {
    const at = path.join(h.root, stem);
    const r = await runApp(h, [...ALL, "--out", `${at}.html`, ...extra]);
    const read = (ext: string): string => readFileSync(at + ext, "utf8");
    return { ...r, html: read(".html"), json: read(".json"), card: read(".share-card.svg"), bundle: read(".aiprof") };
  };
  open = await made("open");
  anon = await made("anon", "--anonymize");
  explained = await runApp(h, ["--explain"]);
}, 240_000);
afterAll(() => cleanup());

/** The home and its root, as written, as JSON and HTML write them, and with forward slashes. */
const homePaths = (): string[] => [h.root, h.env.home].flatMap((p) => [p, JSON.stringify(p).slice(1, -1), p.replaceAll("\\", "/")]);
const noHome = (text: string): void => { for (const p of homePaths()) expect(text.includes(p)).toBe(false); };

describe("what each surface may hold", () => {
  test("the setup is not vacuous: all three runs worked, and the private report does show the planted names", () => {
    expect([open.code, anon.code, explained.code]).toEqual([0, 0, 0]);
    expect(findCanaries(open.html)).toContain("project");
    expect(open.html).toContain("plain-repo");
    expect(anon.html).not.toContain("plain-repo");
  });
  test("R1 the private report: names of projects and setup only", () => {
    expect(findCanaries(open.html).filter((k) => !["project", "mcp", "slug"].includes(k))).toEqual([]);
    noHome(open.html);
  });
  test("R2 the anonymized report: nothing", () => { expect(findCanaries(anon.html)).toEqual([]); noHome(anon.html); });
  test("R3 the share card: nothing", () => { for (const r of [open, anon]) { expect(findCanaries(r.card)).toEqual([]); noHome(r.card); expect(r.card).not.toContain("plain-repo"); } });
  test("R4 the export and the JSON: nothing", () => {
    for (const r of [open, anon]) for (const text of [r.json, r.bundle]) { expect(() => JSON.parse(text) as unknown).not.toThrow(); expect(findCanaries(text)).toEqual([]); noHome(text); expect(text).not.toContain("plain-repo"); }
  });
  test("R5 the terminal: nothing but ~", () => {
    // the runs' own --out sits beside the home, so it prints as given; the home itself never does
    for (const r of [open, anon, explained]) { expect(findCanaries(r.out + r.err)).toEqual([]); expect((r.out + r.err).includes(h.env.home)).toBe(false); }
    noHome(explained.out + explained.err);
    expect(explained.out).toContain("~");
  });
  test("no other text of the traces: the prompt's words and the author appear nowhere", () => {
    for (const r of [open, anon]) for (const t of [r.html, r.card, r.json, r.bundle, r.out, r.err]) for (const word of ["zebra", "lanterns", CANARY.email.split("@")[0]!]) expect(t.includes(word)).toBe(false);
  });
});
