import { createHash } from "node:crypto";
import type { DayLoupe, DelegationExhibit, Exhibits, ExhibitsLocal, HabitExhibit, ThenNow, VerificationExhibit } from "../../core/exhibits/types";
import { canonicalJson, modelExportId, registry, VERSION, type Analysis, type CheckId, type CheckStatus, type ConfigEv, type CoverageEv, type DayParts, type DimensionId,
  type DimensionResult, type Env, type ExportResult, type Forensics, type RepoSignals, type ScanResult, type ToolId, type Window } from "../../core/index";
import { localDay } from "../../core/io/time";
import { loadReference } from "../../core/scoring/reference";
import type { BarItem } from "../../core/viz/bars";
import type { CoverageRow } from "../../core/viz/coverage";
import { fmt } from "../../core/viz/fmt";
import { fontLicenses, type FontLicense } from "../../core/viz/fonts";
import type { LedgerGroup, LedgerRow, SealInput } from "../../core/viz/types";
import { CHECK_LABEL, COMPONENT, DIMENSION_LABEL, EVIDENCE_NOUN, FORMULA, HEALTH_LIMITS, HEALTH_TEXT, KIND_LABEL, LANG_LABEL, LEDGER_GROUPS, METHOD_LIMITS, METHOD_SCORING,
  NEVER_OPENED, PRIVACY_STATEMENT, REASON_TEXT, REPO_SIGNALS_TEXT, SIGNAL_NOTE, TECH_LABEL } from "../copy";
import { employerExport } from "../export/employer";
import { buildNames, cleanName, repoSummaries, type RepoSummary } from "../names";
import { shareCardModel, type ShareCard } from "../share/card";
import type { CardField } from "../share/fields";
import { CARD_FIELDS } from "../share/fields";
import { componentValue, pickUpgrades, type Upgrade } from "./upgrades";
import { sealState, verdict } from "./verdict";

/** `outputs`: file names only, never paths: the report shows no path. */
export interface ReportOptions { name?: string; anonymize: boolean; cardFields: CardField[];
  outputs: { stem: string; report: string; json?: string; card?: string; export?: string } }
export interface ReportInput { raw: ScanResult; analysis: Analysis; exhibits: Exhibits; local: ExhibitsLocal; exported: ExportResult; options: ReportOptions; env: Pick<Env, "home" | "platform"> }

export interface RangeModel { languages: BarItem[]; toolchains: BarItem[]; techCategories: BarItem[];
  tools: Array<{ tool: ToolId; window: Window; sessions: number; prompts: number; actions: number; span: string }>;
  projects: Array<{ name: string; label: string; sessions: number; activeWeeks: number; tools: ToolId[]; inRepo: boolean; guardrails: RepoSummary["has"] | null }>;
  moreProjects: number; setup: Array<{ kind: string; authored: number; installed: number; other: number; used: number; names: string[] }>;
  models: BarItem[]; risk: Array<{ kind: "permission" | "approval" | "sandbox"; items: BarItem[] }>; hooksDisabled: boolean; memoryFiles: number }
export interface HealthModel { band: Forensics["band"]; text: string; limits: string; serverBacked: string | null; anchorable: ToolId[]; notAnchorable: ToolId[];
  checks: Array<{ id: CheckId; label: string; status: CheckStatus; reason: string; askAbout?: string; tools: ToolId[] }>;
  coverage: Array<{ tool: ToolId; window: Window; sources: Array<{ source: string; status: CoverageEv["status"]; beta: boolean }>; span: string; sessions: number; prompts: number; formatChanged: boolean }>;
  warnings: string[]; repoSignals: string; exclusions: Analysis["exclusions"] }
export interface ShareModel { card: ShareCard; fields: CardField[]; available: CardField[]; stem: string;
  export: { json: string; bytes: number; written?: string; sections: Array<{ key: string; count?: number }> } }
