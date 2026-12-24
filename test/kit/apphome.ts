import path from "node:path";
import { main } from "../../app/main";
import type { RunDeps } from "../../app/run";
import { CcTranscript, ccSid, fixtureStart, slug } from "../fixtures/claude-code";
import { isolateGitHome, makeRepo } from "../fixtures/repos";
import { buildAll } from "./allsources";
import { CANARY } from "./canary";
import { fakeHome, type FakeHome } from "./home";

const DAY = 86_400_000;

/**
 * A home for the whole app: every source's fixtures with their canaries, and two git repos with sessions in them. The
 * first repo's folder, a file name, a commit message, its author and its instruction file carry canaries too.
 */
export function appHome(): { h: FakeHome; cleanup(): void } {
  const h = fakeHome();
  const restore = isolateGitHome(path.join(h.root, "git-home"));
  buildAll(h);
  const files = { "CLAUDE.md": `Run \`npm test\` before every commit. ${CANARY.prompt}\n`, ".github/workflows/ci.yml": "on: [push]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm test\n" };
  for (const [i, name] of [CANARY.project, "plain-repo"].entries()) {
    const secret = i === 0;
    const root = makeRepo(path.join(h.env.home, "code", name), [
      { files: { ...files, "src/index.ts": "export const one = 1;\n", ...(secret ? { [`src/${CANARY.project}.ts`]: `${CANARY.code}\n` } : {}) }, message: "init", at: Date.now() - 5 * DAY },
      { files: { "src/index.ts": "export const one = 2;\n" }, message: secret ? `fix: ${CANARY.prompt} for ${CANARY.email}` : "fix: the importer", at: Date.now() - 2 * DAY },
    ], secret ? { email: CANARY.email } : {});
    const sid = ccSid(`APP${i}`);
    const cc = new CcTranscript(sid, { cwd: root, start: fixtureStart(2 + i) }).prompt(`Fix the importer. ${CANARY.prompt}`)
      .tool(`toolu_APP${i}_e`, "Edit", { file_path: path.join(root, "src", "index.ts"), old_string: "1", new_string: "2" }, { content: "ok" })
      .tool(`toolu_APP${i}_t`, "Bash", { command: "npm test" }, { content: "ok" });
    h.writeJsonl(`.claude/projects/${slug(root)}/${sid}.jsonl`, cc.records);
  }
  return { h, cleanup: () => { restore(); h.cleanup(); } };
}

export interface Ran { code: number; out: string; err: string; opened: string[] }
/** The command, run in this process on a fake home. */
export async function runApp(h: FakeHome, argv: string[], over: Partial<RunDeps> = {}): Promise<Ran> {
  const r: Ran = { code: -1, out: "", err: "", opened: [] };
  r.code = await main(argv, { env: h.env, stdout: (s) => { r.out += s; }, stderr: (s) => { r.err += s; }, isTTY: false, open: (p) => { r.opened.push(p); }, now: Date.now, ...over });
  return r;
}
