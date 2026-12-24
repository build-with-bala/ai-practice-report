// Opens every report of a folder in a real browser, in both themes and two widths, checks how it behaves, and keeps
// screenshots, a PDF and summary.json for a person to look at. Playwright comes from an install outside the repository:
//   bun scripts/visual-qa.ts --playwright <playwright package folder> --in <reports> --out <folder> [--channel chrome]
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export interface QaResult { report: string; theme: "dark" | "light"; width: 1440 | 390; png: string; checks: Record<string, boolean | number> }

/* The parts of Playwright used here: the package is not a dependency, so its types are not either. */
interface Page {
  on(e: string, f: (x: never) => void): void; route(p: string, f: (r: { request(): { url(): string }; abort(): Promise<void>; continue(): Promise<void> }) => unknown): Promise<void>;
  goto(u: string): Promise<unknown>; evaluate<T>(f: string): Promise<T>; screenshot(o: object): Promise<unknown>; pdf(o: object): Promise<Uint8Array>;
  click(s: string): Promise<void>; focus(s: string): Promise<void>; keyboard: { press(k: string): Promise<void> }; addInitScript(s: string): Promise<void>;
  waitForEvent(e: "download"): Promise<{ path(): Promise<string>; suggestedFilename(): string }>;
}
interface Browser { newContext(o: object): Promise<{ newPage(): Promise<Page>; close(): Promise<void> }>; close(): Promise<void> }

const arg = (name: string): string | undefined => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? undefined : process.argv[i + 1]; };
const FAMILIES = ["Archivo Variable", "JetBrains Mono Variable", "Newsreader Variable"];

async function check(p: Page, file: string, width: number, png: string): Promise<Record<string, boolean | number>> {
  const errors: string[] = [];
  let requests = 0;
  p.on("console", ((m: { type(): string; text(): string }) => { if (m.type() === "error") errors.push(m.text()); }) as never);
  p.on("pageerror", ((e: Error) => { errors.push(String(e)); }) as never);
  await p.addInitScript('window.__csp = 0; document.addEventListener("securitypolicyviolation", function () { window.__csp++; });');
  const own = pathToFileURL(file).href;
  await p.route("**/*", (r) => { const u = r.request().url(); if (u === own || /^(?:data|about):/.test(u)) return r.continue(); requests++; return r.abort(); });
  await p.goto(own);
  await p.evaluate("document.fonts.ready.then(function () {})");
  await p.screenshot({ path: png, fullPage: true });
  const checks: Record<string, boolean | number> = {
    fonts: await p.evaluate<boolean>(`${JSON.stringify(FAMILIES)}.every(function (f) { return document.fonts.check('16px "' + f + '"'); })`),
    fits: await p.evaluate<boolean>("document.documentElement.scrollWidth <= innerWidth"),
    elements: await p.evaluate<number>('document.querySelectorAll("*").length'),
  };
  // the theme button
  const theme = "document.documentElement.getAttribute('data-theme')";
  const before = await p.evaluate<string>("matchMedia('(prefers-color-scheme: light)').matches ? 'paper' : 'ink'");
  await p.click("[data-kit-theme]");
  checks["theme-flips"] = (await p.evaluate<string>(theme)) === (before === "paper" ? "ink" : "paper");
  await p.click("[data-kit-theme]");
  // a cite: Enter pins it and brings its exhibit into view, a second press releases it
  const cite = "#upgrades button[data-cite], .rp-then button[data-cite]";
  if (await p.evaluate<boolean>(`!!document.querySelector(${JSON.stringify(cite)})`)) {
    await p.focus(cite);
    await p.keyboard.press("Enter");
    checks["cite-pins"] = await p.evaluate<boolean>('(function () { var c = document.querySelector("button[data-cite][aria-pressed=true]"), t = c && document.getElementById(c.getAttribute("data-cite")); if (!t) return false; var y = t.getBoundingClientRect().top; return t.classList.contains("is-cited") && y >= -2 && y < innerHeight; })()');
    await p.keyboard.press("Enter");
    checks["cite-releases"] = await p.evaluate<boolean>('!document.querySelector(".is-cited, button[data-cite][aria-pressed=true]")');
  }
  // printing opens what is closed, uses paper, and puts everything back
  const state = "JSON.stringify([document.querySelectorAll('details[open]').length, document.documentElement.getAttribute('data-theme')])";
  const was = await p.evaluate<string>(state);
  await p.evaluate("void window.dispatchEvent(new Event('beforeprint'))");
  checks["print-opens"] = await p.evaluate<boolean>("document.querySelectorAll('details:not([open]):not([data-print=skip])').length === 0 && document.documentElement.getAttribute('data-theme') === 'paper'");
  await p.evaluate("void window.dispatchEvent(new Event('afterprint'))");
  checks["print-restores"] = (await p.evaluate<string>(state)) === was;
  if (width === 1440) {
    // the share card: a field turned off is in neither download
    await p.click('[data-card-field="roles"]');
    for (const [kind, magic] of [["svg", "<svg"], ["png", "\u0089PNG"]] as const) {
      const [d] = await Promise.all([p.waitForEvent("download"), p.click(`[data-card-save="${kind}"]`)]);
      const bytes = readFileSync(await d.path()).toString("latin1");
      checks[`download-${kind}`] = bytes.startsWith(magic) && d.suggestedFilename().endsWith(`.share-card.${kind}`) && (kind === "png" || (!bytes.includes('data-field="roles"') && bytes.includes("@font-face") && bytes.includes("kit-hatch")));
    }
  }
  checks["csp-violations"] = await p.evaluate<number>("window.__csp");
  checks["console-errors"] = errors.length;
  checks.requests = requests;
  return checks;
}