export interface MethodModel { sources: Array<{ tool: ToolId; source: string; status: string; reads: string[]; neverReads: string[] }>;
  windows: { detail: string; lifetime: string }; reference: Array<{ id: string; label: string; dimension: DimensionId; transform: string; p50: string; p90: string; rationale: string }>;
  formulas: Array<{ dimension: DimensionId; formula: string; minimum: string }>; scoring: readonly string[]; limits: readonly string[]; privacy: readonly string[]; neverOpened: readonly string[];
  build: { version: string; core: string; reference: string; bootstrap: number; seed: number; timeZone: string }; fonts: FontLicense[] }
/** Everything the page shows, in plain JSON: a pure function of the input. */
export interface ReportModel {
  meta: { reportNo: string; date: string; dateIso: string; version: string; core: string; reference: "v0"; anonymized: boolean; name?: string; timeZone: string; bootstrap: number; seed: number;
    repoSignals: RepoSignals["status"]; footerLeft: string };
  seal: SealInput; roles: string[]; verdict: string; evidence: Array<{ window: Window; text: string }>; coverage: CoverageRow[]; ledger: LedgerGroup[];
  /** Why a signal behind the ledger could not be read, when that is so. */
  notes: string[]; thenNowLine: string | null; upgrades: Upgrade[];
  exhibits: { a: DayLoupe[]; b: DelegationExhibit; c: VerificationExhibit; d: HabitExhibit; dayParts: DayParts | null; e: ThenNow; f: RangeModel };
  health: HealthModel; share: ShareModel; method: MethodModel }

export const PAYLOAD_MAX_BYTES = 300_000;
const MAX_PROJECTS = 12;
const MAX_NAMES = 6;
const MAX_MODELS = 6;
const MAX_BARS = 8;
const WEEKS_PER_MONTH = 4.345;
/** Which status a tool's cell shows: the one most worth knowing among its sources. */
const WORST: readonly CoverageEv["status"][] = ["drift", "present-undecodable", "error", "ok", "empty", "absent"];
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const sum = (xs: Iterable<number>): number => { let s = 0; for (const x of xs) s += x; return s; };
/** To 4 decimals, as the export rounds: the last bit of a logarithm is the platform's, and the same history must give the same bytes everywhere. */
const round = <T extends number | null>(x: T): T => (x === null ? x : ((Math.round(x * 1e4) / 1e4 + 0) as T));
const roundAll = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "number" ? round(v) : v])) as T;
const plural = (n: number, one: string, many = `${one}s`): string => `${fmt.count(n)} ${n === 1 ? one : many}`;

/** The report number: the first 8 hex digits of the export's SHA-256, so it names exactly those bytes (each scan labels projects afresh, so two runs differ). */
export function reportNo(json: string): string {
  const h = createHash("sha256").update(json).digest("hex").slice(0, 8).toUpperCase();
  return `${h.slice(0, 4)}-${h.slice(4)}`;
}

/** The model's own size as canonical JSON, without the export preview (which has its own budget). */
export function payloadBytes(m: ReportModel): number {
  return Buffer.byteLength(canonicalJson({ ...m, share: { ...m.share, export: { ...m.share.export, json: "" } } }));
}

const bars = <K extends string>(counts: Partial<Record<K, number>>, label: (k: K) => string, max = MAX_BARS): BarItem[] => {
  const all = (Object.entries(counts) as [K, number][]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || cmp(a[0], b[0]));
  return all.slice(0, max).map(([k, n]) => ({ label: label(k), value: n, display: fmt.count(n) }));
};

function noteFor(d: DimensionResult, repoSignals: RepoSignals["status"]): string {
  if (d.status === "insufficient") return `insufficient (n=${fmt.count(d.n)}, needs ${fmt.count(d.needs)} ${EVIDENCE_NOUN[d.part] ?? ""}`.trimEnd() + ") — not enough data yet";
  if (d.status === "not-measurable") return "not measurable with the tools found";
  return repoSignals === "off" ? "not measured — repo signals are off" : repoSignals === "git-missing" ? "not measured — git was not found" : "not measured";
}

