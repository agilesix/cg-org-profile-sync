import { describe, expect, it } from "vitest";
import { TAX_STATUSES } from "@cg-link/org-sync/utils";
import { taxStatusFromFluxx, taxStatusToFluxx } from "./values.js";

describe("taxStatusFromFluxx", () => {
  it.each([
    ["501c3", "501(c)(3)"],
    ["501c4", "501(c)(4)"],
    ["501c6", "501(c)(6)"],
  ] as const)("maps Fluxx's %s to the canonical %s", (spelled, canonical) => {
    expect(taxStatusFromFluxx(spelled)).toEqual({ value: canonical, mapped: true });
  });

  it.each(["501d", "501c30", "Private foundation"] as const)(
    "passes %s through unchanged and flags it",
    (spelled) => {
      expect(taxStatusFromFluxx(spelled)).toEqual({ value: spelled, mapped: false });
    },
  );
});

describe("taxStatusToFluxx", () => {
  it("writes the canonical value in Fluxx's spelling", () => {
    expect(taxStatusToFluxx("501(c)(4)")).toEqual({ value: "501c4", mapped: true });
  });

  it.each(["501(d)", "501(c)(30)", "Private foundation"] as const)(
    "passes %s through unchanged and flags it",
    (canonical) => {
      expect(taxStatusToFluxx(canonical)).toEqual({ value: canonical, mapped: false });
    },
  );

  it("round-trips every canonical tax status unchanged", () => {
    const roundTripped = TAX_STATUSES.map(
      (status) => taxStatusFromFluxx(taxStatusToFluxx(status).value).value,
    );

    expect(roundTripped).toEqual([...TAX_STATUSES]);
  });
});
