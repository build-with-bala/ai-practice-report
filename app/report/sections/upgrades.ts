import { cite, esc } from "../../../core/viz/html";
import type { ReportModel } from "../model";
import { chapter, list, p } from "./html";

export const NO_UPGRADES = "Nothing stands out: every measured component is at or above the reference median, or not yet measured.";

/** At most three things to try, each with the evidence it rests on. */
export function upgrades(m: ReportModel): string {
  if (m.upgrades.length === 0) return chapter("upgrades", "Upgrades", p(NO_UPGRADES));
  return chapter("upgrades", "Upgrades", `<ol class="rp-upgrades">${m.upgrades.map((u, i) => `<li><span class="rp-upgrades__no t-mono-20" aria-hidden="true">0${i + 1}</span><div>`
    + `<h3 class="t-serif-20 rp-upgrades__title">${esc(u.title)}</h3>`
    + `<p class="t-mono-14">${esc(u.evidence)} ${cite(`ex-${u.cites}`, `Ex. ${u.cites.toUpperCase()}`)}</p>`
    + p(u.why) + `<ol class="rp-steps t-serif-16">${u.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>`
    + (u.repos.length > 0 ? list(u.repos, "rp-repos t-mono-14") : "") + "</div></li>").join("")}</ol>`);
}
