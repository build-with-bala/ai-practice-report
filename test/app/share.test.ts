import { describe, expect, test } from "bun:test";
import { employerExport } from "../../app/export/employer";
import { CARD_CSS, shareCardModel, shareCardSvg } from "../../app/share/card";
import { CARD_FIELDS, parseCardFields } from "../../app/share/fields";
import { analyze, exportPayload } from "../../core/index";
import { uncoveredChars } from "../../core/viz/fonts";
import { personaScan } from "../fixtures/personas";
import { expectNoCanaries } from "../kit/canary";
import { scanResultOf } from "../kit/scanresult";
import { auditOf, CLEAN } from "../kit/viz";

const canaries = analyze(personaScan("expert", { canaries: true }), { timeZone: "UTC", bootstrap: 20 });
const card = shareCardModel(canaries, { name: "Jordan <Example>" });

test("the employer export names no project, and is the same bytes twice", () => {
  const run = () => employerExport(canaries, exportPayload(canaries, { schema: "aiprof/2" }));
  const e = run();
  expectNoCanaries(e.json);
  const { payload, meta } = JSON.parse(e.json) as { payload: { projects: Array<Record<string, unknown>> }; meta: { createdAt: string } };
  expect(payload.projects.length).toBeGreaterThan(0);
  for (const p of payload.projects) { expect(p.label).toMatch(/^P-/); expect(p).not.toHaveProperty("name"); }
  expect(meta.createdAt).toBe("2026-11-16");
  expect(run()).toEqual(e);
});

describe("the share card", () => {
  const svg = shareCardSvg(card, ["roles", "ledger", "date"], { fonts: "embed" });

  test("standalone: one file with its display and mono fonts, and only the fields chosen", () => {
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" class="share-card" width="1200" height="630"')).toBe(true);
    expect(svg.match(/<style>/g)).toHaveLength(1);
    expect([svg.includes("Archivo Variable"), svg.includes('font-family:"JetBrains Mono Variable";src'), svg.includes("Newsreader")]).toEqual([true, true, false]);
    expect([...svg.matchAll(/data-field="(\w+)"/g)].map((m) => m[1])).toEqual(["roles", "ledger", "date"]);
    expect(svg).not.toContain("Jordan");
    for (const m of svg.matchAll(/(?:href="|url\()([^")]*)/g)) expect(m[1]).toMatch(/^(?:data:|#)/);
    expectNoCanaries(svg);
  });

  test("inline: no styles or fonts of its own; a clean part of a page", () => {
    const inline = shareCardSvg(card, CARD_FIELDS, { fonts: "embed", inline: true });
    expect(inline).not.toMatch(/<style|@font-face|kit-hatch"/);
    expect(inline).toContain("Jordan &lt;Example&gt;");
    expect(auditOf(`<figure>${inline}<figcaption>c</figcaption></figure>`)).toMatchObject(CLEAN);
  });

  test("every class it draws with is styled by the card, so a page theme cannot change it", () => {
    const all = shareCardSvg(card, CARD_FIELDS, { fonts: "none", inline: true })
      + shareCardSvg(shareCardModel(analyze(scanResultOf([], { finishedAt: 1.7e12 }), { timeZone: "UTC", bootstrap: 5 }), {}), CARD_FIELDS, { fonts: "none", inline: true });
    const used = new Set([...all.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1]!.split(" ")));
    expect([...used].filter((c) => !["share-card", "seal--provisional"].includes(c) && !CARD_CSS.includes(`.${c}{`) && !CARD_CSS.includes(`.${c} `))).toEqual([]);
    expect(CARD_CSS).not.toContain("var(");
  });

  test("the model holds no count: exactly these fields", () => {
    expect(Object.keys(card).sort()).toEqual(["band", "date", "ledger", "name", "roles"]);
    expect(Object.keys(shareCardModel(canaries, {}))).not.toContain("name");
    for (const l of card.ledger) expect(Object.keys(l).sort()).toEqual(["confidence", "id", "interval", "label", "openTail", "score", "status"]);
    expect([card.ledger.length, card.date]).toEqual([7, "Nov 2026"]);
  });

  test("an empty history makes a card with no numbers, and nothing broken", () => {
    const empty = shareCardModel(analyze(scanResultOf([], { finishedAt: 1.7e12 }), { timeZone: "UTC", bootstrap: 5 }), {});
    const out = shareCardSvg(empty, CARD_FIELDS, { fonts: "none" });
    expect(out).toContain("not enough data yet");
    expect(out.replace(/<style>.*?<\/style>/s, "")).not.toMatch(/NaN|undefined|null/);
    expect(uncoveredChars(out)).toEqual([]);
  });

  test("the same twice", () => { expect(shareCardSvg(card, ["roles", "ledger", "date"], { fonts: "embed" })).toBe(svg); });
});

test("card fields: defaults, order, and what is refused", () => {
  expect([parseCardFields(undefined, false), parseCardFields(undefined, true)]).toEqual([["roles", "ledger", "date"], ["name", "roles", "ledger", "date"]]);
  expect(parseCardFields("band, roles,band", false)).toEqual(["roles", "band"]);
  for (const [s, n] of [["name", false], ["x", true], ["", true], ["roles,", true]] as const) expect(parseCardFields(s, n)).toHaveProperty("error");
});
