import type { Analysis } from "../analyze";
import { childType, type ChildType } from "../analysis/tiers";
import type { Node, Tree } from "./trees";
import { DELEGATION_MAX_DEPTH, DELEGATION_MAX_GROUPS, DELEGATION_MAX_TOTAL, type DelegationExhibit, type DelegationGroup } from "./types";

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const sum = (xs: Iterable<number>): number => { let s = 0; for (const x of xs) s += x; return s; };

/** A group before the caps: its members, and the nodes grouped under it. */
interface Draft { type: ChildType | "workflow"; count: number; actions: number; background: number; under: Node[]; workflow: string | undefined; order: string }

/**
 * Exhibit B: the session that delegated most (by descendants; ties go to more delegated actions, then the later start),
 * as groups of like siblings to a depth of `DELEGATION_MAX_DEPTH`.
 */
export function delegation(trees: readonly Tree[], a: Analysis): DelegationExhibit {
  let root: { t: Tree; actions: number } | undefined;
  for (const t of trees) {
    if (t.descendants.length === 0) continue;
    const x = { t, actions: sum(t.descendants.map((d) => d.actions.length)) };
    const d = root ? t.descendants.length - root.t.descendants.length || x.actions - root.actions || t.row.start - root.t.row.start || cmp(root.t.row.id, t.row.id) : 1;
    if (d > 0) root = x;
  }
  return {
    root: root ? outline(root.t, root.actions) : null,
    byType: { ...a.signals.childTypes }, sessionsWithChildren: trees.filter((t) => t.children.length > 0).length, n: trees.length,
  };
}

function outline(t: Tree, delegated: number): NonNullable<DelegationExhibit["root"]> {
  // actions of a node and everything under it: children come after their parent in `descendants`
  const total = new Map<Node, number>();
  for (let i = t.descendants.length - 1; i >= 0; i--) {
    const d = t.descendants[i]!;
    total.set(d, d.actions.length + sum(d.children.map((c) => total.get(c)!)));
  }
  const draftsOf = (nodes: readonly Node[], within: string | undefined): Draft[] => {
    const groups = new Map<string, Node[]>();
    for (const n of nodes) {
      // inside a workflow its agents group by type: only another workflow, started by one of them, makes a group of its own
      const key = n.row.workflowId !== undefined && n.row.workflowId !== within ? `w ${n.row.workflowId}` : `t ${childType(n.row.agentType)}`;
      const g = groups.get(key);
      if (g) g.push(n);
      else groups.set(key, [n]);
    }
    return [...groups].map(([key, members]): Draft => {
      const workflow = key.startsWith("w ");
      return {
        type: workflow ? "workflow" : childType(members[0]!.row.agentType), count: workflow ? 1 : members.length,
        actions: sum(members.map((m) => total.get(m)!)), background: members.filter((m) => m.row.background === true).length,
        under: workflow ? members : members.flatMap((m) => m.children), workflow: workflow ? members[0]!.row.workflowId : within, order: key,
      };
    }).sort((x, y) => y.actions - x.actions || y.count - x.count || cmp(x.order, y.order));
  };
  // breadth first, so a cap cuts the deepest groups first; what is not shown counts in its parent's `more`
  const out: NonNullable<DelegationExhibit["root"]> = { tool: t.row.tool, actions: t.actions.length + delegated, groups: [], more: 0 };
  let left = DELEGATION_MAX_TOTAL;
  const queue: { nodes: readonly Node[]; within: string | undefined; depth: number; put(shown: DelegationGroup[], more: number): void }[] = [
    { nodes: t.children, within: undefined, depth: 1, put: (shown, more) => { out.groups = shown; out.more = more; } },
  ];
  for (let q = 0; q < queue.length; q++) {
    const at = queue[q]!;
    const drafts = draftsOf(at.nodes, at.within);
    const take = at.depth > DELEGATION_MAX_DEPTH ? 0 : Math.min(drafts.length, DELEGATION_MAX_GROUPS, left);
    left -= take;
    const shown = drafts.slice(0, take).map((d) => {
      const g: DelegationGroup = { type: d.type, count: d.count, actions: d.actions, background: d.background, children: [], more: 0 };
      if (d.under.length > 0) queue.push({ nodes: d.under, within: d.workflow, depth: at.depth + 1, put: (s, more) => { g.children = s; g.more = more; } });
      return g;
    });
    at.put(shown, drafts.length - take);
  }
  return out;
}
