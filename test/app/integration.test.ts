// The report end to end: a synthetic home through the command, and a scored practice through the renderer.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderReport } from "../../app/report/render";
import { auditHtml } from "../../core/viz/audit";
import { THEMES } from "../../core/viz/tokens";
import { appHome, runApp } from "../kit/apphome";
import { reportFixture } from "../kit/report";
import { CLEAN } from "../kit/viz";

test("a home with every tool gives one offline file, in both themes and for print", async () => {
  const { h, cleanup } = appHome();
  try {
    const file = path.join(h.root, "r.html");
    expect((await runApp(h, ["--no-open", "--out", file])).code).toBe(0);
    const html = readFileSync(file, "utf8");
    for (const hex of [THEMES.ink.bg, THEMES.paper.bg, THEMES.ink.gold, THEMES.paper.gold]) expect(html).toContain(hex);
    for (const rule of ["@media print", "@page{margin:14mm", "break-before:page"]) expect(html).toContain(rule);
    expect(html).not.toContain("<link");
    const a = auditHtml(html);
    expect(a).toMatchObject(CLEAN);
    expect(a.elements).toBeLessThan(5_000);
    expect(a.bytes).toBeLessThanOrEqual(1_500_000);
    for (const tool of ["Claude Code", "Codex", "Copilot", "Cursor", "Antigravity"]) expect(html).toContain(tool);
  } finally { cleanup(); }
}, 120_000);

test("three upgrades, each citing an exhibit that is on the page", () => {
  const { model } = reportFixture("intermediate");
  const html = renderReport(model, { fonts: "none" });
  const chapter = html.slice(html.indexOf('id="upgrades"'), html.indexOf('id="exhibits"'));
  const cites = [...chapter.matchAll(/data-cite="([^"]+)"/g)].map((m) => m[1]!);
  expect(cites).toHaveLength(3);
  for (const c of cites) expect(html).toContain(`<figure class="exhibit" id="${c}"`);
});
