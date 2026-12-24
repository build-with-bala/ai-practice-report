#!/usr/bin/env bun
import { detectEnv } from "../core/index";
import { main } from "./main";
import { openInBrowser } from "./open";

const env = detectEnv();
process.exitCode = await main(process.argv.slice(2), {
  env, stdout: (s) => { process.stdout.write(s); }, stderr: (s) => { process.stderr.write(s); }, isTTY: process.stderr.isTTY === true,
  open: (p) => openInBrowser(p, env.platform), now: Date.now,
});
