import { createHash } from "node:crypto";
import { describe, expect, test } from "bun:test";
import { employerExport } from "../../app/export/employer";
import { buildReportModel, PAYLOAD_MAX_BYTES, payloadBytes, reportNo, type ReportModel } from "../../app/report/model";
import { uncoveredChars } from "../../core/viz/fonts";
import { findCanaries } from "../kit/canary";
import { coverage } from "../kit/events";
import { fixtureHome, fixtureOf, reportFixture, type FixtureKind } from "../kit/report";
import { scanResultOf } from "../kit/scanresult";
import { synthStore } from "../kit/synth";
import { worstLoupe } from "../kit/viz";

const strings = (v: unknown): string[] => (typeof v === "string" ? [v] : v !== null && typeof v === "object" ? Object.values(v).flatMap(strings) : []);
const finite = (v: unknown): boolean => (typeof v === "number" ? Number.isFinite(v) : v !== null && typeof v === "object" ? Object.values(v).every(finite) : true);
/** The model with its two long texts out: the export's JSON and the font licenses. */
const trimmed = (m: ReportModel): ReportModel => ({ ...m, method: { ...m.method, fonts: m.method.fonts.map((f) => ({ ...f, text: String(f.text.length) })) },
  share: { ...m.share, export: { ...m.share.export, json: `${m.share.export.json.length} ${createHash("sha256").update(m.share.export.json).digest("hex")}` } } });
const rows = (m: ReportModel) => m.ledger.flatMap((g) => g.rows);
const expert = reportFixture("expert");

describe("the report model", () => {
  test("is the same twice, plain JSON with finite numbers, whatever the process's zone", () => {
    expect(reportFixture("expert").model).toEqual(expert.model);
    expect(JSON.parse(JSON.stringify(expert.model))).toEqual(expert.model);
    expect(finite(expert.model)).toBe(true);
    const was = process.env.TZ;
    try {
      const [a, b] = ["Pacific/Auckland", "UTC"].map((tz) => { process.env.TZ = tz; return buildReportModel(expert.input); });
      expect(a).toEqual(b!);
    } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
  });

  test("the intermediate practice, in full", () => { expect(trimmed(reportFixture("intermediate").model)).toMatchSnapshot(); });

  test("stays within its budget: the expert, 300,000 events, and the busiest days a loupe can hold", () => {
    expect(payloadBytes(expert.model)).toBeLessThanOrEqual(PAYLOAD_MAX_BYTES);
    expect(payloadBytes(fixtureOf(synthStore(300_000)).model)).toBeLessThanOrEqual(PAYLOAD_MAX_BYTES);
    const worst = buildReportModel({ ...expert.input, exhibits: { ...expert.input.exhibits, a: [worstLoupe(), worstLoupe()] } });
    expect(payloadBytes(worst)).toBeLessThanOrEqual(PAYLOAD_MAX_BYTES);
  }, 60_000);

  test("the preview is the export byte for byte, and numbers the report", () => {
    const { json, bytes } = employerExport(expert.input.analysis, expert.input.exported);
    expect([expert.model.share.export.json, expert.model.share.export.bytes]).toEqual([json, bytes]);
    expect(expert.model.meta.reportNo).toBe(reportNo(json));
    expect(expert.model.meta.reportNo).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}$/);
    expect(expert.model.share.stem).toBe(expert.input.options.outputs.stem);
  });
});

describe("names", () => {
  test("the private report names projects and setup, and nothing else", () => {
    const { model } = reportFixture("expert", { canaries: true });
    expect(new Set(findCanaries(model))).toEqual(new Set(["project"])); // the configs' names: the folders under it are repo-0, repo-1…
    expect(strings(model).filter((s) => s.includes(fixtureHome(true)))).toEqual([]);
  });
  test("anonymized, it names nothing", () => {
    const { model } = reportFixture("expert", { canaries: true, anonymize: true });
    expect(findCanaries(model)).toEqual([]);
    expect(model.exhibits.f.projects.every((p) => p.name === p.label)).toBe(true);
  });
  test("a given name is cleaned, and offers itself to the card", () => {
    const { model } = reportFixture("novice", { name: "  Jo\u202Edan " });
    expect([model.meta.name, model.meta.footerLeft, model.share.available[0]]).toEqual(["Jo?dan", `Jo?dan · No. ${model.meta.reportNo}`, "name"]);
    expect(reportFixture("novice").model.share.available).not.toContain("name");
  });
});

