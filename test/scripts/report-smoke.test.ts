import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import path from "node:path";
import { appHome } from "../kit/apphome";
import { expectNoCanaries } from "../kit/canary";

test("the report smoke: every check passes on a synthetic home, and it prints nothing but keys and numbers", async () => {
  const { h, cleanup } = appHome();
  try {
    const home = h.env.home;
    const env: Record<string, string | undefined> = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: path.join(home, "AppData", "Roaming"), LOCALAPPDATA: path.join(home, "AppData", "Local"),
      XDG_CONFIG_HOME: h.env.xdgConfig, XDG_DATA_HOME: h.env.xdgData, XDG_STATE_HOME: h.env.xdgState, TMPDIR: h.env.tmp, TEMP: h.env.tmp, TMP: h.env.tmp };
    delete env.CLAUDE_CONFIG_DIR;
    delete env.CODEX_HOME;
    const p = Bun.spawn([process.execPath, path.join(import.meta.dir, "..", "..", "scripts", "report-smoke.ts")], { env, stdout: "pipe", stderr: "pipe", timeout: 100_000 });
    const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
    expect([code, err, out.match(/^.*FAIL$/gm)]).toEqual([0, "", null]);
    const lines = out.trimEnd().split("\n");
    expect(lines).toHaveLength(15);
    for (const l of lines) expect(l).toMatch(/^[a-z0-9-]+=(?:PASS|FAIL|\d+(?:\.\d+)?)$/);
    expectNoCanaries(out + err);
    expect(out + err).not.toContain(h.root);
    expect(readdirSync(h.env.tmp).filter((f) => /^(?:ai-practice-smoke|aipr)-/.test(f))).toEqual([]);
  } finally { cleanup(); }
}, 120_000);
