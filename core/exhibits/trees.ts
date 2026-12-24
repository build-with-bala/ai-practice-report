import type { SessionRow, SessionTable } from "../analysis/types";
import { inScope, isAction } from "../analysis/walk";
import type { MarkerEv } from "../model/events";
import type { EventStore } from "../model/store";

/** A session of a tree with its own actions' times (ascending). */
export interface Node { row: SessionRow; actions: number[]; children: Node[] }
/** A top-level session with its tree and the times of the prompts the person typed in it (ascending). */
export interface Tree extends Node { prompts: number[]; descendants: Node[] }

/**
 * The tree of every `detailTop` row, by the walk's rules: only actions (`isAction`) inside the date range count, a host
 * copy is skipped with its subtree, and a descendant out of scope is left out, its own children moving up to its parent.
 */
export function treesOf(t: SessionTable, store: EventStore): Tree[] {
  const { from, to } = t.scope;
  const inRange = (ts: number): boolean => ts >= from && ts <= to;
  const markersOf = (id: string): MarkerEv[] => store.forSession(id, "marker").filter((m) => inRange(m.ts));
  const actionsOf = (id: string): number[] =>
    store.forSession(id, "tool").filter((e) => isAction(e) && inRange(e.ts)).map((e) => e.ts).sort((a, b) => a - b);
  return t.detailTop.map((row) => {
    const top: Tree = {
      row, actions: actionsOf(row.id), children: [], descendants: [],
      prompts: store.forSession(row.id, "prompt").filter((p) => p.window === "detail" && t.isHuman(p) && inRange(p.ts)).map((p) => p.ts).sort((a, b) => a - b),
    };
    // depth first, without recursion: a chain of subagents may be deep
    const stack: { id: string; parent: Node }[] = [...row.children].reverse().map((id) => ({ id, parent: top }));
    while (stack.length > 0) {
      const { id, parent } = stack.pop()!;
      const r = t.rows.get(id);
      if (!r || t.hosts.has(id)) continue;
      let at = parent;
      if (inScope(r, t, store, markersOf)) {
        at = { row: r, actions: actionsOf(id), children: [] };
        parent.children.push(at);
        top.descendants.push(at);
      }
      for (let i = r.children.length - 1; i >= 0; i--) stack.push({ id: r.children[i]!, parent: at });
    }
    return top;
  });
}
