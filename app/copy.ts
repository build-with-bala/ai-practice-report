import type { Band, CheckId, DimensionId, Forensics, Reason } from "../core/index";
import type { ExhibitId } from "../core/exhibits/types";
import type { FunnelLabels } from "../core/viz/funnel";
import type { ThenNowRow } from "../core/exhibits/types";

/*
 * Every sentence the report and the command line say. Only characters the embedded fonts cover (a test checks): words
 * stand for math symbols, and marks are icons.
 */

/** What the tool does with the person's data, exactly as the help, `--explain` and the report state it. */
export const PRIVACY_STATEMENT: readonly string[] = Object.freeze([
  "ai-practice reads your local agent history files, which contain your prompts, replies and code, in memory to count things.",
  "It keeps none of the text, never opens credential files, and makes no network requests.",
  "Mixed files such as ~/.claude.json are parsed in memory and only allowlisted fields are kept.",
  "In the git repositories your sessions ran in, it reads commit metadata and a short list of config files (see --explain), never source files; --no-repo-signals turns this off.",
  "Your report stays on this machine and shows the real names of your projects and of your own skills, commands and MCP servers; --anonymize replaces them with labels.",
  "Nothing is shared: a share card or an employer export is written only when you ask for one, and the report's Share section shows every field of the card and every byte of the export.",
]);

export const DIMENSION_LABEL: Readonly<Record<DimensionId, string>> = {
  leverage: "Leverage", orchestration: "Orchestration", steering: "Steering", verification: "Verification", delivery: "Delivery", context: "Context", judgment: "Judgment",
};
export const LEDGER_GROUPS: ReadonlyArray<{ label: string; dims: readonly DimensionId[] }> = [
  { label: "Working with agents", dims: ["leverage", "orchestration", "steering"] },
  { label: "Quality", dims: ["verification", "delivery"] },
  { label: "Setup & judgment", dims: ["context", "judgment"] },
];

/** How a component's raw value prints (`componentValue`). */
export type ValueUnit = "share" | "rate" | "count" | "rho" | "tokens" | "log2" | "of3" | "of5";
/**
 * One scored component: its ledger label, how its value prints, the exhibit it cites, and its upgrade. In `evidence`,
 * `{v}` is the value, `{inv}` the rest of a share, `{n}` its sample and `{apt}` the actions per typed turn.
 */
