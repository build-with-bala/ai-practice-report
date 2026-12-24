// Compiles the command into one executable for this machine: `bun scripts/build.ts` writes dist/ai-practice(.exe). The
// release targets are not built here.
import path from "node:path";

const ROOT = path.join(import.meta.dir, "..");

/** Builds the binary into `outDir` and returns its path. */
export async function buildHost(o: { outDir: string }): Promise<string> {
  const out = path.join(o.outDir, process.platform === "win32" ? "ai-practice.exe" : "ai-practice");
  const p = Bun.spawn([process.execPath, "build", "--compile", path.join("app", "cli.ts"), "--outfile", out], { cwd: ROOT, stdout: "pipe", stderr: "pipe" });
  const [err, code] = await Promise.all([new Response(p.stderr).text(), p.exited, new Response(p.stdout).text()]);
  if (code !== 0) throw new Error(`bun build --compile failed (${code}): ${err.slice(-500)}`);
  return out;
}

if (import.meta.main) console.log(`built ${path.relative(process.cwd(), await buildHost({ outDir: path.join(ROOT, "dist") }))}`);
