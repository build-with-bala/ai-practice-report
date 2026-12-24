import { registry, VERSION, type ToolId } from "../core/index";
import { parseArgs } from "./args";
import { helpText } from "./copy";
import { errorCode, run, type RunDeps } from "./run";

const TOOLS: readonly ToolId[] = [...new Set(registry.map((p) => p.tool))];

/** The command: its arguments, then one run. Exit codes: 0 done, 1 failed, 2 wrong usage. */
export async function main(argv: readonly string[], d: RunDeps): Promise<number> {
  const parsed = parseArgs(argv, { tools: TOOLS, now: d.now() });
  switch (parsed.kind) {
    case "help": d.stdout(helpText(TOOLS)); return 0;
    case "version": d.stdout(`${VERSION}\n`); return 0;
    case "error": d.stderr(`error: ${parsed.message}\nRun ai-practice --help for options.\n`); return 2;
    case "run":
      try {
        return await run(parsed.options, d);
      } catch (e) {
        d.stderr(`error: the report could not be made (${errorCode(e)})\n`); // the class only: a message can hold a path
        return 1;
      }
  }
}
