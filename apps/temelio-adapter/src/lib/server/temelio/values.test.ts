import { describe, expect, it } from "vitest";
import { TAX_STATUSES } from "@cg-link/org-sync/utils";
import { taxStatusFromTemelio, taxStatusToTemelio } from "./values.js";

describe("taxStatusFromTemelio", () => {
  it.each([
    ["501(c)3"],
    ["501(c)(3)"],
    ["501c3"],
    ["501(c) (3)"],
    ["501(C)(3)"],
    ["  501(c)3  "],
  ] as const)("reads the free-text variant %j as 501(c)(3)", (spelled) => {
    expect(taxStatusFromTemelio(spelled)).toEqual({ value: "501(c)(3)", mapped: true });
  });

  it.each(["Private foundation", "pending", "501(c)(30)"] as const)(
    "passes %s through unchanged and flags it",
    (spelled) => {
      expect(taxStatusFromTemelio(spelled)).toEqual({ value: spelled, mapped: false });
    },
  );
});

describe("taxStatusToTemelio", () => {
  it("writes the canonical value in Temelio's observed spelling", () => {
    expect(taxStatusToTemelio("501(c)(3)")).toEqual({ value: "501(c)3", mapped: true });
  });

  it("passes an unmapped canonical value through unchanged and flags it", () => {
    expect(taxStatusToTemelio("Private foundation")).toEqual({
      value: "Private foundation",
      mapped: false,
    });
  });

  it("round-trips every canonical tax status unchanged", () => {
    const roundTripped = TAX_STATUSES.map(
      (status) => taxStatusFromTemelio(taxStatusToTemelio(status).value).value,
    );

    expect(roundTripped).toEqual([...TAX_STATUSES]);
  });
});
