import { createHash } from "node:crypto";
import { describe, expect, test } from "bun:test";
import { PRIVACY_STATEMENT } from "../../app/copy";
import type { ReportModel } from "../../app/report/model";
import { REPORT_CLIENT } from "../../app/report/client";
import { renderReport } from "../../app/report/render";
import { auditHtml } from "../../core/viz/audit";
import { cssString, KIT_CLASSES } from "../../core/viz/css";
import { esc } from "../../core/viz/html";
import type { ScanResult } from "../../core/index";
import { findCanaries } from "../kit/canary";
import { fixtureHome, fixtureOf, reportFixture, type FixtureKind } from "../kit/report";
import { synthStore } from "../kit/synth";
import { CLEAN } from "../kit/viz";

const KINDS: FixtureKind[] = ["novice", "intermediate", "expert", "empty", "lifetime-only", "repo-off"];
const count = (s: string, re: RegExp): number => s.match(re)?.length ?? 0;
const bodyOf = (html: string): string => html.slice(html.indexOf("<body>"), html.lastIndexOf("<script>"));
/** The text a reader sees: no tags, and without preformatted text, scripts and styles. */
const textOf = (html: string): string => html.replace(/<(pre|script|style)\b[^>]*>[\s\S]*?<\/\1>/g, " ").replace(/<[^>]*>/g, " ");
/** The scan with the first projects' folders renamed. */
const renamed = (names: string[]) => (r: ScanResult): ScanResult => ({ ...r, cwds: new Map([...r.cwds].map(([k], i) => [k, `/home/dev/${names[i] ?? `p${i}`}`])) });
const intermediate = reportFixture("intermediate").model;

describe("the audit and the budgets", () => {
  for (const kind of KINDS) {
    for (const anonymize of [false, true]) {
      test(`${kind}${anonymize ? ", anonymized" : ""}`, () => {
        const a = auditHtml(renderReport(reportFixture(kind, { anonymize }).model));
        expect(a).toMatchObject(CLEAN);
        expect(a.elements).toBeLessThan(5_000);
        expect(a.bytes).toBeLessThanOrEqual(1_500_000);
      });
    }
  }
  test("300,000 events", () => {
    const a = auditHtml(renderReport(fixtureOf(synthStore(300_000)).model));
    expect(a).toMatchObject(CLEAN);
    expect(a.elements).toBeLessThan(5_000);
    expect(a.bytes).toBeLessThanOrEqual(1_500_000);
  }, 60_000);
});