export interface ComponentCopy { label: string; unit: ValueUnit; cites: ExhibitId; title: string; evidence: string; why: string; steps: readonly string[] }
export const COMPONENT: Readonly<Record<string, ComponentCopy>> = {
  "lev.sticky": { label: "Sticky work per turn", unit: "log2", cites: "a", title: "Let each prompt carry more work",
    evidence: "about {apt} actions per typed turn (n={n} turns)",
    why: "Long runs you do not have to undo are where agents save the most time.",
    steps: ["Front-load the brief: the goal, the constraints, the files involved and how to check the result."] },
  "lev.run": { label: "Longest successful runs", unit: "count", cites: "a", title: "Plan for longer unattended runs",
    evidence: "your longest successful runs reach {v} actions (90th percentile)",
    why: "Long runs pay off when they need no rescue.",
    steps: ["Give the agent a definition of done it can test, then let it run; step in at the first wrong turn."] },
  "orc.parallel": { label: "Parallel sessions", unit: "share", cites: "a", title: "Run a second agent while the first works",
    evidence: "{v} of your active ten-minute windows had two sessions working",
    why: "Parallel sessions turn waiting time into output.",
    steps: ["Start a second session in another worktree for an independent task."] },
  "orc.fanout": { label: "Subagents per episode", unit: "rate", cites: "b", title: "Delegate the searching",
    evidence: "{v} finished subagents per episode",
    why: "Subagents keep the main context clean and run in parallel.",
    steps: ["Ask for an explore subagent for codebase searches and a review subagent before you accept a change."] },
  "orc.headless": { label: "Scripted runs per week", unit: "rate", cites: "a", title: "Script the runs you repeat",
    evidence: "{v} scripted runs per active week",
    why: "A headless run turns a routine chore into one command.",
    steps: ["Pick one weekly chore and run it from a script with claude -p or codex exec."] },
  "orc.background": { label: "Background share", unit: "share", cites: "b", title: "Send long tasks to the background",
    evidence: "{v} of child runs ran in the background",
    why: "Background agents let you keep steering while long work runs.",
    steps: ["Run long subagent tasks in the background and keep working with the main agent."] },
  "ver.vae": { label: "Checked after the last edit", unit: "share", cites: "c", title: "Close the loop after edits",
    evidence: "{inv} of edit work had no passing check after the last edit (n={n} edit turns)",
    why: "Agents report success confidently; a check after the last edit is what makes \"done\" true.",
    steps: ["Add a hook that runs your tests after edits, or name the test command in CLAUDE.md or AGENTS.md."] },
  "ver.closure": { label: "Failing checks closed", unit: "share", cites: "c", title: "Finish on green",
    evidence: "{inv} of failing checks were still failing when the episode ended",
    why: "A red check left behind is work you redo later.",
    steps: ["Ask the agent to fix, re-run and report the final result before it stops."] },
  "ver.guardrails": { label: "Guardrails per repo", unit: "of3", cites: "c", title: "Put a guardrail in each active repo",
    evidence: "your active repos have {v} guardrails on average",
    why: "Hooks, CI and instructions that name your checks make verification automatic.",
    steps: ["In each repo listed, add a check-running hook, a CI or pre-commit check, or the test command in the instruction file."] },
  "ste.correction": { label: "Briefs needing correction", unit: "share", cites: "e", title: "Brief so you rarely need to correct",
    evidence: "{v} of your task briefs were followed by a correction",
    why: "Most corrections come from a constraint the brief left out.",
    steps: ["Put the constraint you most often correct for into the first message or the instruction file."] },
  "ste.interrupts": { label: "Early, substantive interrupts", unit: "share", cites: "a", title: "Interrupt early, with a new direction",
    evidence: "{v} of your interrupts were early, substantive redirects",
    why: "An early redirect saves the run; a late one throws it away.",
    steps: ["Stop a run that starts wrong within its first few actions, and say what to do instead."] },
  "ctx.instructions": { label: "Maintained instruction files", unit: "share", cites: "f", title: "Keep an instruction file in each active repo",
    evidence: "{v} of your active repos keep a maintained instruction file",
    why: "Instructions are context your agent gets on every task.",
    steps: ["Add or update CLAUDE.md or AGENTS.md in the repos listed: build, test and lint commands, conventions, what not to touch."] },
  "ctx.artifacts": { label: "Artifacts in use", unit: "count", cites: "f", title: "Turn repeated prompts into skills",
    evidence: "{v} provenance-weighted skills, commands, agents, plugins and MCP servers in use",
    why: "Your own skills capture what you would otherwise retype.",
    steps: ["Write one skill or command for the instruction you repeat most, and use it this week."] },
  "ctx.hygiene": { label: "Deliberate resets", unit: "share", cites: "a", title: "Start fresh at task boundaries",
    evidence: "{v} of your compactions and episode starts were deliberate",
    why: "A clean context keeps the last task's details from steering the next.",
    steps: ["Clear, or start a new session, when you switch tasks; compact deliberately before long runs."] },
  "ctx.briefs": { label: "Brief structure", unit: "of5", cites: "e", title: "Give the first message structure",
    evidence: "your task briefs meet {v} on average",
    why: "Context, file references, steps, constraints and enough detail make the first run land.",
    steps: ["Use a short template: goal, files, constraints, how to check."] },
  "jud.switches": { label: "Deliberate switches per week", unit: "rate", cites: "f", title: "Match the model to the task",
    evidence: "{v} deliberate model or effort switches per active week",
    why: "The right tier saves cost on small tasks and quality on hard ones.",
    steps: ["Use a small model or low effort for lookups and renames; switch up for design and debugging."] },
  "jud.rho": { label: "Tier matches task size", unit: "rho", cites: "f", title: "Use the big model for the big tasks",
    evidence: "model tier and task size correlate at rho {v}",
    why: "When tier tracks task size, you pay for capability where it matters.",
    steps: ["Raise the model or effort before a large task, and drop it again for the follow-ups."] },
  "jud.cost": { label: "Tokens per landed change", unit: "tokens", cites: "f", title: "Spend fewer tokens per landed change",
    evidence: "{v} fresh tokens per landed commit or PR",
    why: "Tokens that never land are rework or exploration you can trim.",
    steps: ["Clear between tasks, delegate searches, and commit when a check passes."] },
  "del.landed": { label: "Landed within a day", unit: "share", cites: "c", title: "Land the work",
    evidence: "{v} of edit episodes reached a commit or PR within a day",
    why: "Work that lands is work you can build on.",
    steps: ["End each task with a commit once the checks pass."] },
  "del.rework": { label: "Reworked within 72 h", unit: "share", cites: "c", title: "Check before you commit",
    evidence: "{v} of commits were reverted or fixed up within 72 h",
    why: "Rework within days usually means a check that did not run.",
    steps: ["Run the full test suite and review the diff before you commit agent work."] },
  "del.prs": { label: "PRs per week", unit: "rate", cites: "c", title: "Open PRs for agent work",
    evidence: "{v} PRs per active week",
    why: "A PR gives agent work a review step and a record.",
    steps: ["Ask the agent to open a PR at the end of each finished task."] },
};

/** What a strong dimension reads as, in the verdict. */
export const VERDICT_PHRASE: Readonly<Record<DimensionId, string>> = {
  leverage: "you get long runs of useful agent work from each prompt",
  orchestration: "you run several agents at once",
  verification: "you check agent edits with tests and builds",
  steering: "you steer early and rarely need to correct",
  context: "you keep your agents briefed with maintained instructions and your own tools",
  judgment: "you match the model to the size of the task",
  delivery: "your agent work lands as commits and PRs",
};
export const VERDICT_NONE = "Not enough evidence yet for a reading: the exhibits below show what was measured.";
export const VERDICT_FORMING = "Your practice is still taking shape: the upgrades below are where the evidence points.";