const passes = (k: string, v: boolean | number): boolean => (typeof v === "boolean" ? v : k === "elements" ? v < 5_000 : k === "pdf-pages" ? v > 1 : v === 0);

async function main(): Promise<number> {
  const [pw, from, to] = [arg("playwright"), arg("in"), arg("out")];
  if (!pw || !from || !to) { console.error("usage: bun scripts/visual-qa.ts --playwright <dir> --in <dir> --out <dir> [--channel chrome]"); return 2; }
  const { chromium } = (await import(pathToFileURL(path.join(path.resolve(pw), "index.mjs")).href)) as { chromium: { launch(o: object): Promise<Browser> } };
  mkdirSync(to, { recursive: true });
  const channel = arg("channel");
  const browser = await chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
  const results: QaResult[] = [];
  let failed = 0;
  try {
    for (const name of readdirSync(from).filter((f) => f.endsWith(".html")).sort()) {
      const file = path.resolve(from, name);
      const report = name.replace(/\.html$/, "");
      for (const theme of ["dark", "light"] as const) {
        for (const width of [1440, 390] as const) {
          const cx = await browser.newContext({ colorScheme: theme, viewport: { width, height: 900 }, acceptDownloads: true, reducedMotion: "reduce" });
          const page = await cx.newPage();
          const png = path.join(to, `${report}-${theme}-${width}.png`);
          const checks = await check(page, file, width, png);
          if (theme === "light" && width === 1440) {
            const pdf = await page.pdf({ path: path.join(to, `${report}.pdf`), format: "A4", printBackground: true, preferCSSPageSize: true });
            checks["pdf-pages"] = Buffer.from(pdf).toString("latin1").match(/\/Type\s*\/Page\b(?!s)/g)?.length ?? 0;
          }
          await cx.close();
          results.push({ report, theme, width, png: path.basename(png), checks });
          const bad = Object.entries(checks).filter(([k, v]) => !passes(k, v)).map(([k, v]) => `${k}=${v}`);
          failed += bad.length;
          console.log(`${report} ${theme} ${width}: ${bad.length === 0 ? "PASS" : `FAIL ${bad.join(" ")}`}`);
        }
      }
    }
  } finally { await browser.close(); }
  writeFileSync(path.join(to, "summary.json"), JSON.stringify(results, null, 2));
  return failed === 0 ? 0 : 1;
}

if (import.meta.main) process.exitCode = await main();