describe("what is missing says so", () => {
  const broken = (m: ReportModel): string[] => strings({ ...m, share: { ...m.share, export: null }, method: { ...m.method, fonts: null } }).filter((s) => /NaN|undefined|null|\[object/.test(s));

  test("an empty history", () => {
    const { model: m } = reportFixture("empty");
    for (const r of rows(m)) { expect(r.status).not.toBe("scored"); expect(r.note).toBeTruthy(); }
    expect([m.seal.state, m.upgrades, m.exhibits.a, m.exhibits.e.status, m.thenNowLine, m.exhibits.dayParts]).toEqual(["provisional", [], [], "insufficient", null, null]);
    expect(m.evidence).toEqual([{ window: "detail", text: "no sessions with detail found" }, { window: "lifetime", text: "no longer history found" }]);
    expect(broken(m)).toEqual([]);
  });
  test("a history whose transcripts are gone", () => {
    const { model: m } = reportFixture("lifetime-only");
    expect(m.evidence[1]).toEqual({ window: "lifetime", text: expect.stringMatching(/^3 months · 1 tool \(1 active\) · \d+ active weeks$/) });
    expect(rows(m).every((r) => r.status !== "scored")).toBe(true);
    expect(broken(m)).toEqual([]);
  });
  test("repo signals off", () => {
    const { model: m } = reportFixture("repo-off");
    expect(rows(m).find((r) => r.id === "delivery")!.note).toBe("not measured — repo signals are off");
    expect(rows(m).find((r) => r.id === "verification")!.components.find((c) => c.id === "ver.guardrails")!.status).toBe("not-measured");
    expect(m.health.repoSignals).toContain("off");
  });
  test("thin evidence states its count and need", () => {
    const thin = rows(reportFixture("novice").model).filter((r) => r.status === "insufficient");
    expect(thin.length).toBeGreaterThan(0);
    for (const r of thin) { expect(r.note).toMatch(/^insufficient \(n=[\d,]+, needs [\d,]+ [a-z ]+\) — not enough data yet$/); expect(r.needs).toBeGreaterThan(0); }
  });
  test("signals that rest on wording or habits explain themselves", () => {
    const { input } = reportFixture("intermediate");
    const s = input.analysis.signals;
    s.correctionRate = { ...s.correctionRate, value: null, reason: "not-captured" };
    s.reworkShare = { ...s.reworkShare, value: null, reason: "not-captured" };
    s.tokensPerLanded = { ...s.tokensPerLanded, value: null, reason: "no-data", n: 3 };
    expect(buildReportModel(input).notes).toHaveLength(3);
    expect(reportFixture("expert").model.notes).toEqual([]);
  });
  test("months take the window they were read in", () => {
    const { input } = reportFixture("intermediate");
    input.analysis.exposure.tenureWeeks.window = "detail";
    expect(buildReportModel(input).evidence[1]!.window).toBe("detail");
  });
});

test("a tool's coverage cell shows the status most worth knowing", () => {
  const cell = (...st: Array<Parameters<typeof coverage>[1]>) => fixtureOf(scanResultOf(st.map((s, i) => coverage("codex", { source: `s${i}`, ...s })), { finishedAt: 1.7e12 })).model.coverage[0]!.cells[0]!.status;
  expect([cell({ status: "ok" }, { status: "drift" }), cell({ status: "error" }, { status: "empty" }), cell({ status: "ok" }, { status: "error" }), cell({ status: "absent" }, { status: "empty" })]).toEqual(["drift", "error", "error", "empty"]);
});

test("every sentence of the model is covered by the fonts", () => {
  for (const kind of ["expert", "novice", "empty", "repo-off"] as FixtureKind[]) {
    const { model: m } = reportFixture(kind);
    expect([kind, uncoveredChars(strings(trimmed(m)).join(""))]).toEqual([kind, []]);
  }
  for (const f of expert.model.method.formulas) expect(f.formula).not.toMatch(/·|≤|→/);
});
