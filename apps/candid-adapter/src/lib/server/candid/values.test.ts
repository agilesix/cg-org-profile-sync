import { describe, expect, it } from "vitest";
import { taxStatusFromCandid } from "./values.js";

describe("taxStatusFromCandid", () => {
  it.each([
    ["03", "501(c)(3)"],
    ["3", "501(c)(3)"],
    ["04", "501(c)(4)"],
    ["4", "501(c)(4)"],
    ["19", "501(c)(19)"],
    [" 3 ", "501(c)(3)"],
    ["3 ", "501(c)(3)"],
  ] as const)("maps Candid's subsection %s to the canonical %s", (code, canonical) => {
    expect(taxStatusFromCandid(code)).toEqual({ value: canonical, mapped: true });
  });

  it.each(["92", "", "abc", "30", "00", "030"] as const)(
    "passes %j through unchanged and flags it",
    (code) => {
      expect(taxStatusFromCandid(code)).toEqual({ value: code, mapped: false });
    },
  );
});
