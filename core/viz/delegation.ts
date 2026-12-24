import type { ChildType } from "../analysis/tiers";
import type { DelegationExhibit, DelegationGroup } from "../exhibits/types";
import { num } from "./chart";
import { fmt } from "./fmt";
import { attr, esc } from "./html";
import { CHILD_LABEL, TOOL_LABEL } from "./labels";

const BAR = 160;
const plural = (n: number, one: string): string => `${fmt.count(n)} ${one}${n === 1 ? "" : "s"}`;

/** The session that delegated most as an outline, each group with its actions and a bar; "" when none delegated. */
export function delegationOutline(d: DelegationExhibit): string {
  if (d.root === null) return "";
  const root = d.root;
  const bar = (actions: number): string => {
    const w = root.actions > 0 ? (BAR * actions) / root.actions : 0;
    return `<svg viewBox="0 0 ${BAR} 6" width="${BAR}" height="6" aria-hidden="true" focusable="false"><rect class="m-solid" width="${num(w)}" height="6"/></svg>`;
  };
  const list = (groups: readonly DelegationGroup[], more: number): string => (groups.length === 0 && more === 0 ? ""
    : `<ol>${groups.map((g) => `<li>${esc(`${CHILD_LABEL[g.type]} × ${fmt.count(g.count)} · ${plural(g.actions, "action")}`)}`
      + (g.background > 0 ? esc(` · ${fmt.count(g.background)} in background`) : "") + bar(g.actions) + list(g.children, g.more) + "</li>").join("")}`
      + (more > 0 ? `<li class="c-muted">+${fmt.count(more)} more</li>` : "") + "</ol>");
  return `<ol class="tree"><li>${esc(`${TOOL_LABEL[root.tool]} · ${plural(root.actions, "action")}`)}${list(root.groups, root.more)}</li></ol>${byType(d.byType)}`;
}

/** Every subagent run by type: one stacked bar, its segments in the order of the labels under it. */
function byType(counts: DelegationExhibit["byType"]): string {
  const items = (Object.entries(counts) as [ChildType, number][]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const total = items.reduce((s, [, n]) => s + n, 0);
  if (total === 0) return "";
  const room = 400 - 2 * (items.length - 1);
  let x = 0;
  const path = items.map(([, n]) => { const w = (room * n) / total; const p = `M${num(x)} 0h${num(w)}v8H${num(x)}z`; x += w + 2; return p; }).join("");
  const text = items.map(([t, n]) => `${CHILD_LABEL[t]} ${fmt.count(n)}`);
  return `<div class="stack"><svg class="bar" viewBox="0 0 400 8" preserveAspectRatio="none" role="img"${attr("aria-label", `Subagent runs by type: ${text.join(", ")}`)} focusable="false"><path class="m-solid" d="${path}"/></svg>`
    + `<p class="stack__labels t-mono-14 c-muted">${text.map((s) => `<span>${esc(s)}</span>`).join("")}</p></div>`;
}
