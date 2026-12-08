import { describe, expect, it } from "vitest";
import type { CountingRule, FieldOutcome, FieldResult } from "./score.js";
import { GATE, meetsGate, score } from "./score.js";

const both = (strict: FieldOutcome, canonical: FieldOutcome = strict) => ({
  strict: { outcome: strict },
  canonical: { outcome: canonical },
});

const field = (
  label: string,
  outcome: FieldOutcome = "pass",
  options: { group?: "address"; canonical?: FieldOutcome; other?: FieldOutcome } = {},
): FieldResult => ({
  label,
  ...(options.group ? { group: options.group } : {}),
  verdicts: {
    "fluxx-temelio-fluxx": both(outcome, options.canonical ?? outcome),
    "temelio-fluxx-temelio": both(
      options.other ?? outcome,
      options.canonical ?? options.other ?? outcome,
    ),
  },
});

const fields = (count: number, lossy = 0): FieldResult[] =>
  Array.from({ length: count }, (_, i) => field(`field ${i}`, i < lossy ? "lossy" : "pass"));

describe("score", () => {
  it("scores 100 and meets the gate when every shared field passes", () => {
    const results = fields(11);

    expect(score(results, "canonical", "five")).toEqual({ shared: 11, passing: 11, percent: 100 });
    expect(meetsGate(results)).toBe(true);
  });

  it("counts a not-writable field as a pass", () => {
    const results = [field("a"), field("b", "not-writable")];

    expect(score(results, "strict", "five").passing).toBe(2);
  });

  it("fails a field that is lossy in only one direction", () => {
    const results = [field("a"), field("b", "pass", { other: "lossy" })];

    expect(score(results, "canonical", "five")).toEqual({ shared: 2, passing: 1, percent: 50 });
  });

  it("meets the gate at exactly 90 percent", () => {
    expect(meetsGate(fields(10, 1))).toBe(true);
  });

  it("fails the gate when a field is forced lossy and fewer than 90 percent pass", () => {
    const results = fields(11, 2);

    expect(score(results, "canonical", "five").percent).toBeCloseTo(81.8, 1);
    expect(meetsGate(results)).toBe(false);
  });

  it("collapses the address rows into one field under the one-address count", () => {
    const address = ["street", "city", "state", "zip", "country"].map((part, i) =>
      field(part, i === 0 ? "lossy" : "pass", { group: "address" }),
    );
    const results = [...address, field("name"), field("mission")];

    expect(score(results, "canonical", "five")).toMatchObject({ shared: 7, passing: 6 });
    expect(score(results, "canonical", "one")).toMatchObject({ shared: 3, passing: 2 });
  });

  it("counts a field lossy under strict but passing under canonical differently per rule", () => {
    const rules: CountingRule[] = ["strict", "canonical"];
    const results = [field("a"), field("b", "lossy", { canonical: "pass" })];

    expect(rules.map((rule) => score(results, rule, "five").passing)).toEqual([1, 2]);
  });

  it("gates on canonical rule, five address fields, and 90 percent", () => {
    expect(GATE).toEqual({ rule: "canonical", address: "five", threshold: 90 });
  });
});