export const BAND_LABEL: Readonly<Record<Band, string>> = {
  exceptional: "Exceptional", strong: "Strong", developing: "Developing", limited: "Limited", insufficient: "Insufficient evidence",
};
export const HEALTH_TEXT: Readonly<Record<Forensics["band"], string>> = {
  consistent: "Consistent: every check that could run passed.",
  "consistent-with-notes": "Consistent, with notes: nothing failed; the notes below are worth a look.",
  inconsistent: "Inconsistent: at least one check failed. That happens when times or files were changed, or when a clock was wrong for a while.",
  unverifiable: "Unverifiable: nothing in this history could be checked against the tools' own records. That is neutral, not a problem.",
};
/** What the integrity checks cannot see, said wherever their verdict is explained. */
export const HEALTH_LIMITS = "These checks make a false history harder, not impossible: one whose times were all moved together can still pass.";
export const CHECK_LABEL: Readonly<Record<CheckId, string>> = {
  C1: "Message ids follow time", C2: "Id order matches time order", C3: "History matches transcripts", C4: "One account", C5: "File times",
  C6: "Every Codex rollout is indexed", C7: "Rollout ids match file names", C8: "Usage-limit readings move forward", C9: "Models and versions existed then",
  C10: "Where prompts came from", "soft:rhythm": "Prompt rhythm", "soft:repeated-long": "Repeated long prompts", "soft:recent-burst": "Recent burst of activity",
  "soft:unclosed-tools": "Tool calls without results", "soft:new-config": "Recently added setup", "soft:no-server-pass": "Checked against server records",
  "soft:missing-ids": "Turns without server ids",
};
/** What each reason code of a check says. */
export const REASON_TEXT: Readonly<Record<Reason, string>> = {
  ok: "Nothing unusual.",
  "ok-history-only": "The transcripts match the prompt history; there were no usage statistics to compare.",
  "ok-stats-only": "The transcripts match the usage statistics; there was no prompt history to compare.",
  "no-data": "There was nothing here for this check to read.",
  "too-few": "Too few records for this check.",
  "unknown-marker": "The ids do not start the way the service's ids do, so they could not be read.",
  "scheme-changed": "The ids do not follow one line in time, so they could not be compared with it.",
  degenerate: "The ids do not grow with their recorded times, so they could not be compared with them.",
  "off-time": "Some ids do not match their recorded times.",
  "malformed-ids": "Some ids do not have the form the service issues.",
  "out-of-order": "The order of the ids differs from the order of their times.",
  "foreign-ids": "Some ids come from another provider or a gateway and could not be checked.",
  "history-mismatch": "Many transcript prompts are missing from the prompt history.",
  "missing-stats-days": "Some days in the transcripts are missing from the usage statistics.",
  "no-match": "No session names the account signed in now.",
  "several-accounts": "The sessions name several accounts.",
  "file-times": "Some files were last changed before the last event they hold.",
  "restore-cluster": "Most files were created on one day, as after a restore or a copy.",
  "changed-after-write": "Some files changed after their last write, as when they are moved or archived.",
  "no-thread-index": "Codex's thread index was not found.",
  "no-rollouts": "No Codex rollouts were found.",
  "before-index": "The rollouts are older than the thread index.",
  "missing-thread-rows": "Some Codex rollouts have no entry in the thread index.",
  "uuid-after-name": "Some rollout ids were made later than their file names say.",
  "time-zone-change": "The file names moved by a whole time zone, as when travelling or with daylight saving.",
  "ledger-contradictions": "Some usage-limit readings go down within one window.",
  "before-release": "A model or version was used shortly before its release date.",
  "long-before-release": "Models or versions were used long before their release dates.",
  "classify-only": "This check only counts where prompts came from.",
  "regular-rhythm": "The gaps between prompts are unusually even.",
  "repeated-long": "Some long prompts appear many times.",
  "recent-burst": "Most of the activity is from the last two weeks.",
  "unclosed-tools": "Many tool calls have no result.",
  "new-config": "Most of the setup was added in the last week.",
  "no-server-pass": "What was checked rests on this machine's own records alone.",
  "missing-ids": "Many turns carry no server-issued id.",
};

export const FUNNEL_LABELS: FunnelLabels = {
  edits: "Edit turns", checked: "Checked after the last edit", unchecked: "Not checked", unrecognised: "of those, ran a command not known as a check",
  failing: "Failing checks", closed: "Passed again in the episode", still: "Still failing at the end", cycles: "Fix attempts, median",
  guardrails: "Guardrails per active repo", landed: "Landed within a day", reworked: "Reworked within 72 h", prs: "PRs per active week", notMeasured: "not measured",
};
export const THEN_NOW_LABEL: Readonly<Record<ThenNowRow["id"], string>> = {
  "active-days": "Active days a week", tools: "Tools in use", briefs: "Structured briefs", corrections: "Prompts that correct", practices: "Practices tried",
};
