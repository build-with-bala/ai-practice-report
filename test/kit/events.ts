import type { ConfigEv, CoverageEv, PromptEv, PromptFeatures, SessionEv, ToolEv } from "../../core/model/events";
import type { ToolId } from "../../core/model/ids";

/** Small event builders for hand-built stores. Claude Code unless told otherwise; sources follow the tool. */
export const SOURCE: Partial<Record<ToolId, string>> = { "claude-code": "claude-code.transcripts", codex: "codex.rollouts" };
const sourceOf = (tool: ToolId): string => SOURCE[tool] ?? `${tool}.sessions`;
export const FEATURES: PromptFeatures = { words: 6, lenBucket: 1, hasContext: false, fileRefs: 0, listLines: 0, constraintTerms: 0, isTaskStart: false, techCats: {} };

export function session(id: string, start: number, end: number, over: Partial<SessionEv> = {}): SessionEv {
  const tool = over.tool ?? "claude-code";
  return { k: "session", tool, source: sourceOf(tool), id, window: "detail", origin: "human", start, end, models: [], ...over };
}
let hashes = 0;
export function prompt(sessionId: string | undefined, ts: number, over: Partial<Omit<PromptEv, "features">> & { features?: Partial<PromptFeatures> } = {}): PromptEv {
  const tool = over.tool ?? "claude-code";
  const { features, ...rest } = over;
  return { k: "prompt", tool, source: sourceOf(tool), ts, window: "detail", origin: "human", intent: "spec", textHash: `h${++hashes}`,
    features: { ...FEATURES, ...features }, ...(sessionId === undefined ? {} : { sessionId }), ...rest };
}
export function action(sessionId: string, ts: number, over: Partial<ToolEv> = {}): ToolEv {
  const tool = over.tool ?? "claude-code";
  return { k: "tool", tool, source: sourceOf(tool), ts, sessionId, name: "Read", category: "read", ...over };
}
export function coverage(tool: ToolId, over: Partial<CoverageEv> = {}): CoverageEv {
  return { k: "coverage", tool, source: sourceOf(tool), window: "detail", status: "ok", beta: false, files: 1, bytes: 1, records: 1, skipped: {}, unknownTypes: {}, versions: [], ...over };
}
export function config(kind: ConfigEv["kind"], name: string, over: Partial<ConfigEv> = {}): ConfigEv {
  return { k: "config", tool: "claude-code", source: "claude-code.config", kind, name, provenance: "authored", ...over };
}
