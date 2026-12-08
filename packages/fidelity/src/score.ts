/**
 * What a round trip found, and whether it clears the bar.
 *
 * The bar is the epic's: at least 90% of shared fields translate
 * deterministically in both directions. How a field "passes" is open
 * question 3, still with Billy; `GATE` holds the proposed answer (canonical
 * rule, the address as five fields) so the suite runs today and switching
 * rules is this one constant. The report shows every reading regardless.
 */

import type { CountingRule } from "./inventory.js";

export type { CountingRule } from "./inventory.js";

/** The two round trips each shared field is taken through. */
export type Direction = "fluxx-temelio-fluxx" | "temelio-fluxx-temelio";

export const DIRECTIONS: readonly Direction[] = ["fluxx-temelio-fluxx", "temelio-fluxx-temelio"];

/**
 * How one field fared in one direction under one rule.
 *
 * `not-writable` is a field that translates but that the receiving system
 * refuses to store, such as Temelio's legal name. It counts as a pass: the
 * translation is deterministic; it is the live write that declines it.
 */
export type FieldOutcome = "pass" | "lossy" | "not-writable";

export interface Verdict {
  outcome: FieldOutcome;

  /** What came back instead, for anything that is not a plain pass. */
  reason?: string;
}

/** One shared field, judged both ways under both rules. */
export interface FieldResult {
  label: string;
  group?: "address";
  verdicts: Record<Direction, Record<CountingRule, Verdict>>;
}

export interface Score {
  shared: number;
  passing: number;
  percent: number;
}

/** The reading the suite fails on. See open question 3. */
export const GATE: { rule: CountingRule; address: "one" | "five"; threshold: number } = {
  rule: "canonical",
  address: "five",
  threshold: 90,
};

/** Whether a field passes under a rule: both directions, `not-writable` counted as a pass. */
export function passes(result: FieldResult, rule: CountingRule, directions = DIRECTIONS): boolean {
  return directions.every((direction) => result.verdicts[direction][rule].outcome !== "lossy");
}

/**
 * The share of shared fields that pass.
 *
 * Counting the address as one field, it passes only if every part does: an
 * address that came back without its second line has not survived the trip.
 * `directions` narrows the count to one round trip, for the line that reports
 * Fluxx-origin values on their own.
 */
export function score(
  results: readonly FieldResult[],
  rule: CountingRule,
  address: "one" | "five",
  directions: readonly Direction[] = DIRECTIONS,
): Score {
  const fields: boolean[] = [];
  const parts: boolean[] = [];

  for (const result of results) {
    const passed = passes(result, rule, directions);

    if (address === "one" && result.group === "address") {
      parts.push(passed);
    } else {
      fields.push(passed);
    }
  }

  if (parts.length > 0) {
    fields.push(parts.every(Boolean));
  }

  const passing = fields.filter(Boolean).length;

  return {
    shared: fields.length,
    passing,
    percent: fields.length > 0 ? (passing / fields.length) * 100 : 0,
  };
}

/** Whether the results clear the epic's bar under the gating reading. */
export function meetsGate(results: readonly FieldResult[]): boolean {
  const { passing, shared } = score(results, GATE.rule, GATE.address);

  // Compared as integers: a percentage worked out in floating point can land a
  // hair either side of the threshold it exactly meets.
  return passing * 100 >= GATE.threshold * shared;
}