function ledgerOf(a: Analysis): LedgerGroup[] {
  const byId = new Map(a.dimensions.map((d) => [d.id, d]));
  return LEDGER_GROUPS.map((g) => ({ label: g.label, rows: g.dims.map((id): LedgerRow => {
    const d = byId.get(id)!;
    return {
      id, label: DIMENSION_LABEL[id], status: d.status, score: d.score, interval: d.interval, openTail: d.openTail, confidence: d.confidence, window: d.meta.window,
      ...(d.status === "scored" ? {} : { note: noteFor(d, a.meta.repoSignals) }), ...(d.status === "insufficient" ? { n: d.n, needs: d.needs } : {}),
      components: d.components.map((c) => ({ id: c.id, label: COMPONENT[c.id]!.label, weight: c.weight, status: c.status, value: componentValue(c.id, c.raw), z: round(c.z), n: c.n, cites: [`ex-${COMPONENT[c.id]!.cites}`] })),
    };
  }) }));
}

/** One line per window: what it holds. The months take the window their own metric was read in. */
function evidenceOf(a: Analysis): ReportModel["evidence"] {
  const tz = a.meta.timeZone;
  const detail = a.exposure.tools.filter((t) => t.window === "detail");
  const ends = (k: "from" | "to"): number[] => detail.flatMap((t) => t[k] ?? []);
  const sessions = sum(detail.map((t) => t.sessions));
  const span = ends("from").length > 0 ? fmt.span(Math.min(...ends("from")), Math.max(...ends("to")), tz) : undefined;
  const runs = sum(Object.values(a.signals.childTypes));
  const out: ReportModel["evidence"] = [{ window: "detail", text: sessions === 0 ? "no sessions with detail found"
    : [plural(sessions, "session"), plural(a.signals.evidence.typedTurns, "typed turn"), plural(runs, "subagent run"), ...(span ? [span] : [])].join(" · ") }];
  const { tenureWeeks, activeWeeks, rotation } = a.exposure;
  if (tenureWeeks.value === null) return [...out, { window: "lifetime", text: "no longer history found" }];
  const active = tenureWeeks.window === "lifetime" ? activeWeeks.lifetime.value : activeWeeks.detail.value;
  return [...out, { window: tenureWeeks.window, text: [plural(Math.max(1, Math.round(tenureWeeks.value / WEEKS_PER_MONTH)), "month"),
    `${plural(rotation.ever.length, "tool")} (${fmt.count(rotation.active90d.length)} active)`, ...(active === null ? [] : [plural(active, "active week")])].join(" · ") }];
}

function coverageOf(a: Analysis): CoverageRow[] {
  const rows = new Map<ToolId, CoverageRow>();
  for (const r of a.coverage.rows) {
    let row = rows.get(r.tool);
    if (!row) rows.set(r.tool, (row = { tool: r.tool, cells: [] }));
    const status = WORST.find((s) => r.sources.some((x) => x.status === s)) ?? "none";
    row.cells.push({ window: r.window, status, beta: r.sources.some((s) => s.beta && s.status !== "absent"), span: r.from === undefined || r.to === undefined ? "" : fmt.span(r.from, r.to, a.meta.timeZone) });
  }
  // tools with nothing found come last
  const found = (r: CoverageRow): number => (r.cells.some((c) => c.status !== "absent" && c.status !== "none") ? 0 : 1);
  return [...rows.values()].sort((x, y) => found(x) - found(y) || cmp(x.tool, y.tool));
}

/** What could not be read behind the ledger, and why. */
function notesOf(a: Analysis): string[] {
  const s = a.signals;
  return [
    ...(s.correctionRate.reason === "not-captured" ? [SIGNAL_NOTE.correction] : []),
    ...(s.tokensPerLanded.value === null && s.tokensPerLanded.reason === "no-data" && s.tokensPerLanded.n > 0 ? [SIGNAL_NOTE.cost] : []),
    ...(s.reworkShare.reason === "not-captured" && s.reworkShare.n > 0 ? [SIGNAL_NOTE.rework] : []),
  ];
}

