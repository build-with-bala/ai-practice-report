import { expect, test } from "bun:test";
import * as copy from "../../app/copy";
import { REASONS } from "../../core/index";
import { CHECK_IDS } from "../../core/privacy/schema";
import { loadReference } from "../../core/scoring/reference";
import { uncoveredChars } from "../../core/viz/fonts";

const strings = (v: unknown): string[] => (typeof v === "string" ? [v] : v !== null && typeof v === "object" ? Object.values(v).flatMap(strings) : []);

test("every scored component, check and reason has its copy", () => {
  expect(Object.keys(copy.COMPONENT)).toEqual(Object.keys(loadReference("v0").components));
  expect(Object.keys(copy.CHECK_LABEL).sort()).toEqual([...CHECK_IDS].sort());
  expect(Object.keys(copy.REASON_TEXT).sort()).toEqual(Object.keys(REASONS).sort());
  expect(copy.PRIVACY_STATEMENT).toHaveLength(6);
  expect(copy.LEDGER_GROUPS.flatMap((g) => g.dims).sort()).toEqual(Object.keys(copy.DIMENSION_LABEL).sort() as never);
});

test("the fonts cover every sentence, and none claims a match in percent", () => {
  const all = strings(Object.values(copy).filter((v) => typeof v !== "function"));
  expect(all.length).toBeGreaterThan(150);
  expect(uncoveredChars(all.join(""))).toEqual([]);
  expect(all.filter((s) => /%\s*match/i.test(s))).toEqual([]);
});
