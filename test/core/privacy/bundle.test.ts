import { expect, test } from "bun:test";
import { analyze, canonicalJson, exportPayload, isSelfReported, selfReportedBundle } from "../../../core/index";
import { personaScan } from "../../fixtures/personas";

const exported = exportPayload(analyze(personaScan("novice"), { timeZone: "UTC", bootstrap: 5 }), { schema: "aiprof/2" });
const b = selfReportedBundle(exported, { version: "1.0.0", core: "1.0.0", createdAt: "2026-11-18" });

test("the bundle holds the export untouched, as canonical bytes", () => {
  expect(b.value.payload).toEqual(exported.value);
  expect([b.json, b.bytes]).toEqual([canonicalJson(b.value), Buffer.byteLength(b.json)]);
  expect(JSON.parse(b.json)).toEqual(b.value);
});

test("only the unsigned, self-reported envelope is recognised", () => {
  expect(isSelfReported(JSON.parse(b.json))).toBe(true);
  for (const v of [exported.value, null, [], "x", { ...b.value, signature: "ab" }, { ...b.value, signature: undefined }, { ...b.value, payload: null },
    { ...b.value, meta: { ...b.value.meta, selfReported: false } }, { ...b.value, meta: { ...b.value.meta, producer: "other" } }]) expect(isSelfReported(v)).toBe(false);
});
