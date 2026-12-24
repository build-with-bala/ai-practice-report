import type { DayLoupe, LoupeLane, Spans } from "../exhibits/types";
import { cut, legend, num, PLOT_X, swatch, timeChart } from "./chart";
import { fmt } from "./fmt";
import { esc } from "./html";
import { TOOL_LABEL } from "./labels";

const PLOT = 792;
const AXIS = 20;
const LANE = 28;
const HOUR = 3_600_000;

/**
 * A day under the loupe: one lane per session on a relative time axis. Each lane is one path per class (track, work,
 * waiting, prompts, subagents, background subagents), always present, so the element count depends on the lanes and the
 * ticks only.
 */
export function swimlanes(d: DayLoupe, o: { id: string }): string {
  const unit = PLOT / d.bins;
  const x = (bin: number): number => PLOT_X + bin * unit;
  const pairs = (s: Spans, f: (from: number, to: number) => string): string => {
    let out = "";
    for (let i = 0; i < s.length; i += 2) out += f(s[i]!, s[i + 1]!);
    return out;
  };
  const lane = (l: LoupeLane, i: number): string => {
    const y = AXIS + LANE * i + LANE / 2;
    const kids = (bg: boolean): string => l.children.filter((c) => c.background === bg)
      .map((c) => { const [a, b] = [num(x(c.from)), num(x(c.to + 1))]; return `M${a} ${y + 9}H${b}M${a} ${y + 7}V${y + 11}M${b} ${y + 7}V${y + 11}`; }).join("");
    return `<path class="m-track" d="M${PLOT_X} ${y - 5}h${PLOT}v10H${PLOT_X}z"/>`
      + `<path class="m-solid" d="${pairs(l.work, (a, b) => `M${num(x(a))} ${y - 5}H${num(x(b + 1))}V${y + 5}H${num(x(a))}z`)}"/>`
      + `<path class="m-wait" d="${pairs(l.waiting, (a, b) => `M${num(x(a))} ${y}H${num(x(b + 1))}`)}"/>`
      + `<path class="m-prompt" d="${l.prompts.map((b) => `M${num(x(b + 0.5) - 3)} ${y - 12}h6l-3 6z`).join("")}"/>`
      + `<path class="m-solid m-stroke" stroke-width="1.5" d="${kids(false)}"/>`
      + `<path class="m-solid m-stroke" stroke-width="1.5" stroke-dasharray="4 2" d="${kids(true)}"/>`;
  };
  const spanMs = d.bins * d.binMs;
  const step = spanMs > 12 * HOUR ? 2 : 1;
  const ticks: number[] = [];
  for (let h = 0; h * HOUR <= spanMs; h += step) ticks.push(h);
  const at = (h: number): number => PLOT_X + (h * HOUR * PLOT) / spanMs;
  const height = AXIS + LANE * d.lanes.length + 4;
  const plot = `<path class="m-axis" d="M${PLOT_X} ${AXIS}H${PLOT_X + PLOT}${ticks.map((h) => `M${num(at(h))} ${AXIS - 5}V${AXIS}`).join("")}"/>`
    // a label stands right of its tick; one that would not fit before the end is left out
    + ticks.filter((h) => at(h) <= PLOT_X + PLOT - 48).map((h) => `<text class="t-mono-12 c-faint" x="${num(at(h) + 3)}" y="12">T+${h}h</text>`).join("")
    + d.lanes.map(lane).join("");
  const labels = d.lanes.map((l, i) => `<text class="t-mono-12 c-muted" x="0" y="${AXIS + LANE * i + LANE / 2 + 4}">${esc(cut(TOOL_LABEL[l.tool]))}</text>`).join("");
  const label = `${fmt.count(d.n.sessions)} session${d.n.sessions === 1 ? "" : "s"} over ${fmt.duration(d.spanMs)}, at most ${fmt.count(d.stats.peakConcurrency)} working at once`;
  return timeChart({ id: o.id, label, labels, plot, plotWidth: PLOT, height, minWidth: "mw-960", segments: 2 })
    + (d.moreLanes > 0 ? `<p class="t-mono-14 c-muted">+${fmt.count(d.moreLanes)} more sessions</p>` : "")
    + legend([
      [swatch('<path class="m-solid" d="M0 1h12v10H0z"/>'), "agent works"],
      [swatch('<path class="m-prompt" d="M1 2h10L6 11z"/>'), "prompt"],
      [swatch('<path class="m-wait" d="M0 6H12"/>'), "agent waits"],
      [swatch('<path class="m-solid m-stroke" stroke-width="1.5" d="M0 6H12M.75 3V9M11.25 3V9"/>'), "subagent"],
      [swatch('<path class="m-solid m-stroke" stroke-width="1.5" stroke-dasharray="4 2" d="M0 6H12"/>'), "in the background"],
    ]);
}