export function buildReportModel(i: ReportInput): ReportModel {
  const { raw, analysis: a, exhibits: x, options: o } = i;
  const tz = a.meta.timeZone;
  const nameOpts = { anonymize: o.anonymize, home: i.env.home, platform: i.env.platform };
  const names = buildNames(raw, a, nameOpts);
  const repos = repoSummaries(raw, a, i.local, nameOpts);
  const name = o.name === undefined ? undefined : cleanName(o.name);
  const bundle = employerExport(a, i.exported);
  const no = reportNo(bundle.json);
  const date = fmt.day(a.meta.now, tz);
  const seal = sealState(a);

  const guardrails = new Map(repos.flatMap((r) => r.projectLabels.map((l) => [l, r.has] as const)));
  const used = a.private.config.filter((c) => c.used);
  const models: Record<string, number> = {};
  for (const [id, n] of Object.entries(a.private.models)) { const k = modelExportId(id); models[k] = (models[k] ?? 0) + n; }
  const f: RangeModel = {
    languages: bars(a.stack.languages, (k) => LANG_LABEL[k]), toolchains: bars(a.stack.toolchains, (k) => LANG_LABEL[k]), techCategories: bars(a.stack.techCategories, (k) => TECH_LABEL[k]),
    tools: a.exposure.tools.map((t) => ({ tool: t.tool, window: t.window, sessions: t.sessions, prompts: t.prompts, actions: t.actions, span: t.from === undefined || t.to === undefined ? "" : fmt.span(t.from, t.to, tz) })),
    projects: a.projects.slice(0, MAX_PROJECTS).map((p) => ({ name: names.projects[p.label]!, label: p.label, sessions: p.sessions, activeWeeks: p.activeWeeks, tools: p.tools, inRepo: p.inRepo, guardrails: guardrails.get(p.label) ?? null })),
    moreProjects: Math.max(0, a.projects.length - MAX_PROJECTS),
    setup: (Object.keys(KIND_LABEL) as ConfigEv["kind"][]).flatMap((kind) => {
      const k = a.config.byKind[kind];
      return k === undefined ? [] : [{ kind: KIND_LABEL[kind]!, ...k, names: [...new Set(used.filter((c) => c.kind === kind).map((c) => names.config[c.key]!))].slice(0, MAX_NAMES) }];
    }),
    models: bars(models, (k) => k, MAX_MODELS),
    risk: (["permission", "approval", "sandbox"] as const).map((kind) => ({ kind, items: bars(a.risk[kind], (k) => k) })).filter((r) => r.items.length > 0),
    hooksDisabled: a.config.hooksDisabled, memoryFiles: a.config.memoryFiles,
  };

  const parts = a.private.dayParts;
  const verdicts = (v: string): number => x.e.rows.filter((r) => r.verdict === v).length;
  const statuses = new Map(a.coverage.rows.flatMap((r) => r.sources.map((s) => [s.source, s.status] as const)));
  const payload = (JSON.parse(bundle.json) as { payload: Record<string, unknown> }).payload;
  const ref = loadReference(a.meta.reference);
  const dimensionOf = new Map(a.dimensions.flatMap((d) => d.components.map((c) => [c.id, d.id] as const)));
  return {
    meta: { reportNo: no, date, dateIso: localDay(a.meta.now, tz), version: VERSION, core: a.meta.core, reference: a.meta.reference, anonymized: o.anonymize, ...(name === undefined ? {} : { name }),
      timeZone: tz, bootstrap: a.meta.bootstrap, seed: a.meta.seed, repoSignals: a.meta.repoSignals, footerLeft: `${name ?? "AI Practice Report"} · No. ${no}` },
    seal: { ...seal, score: a.overall.score, interval: a.overall.interval, coverage: `${a.overall.coverage} dimensions`, ringText: `AI practice report · No. ${no} · ${date}` },
    roles: [...a.personas], verdict: verdict(a), evidence: evidenceOf(a), coverage: coverageOf(a), ledger: ledgerOf(a), notes: notesOf(a),
    thenNowLine: x.e.status === "ok" ? `${verdicts("better")} better · ${verdicts("same")} same · ${verdicts("worse")} worse` : null,
    upgrades: pickUpgrades(a, repos),
    exhibits: { a: x.a, b: x.b, c: roundAll(x.c), d: x.d, dayParts: sum(Object.values(parts)) === 0 ? null : { ...parts }, e: { ...x.e, rows: x.e.rows.map(roundAll) }, f },
    health: {
      band: a.forensics.band, text: HEALTH_TEXT[a.forensics.band], limits: HEALTH_LIMITS,
      serverBacked: a.forensics.serverBacked === null ? null : `${fmt.share(a.forensics.serverBacked)} of your typed turns come from tools whose server-issued ids checked out (shown, never scored)`,
      anchorable: [...a.forensics.anchorable], notAnchorable: [...a.forensics.notAnchorable],
      checks: a.forensics.checks.map((c) => ({ id: c.id, label: CHECK_LABEL[c.id], status: c.status, reason: c.reason === undefined ? "" : REASON_TEXT[c.reason], ...(c.askAbout === undefined ? {} : { askAbout: c.askAbout }), tools: [...c.tools] })),
      coverage: a.coverage.rows.map((r) => ({ tool: r.tool, window: r.window, sources: r.sources, span: r.from === undefined || r.to === undefined ? "" : fmt.span(r.from, r.to, tz), sessions: r.sessions, prompts: r.prompts, formatChanged: r.formatChanged })),
      warnings: a.coverage.rows.flatMap((r) => r.sources.filter((s) => s.status === "drift").map((s) => s.source)), repoSignals: REPO_SIGNALS_TEXT[a.meta.repoSignals], exclusions: { ...a.exclusions },
    },
    share: {
      card: shareCardModel(a, name === undefined ? {} : { name }), fields: [...o.cardFields], available: CARD_FIELDS.filter((k) => k !== "name" || name !== undefined), stem: o.outputs.stem,
      export: { ...bundle, ...(o.outputs.export === undefined ? {} : { written: o.outputs.export }), sections: Object.keys(payload).map((key) => ({ key, ...(Array.isArray(payload[key]) ? { count: payload[key].length } : {}) })) },
    },
    method: {
      sources: registry.map((p) => ({ tool: p.tool, source: p.id, status: statuses.get(p.id) ?? "not read", reads: [...p.describe.reads], neverReads: [...p.describe.neverReads] })),
      windows: { detail: "The detail window is what tools keep in full: transcripts and rollouts, usually the last weeks. Every score is read from it.",
        lifetime: "The lifetime window is what tools keep for months: prompt histories and indexes, with counts and dates only. The two are shown side by side and never added up." },
      reference: Object.entries(ref.components).map(([id, e]) => ({ id, label: COMPONENT[id]!.label, dimension: dimensionOf.get(id)!, transform: e.transform, p50: fmt.decimal(e.p50, 4), p90: fmt.decimal(e.p90, 4), rationale: e.rationale })),
      formulas: LEDGER_GROUPS.flatMap((g) => g.dims).map((dimension) => ({ dimension, ...FORMULA[dimension] })), scoring: METHOD_SCORING, limits: METHOD_LIMITS, privacy: PRIVACY_STATEMENT, neverOpened: NEVER_OPENED,
      build: { version: VERSION, core: a.meta.core, reference: a.meta.reference, bootstrap: a.meta.bootstrap, seed: a.meta.seed, timeZone: tz }, fonts: fontLicenses(),
    },
  };
}
