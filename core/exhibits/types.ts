import type { Exposure, Feature } from "../analysis/exposure";
import type { ChildType } from "../analysis/tiers";
import type { RepoSignals } from "../git/types";
import type { Origin, ToolId } from "../model/ids";

/*
 * What the report's exhibits show beyond `Analysis`: numbers, enums, ISO weeks and months, pre-binned. No free text, no
 * id, no name; a loupe's times are relative, so it never says which day it shows.
 */

export type ExhibitId = "a" | "b" | "c" | "d" | "e" | "f";
/** Bin indexes, inclusive. */
export interface Span { from: number; to: number }
/** Flat `[from, to, from, to, …]` bin indexes, inclusive: keeps the largest payload within its budget. */
export type Spans = number[];

/**
 * One session's lane in a day. `prompts`: the bins with a prompt the person typed; `work`: runs of bins with an action
 * of the session or a descendant; `waiting`: from the end of a run to the next typed prompt, when shorter than the task
 * gap; `children`: the descendants active that day, first come first (`moreChildren` counts the rest).
 */
export interface LoupeLane { tool: ToolId; origin: Origin; prompts: number[]; work: Spans; waiting: Spans;
  children: Array<Span & { type: ChildType; background: boolean }>; moreChildren: number }
/**
 * One day under the loupe. `spanMs`: its first event to its last. `stats` and `n` read every session of the day, drawn or
 * not: `peakConcurrency`, the most sessions working in one bin; `medianUnattendedMs`, the median length of the runs no
 * prompt interrupts after their first bin (the prompt that sets a run off stands in its first bin); `busyShare2`, the
 * share of working bins in which at least 2 sessions work. The last two are null with no such run or no work.
 */
export interface DayLoupe { kind: "typical" | "peak"; spanMs: number; binMs: number; bins: number; lanes: LoupeLane[]; moreLanes: number;
  stats: { peakConcurrency: number; medianUnattendedMs: number | null; busyShare2: number | null };
  n: { sessions: number; actions: number; prompts: number } }

/**
 * Siblings of one kind of subagent, or one workflow run (`count` 1, its agents as `children`). `actions`: of its members
 * and everything under them; `background`: its members that ran in the background; `more`: groups under it not shown.
 */
export interface DelegationGroup { type: ChildType | "workflow"; count: number; actions: number; background: number; children: DelegationGroup[]; more: number }
export interface DelegationExhibit { root: { tool: ToolId; actions: number; groups: DelegationGroup[]; more: number } | null;
  byType: Partial<Record<ChildType, number>>; sessionsWithChildren: number; n: number }

export interface VerificationExhibit { editTurns: number; checked: number | null; failing: number; closed: number | null;
  medianFixCycles: number | null; guardrails: number | null; landed: number | null; reworked: number | null; prsPerWeek: number | null;
  /** Among the edit turns that count as not checked, the share that ran a command the classifier does not know. */
  uncheckedCommands: number | null; repoSignals: RepoSignals["status"] }

/** Active days per ISO week: `null` = not retained (the week ends before the tool's data begins). */
export interface HabitExhibit { weeks: string[]; all: number[]; tools: Array<{ tool: ToolId; days: Array<number | null> }>; moreTools: number;
  features: Array<{ feature: Feature; week: string }>; detailFrom?: string; arcs: Exposure["arcs"] }

export interface ThenNowRow { id: "active-days" | "tools" | "briefs" | "corrections" | "practices"; then: number | null; now: number | null;
  nThen: number; nNow: number; better: "higher" | "lower"; verdict: "better" | "worse" | "same" | "n/a" }
export interface ThenNow { status: "ok" | "insufficient"; spanDays: number; needs: 180; then?: { from: string; to: string };
  now?: { from: string; to: string }; rows: ThenNowRow[] }

export interface Exhibits { a: DayLoupe[]; b: DelegationExhibit; c: VerificationExhibit; d: HabitExhibit; e: ThenNow }
/** In memory only, never exported: the repos with a top-level session in the report. */
export interface ExhibitsLocal { activeRepoKeys: string[] }

export const LOUPE_MAX_BINS = 600;
export const LOUPE_MAX_LANES = 12;
export const LOUPE_MAX_CHILDREN = 24;
/** Groups shown per level… */
export const DELEGATION_MAX_GROUPS = 8;
/** …and in the whole tree, breadth first. */
export const DELEGATION_MAX_TOTAL = 48;
export const DELEGATION_MAX_DEPTH = 3;
export const HABIT_MAX_TOOLS = 8;
export const THEN_NOW_NEEDS_DAYS = 180;