describe("structure", () => {
  const html = renderReport(intermediate, { fonts: "none" });
  const body = bodyOf(html);
  test("six chapters in order, one h1, the landmarks, a caption for every figure", () => {
    expect([...body.matchAll(/<section class="chapter" id="([a-z]+)"/g)].map((m) => m[1])).toEqual(["you", "upgrades", "exhibits", "health", "share", "method"]);
    expect(count(body, /<h1\b/g)).toBe(1);
    for (const mark of ["<header", '<nav class="rail" aria-label="Contents"', "<main>", "<footer"]) expect(body).toContain(mark);
    expect(count(body, /<figure\b/g)).toBe(7);
    expect(count(body, /<figcaption\b/g)).toBe(7);
  });
  test("every cite and link lands on something; every image is named", () => {
    const ids = new Set([...body.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
    for (const m of body.matchAll(/(?:data-cite="|href="#)([^"]+)"/g)) expect([m[1], ids.has(m[1])]).toEqual([m[1], true]);
    for (const m of body.matchAll(/<svg\b[^>]*role="img"[^>]*>/g)) expect(m[0]).toMatch(/aria-label(?:ledby)?="/);
    expect(count(body, /data-cite="ex-/g)).toBeGreaterThan(20);
  });
  test("the card's fields are in words beside it, and what is long does not print", () => {
    expect(body).toMatch(/<figure class="rp-card"><svg[^>]*role="img"[\s\S]*?<\/svg><figcaption/);
    const share = textOf(body.slice(body.indexOf('id="share"'), body.indexOf('id="method"')).replace(/<svg[\s\S]*?<\/svg>/g, ""));
    for (const s of [...intermediate.share.card.roles, intermediate.share.card.date, ...intermediate.share.card.ledger.map((l) => `${l.label} ${l.score}`)]) expect(share).toContain(esc(s));
    for (const pre of body.matchAll(/<details([^>]*)><summary[^>]*>[^<]*<\/summary><pre/g)) expect(pre[1]).toContain('data-print="skip"');
  });
  test("the privacy statement is whole", () => { for (const s of PRIVACY_STATEMENT) expect(body).toContain(esc(s)); });
  test("the preview is the export, byte for byte, with its size", () => {
    const pre = /<pre class="rp-pre">(\{[\s\S]*?)<\/pre>/.exec(body)![1]!;
    const unescaped = pre.replace(/&(lt|gt|quot|#39|amp);/g, (_, k: string) => ({ lt: "<", gt: ">", quot: '"', "#39": "'", amp: "&" })[k]!);
    expect(unescaped).toBe(intermediate.share.export.json);
    expect(body).toContain(`${intermediate.share.export.bytes.toLocaleString("en-US")} bytes`);
  });
  test("only the kit's classes, the report's own and the card's", () => {
    const used = new Set([...body.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1]!.split(" ")));
    expect([...used].filter((c) => !KIT_CLASSES.includes(c) && !/^(?:rp-|card-|share-card$)/.test(c))).toEqual([]);
  });
});

describe("names that try to break out", () => {
  test("markup in a folder's name and in --name stays text", () => {
    for (const name of ['"; } body{display:none} "', "</style><script>x()</script>"]) {
      const { model } = reportFixture("intermediate", { name, raw: renamed(["<img src=x onerror=alert(1)>"]) });
      const html = renderReport(model);
      expect(html).not.toContain("<img src=x");
      expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
      expect(html).toContain(`@bottom-left{content:${cssString(model.meta.footerLeft)}`);
      expect(html.slice(html.indexOf("<style>") + 7, html.indexOf("</style></head>"))).not.toMatch(/<\/style|<script/i);
      expect(auditHtml(html)).toMatchObject(CLEAN);
    }
  });
  test("a script the fonts lack is shown all the same, and is all they lack", () => {
    const html = renderReport(reportFixture("intermediate", { raw: renamed(["分析工具"]) }).model);
    expect(html).toContain("分析工具");
    expect(auditHtml(html)).toMatchObject({ ...CLEAN, uncovered: [..."分析工具"].sort() });
  });
});

describe("what the report says", () => {
  test("no fixture leaks a missing value into its text", () => {
    for (const kind of KINDS) expect([kind, textOf(renderReport(reportFixture(kind).model, { fonts: "none" })).match(/.{0,30}(?:\bNaN\b|\bundefined\b|\bnull\b|\[object).{0,20}/)]).toEqual([kind, null]);
  });
  test("real names in the private report, none when anonymized, and never a path", () => {
    const open = renderReport(reportFixture("expert", { canaries: true }).model);
    expect(findCanaries(open)).toEqual(["project"]);
    expect(open).not.toContain(fixtureHome(true));
    expect(findCanaries(renderReport(reportFixture("expert", { canaries: true, anonymize: true }).model))).toEqual([]);
  });
  test("an empty history: every exhibit says what it needs, the upgrades why there are none", () => {
    const html = renderReport(reportFixture("empty").model, { fonts: "none" });
    expect(count(html, /<figure class="exhibit exhibit--empty"/g)).toBe(6);
    expect(html).toContain("Nothing stands out");
    expect(html).toContain("PROVISIONAL");
  });
});

test("the same bytes twice, whatever the process's zone", () => {
  const was = process.env.TZ;
  try {
    const [a, b] = ["Pacific/Auckland", "UTC"].map((tz) => { process.env.TZ = tz; return renderReport(intermediate); });
    expect(a === b).toBe(true);
  } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
});

test("the page of the intermediate practice", () => {
  const m: ReportModel = structuredClone(intermediate);
  const body = bodyOf(renderReport(m, { fonts: "none" })).replace(/<pre class="rp-pre">([\s\S]*?)<\/pre>/g, (_, t: string) => `<pre>${t.length} ${createHash("sha256").update(t).digest("hex")}</pre>`)
    .replace(/sha256-[A-Za-z0-9+/=]+/g, "sha256-…");
  expect(body.replace(/></g, ">\n<")).toMatchSnapshot();
});

test("the client makes no request and writes no HTML", () => {
  expect(REPORT_CLIENT).not.toMatch(/\bfetch\b|XMLHttpRequest|WebSocket|EventSource|sendBeacon|import\s*\(|\beval\b|innerHTML|outerHTML|insertAdjacentHTML|new Function/);
});
