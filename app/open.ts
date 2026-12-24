import type { Platform } from "../core/index";

const OPENER: Readonly<Record<Platform, string>> = { darwin: "open", linux: "xdg-open", win32: "explorer.exe" };

/** Opens a file in the person's browser, without a shell and without waiting. Throws when the opener cannot be started. */
export function openInBrowser(file: string, platform: Platform): void {
  Bun.spawn([OPENER[platform], file], { stdin: "ignore", stdout: "ignore", stderr: "ignore" }).unref();
}
