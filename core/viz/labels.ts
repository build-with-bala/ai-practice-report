import type { Feature } from "../analysis/exposure";
import type { ChildType } from "../analysis/tiers";
import type { ToolId, Window } from "../model/ids";

/** Domain nouns both products use. Product copy (second or third person) stays in each app. */
export const TOOL_LABEL: Readonly<Record<ToolId, string>> = {
  "claude-code": "Claude Code", codex: "Codex", copilot: "Copilot", cursor: "Cursor", antigravity: "Antigravity", "gemini-cli": "Gemini CLI",
  opencode: "OpenCode", cline: "Cline", "roo-code": "Roo Code", "kilo-code": "Kilo Code", windsurf: "Windsurf", zed: "Zed", kiro: "Kiro", warp: "Warp",
  amp: "Amp", goose: "Goose", droid: "Droid", "qwen-code": "Qwen Code", crush: "Crush", aider: "Aider", continue: "Continue", "jetbrains-ai": "JetBrains AI",
};
export const CHILD_LABEL: Readonly<Record<ChildType | "workflow", string>> = {
  explore: "Explore", plan: "Plan", review: "Review", implement: "Implement", custom: "Custom", other: "Other", workflow: "Workflow",
};
export const FEATURE_LABEL: Readonly<Record<Feature, string>> = {
  subagents: "subagents", workflows: "workflows", "background-agents": "background agents", "plan-mode": "plan mode", skills: "skills", mcp: "MCP servers",
  headless: "scripted runs", "parallel-sessions": "parallel sessions", "model-switching": "model switching", "manual-compaction": "manual compaction",
};
export const WINDOW_LABEL: Readonly<Record<Window, string>> = { detail: "DETAIL", lifetime: "LIFE" };
