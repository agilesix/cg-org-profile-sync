import { describe, expect, it } from "vitest";
import { subsectionOf, TAX_STATUSES, taxStatusFor } from "./custom-fields.js";

describe("TAX_STATUSES", () => {
  it("runs from 501(c)(1) to 501(c)(29)", () => {
    expect(TAX_STATUSES).toHaveLength(29);
    expect(TAX_STATUSES[0]).toBe("501(c)(1)");
    expect(TAX_STATUSES.at(-1)).toBe("501(c)(29)");
  });
});

describe("taxStatusFor", () => {
  it("cites the subsection it is given", () => {
    expect(taxStatusFor("3")).toBe("501(c)(3)");
  });

  it("does not read a leading zero as the same subsection", () => {
    expect(taxStatusFor("03")).toBeUndefined();
  });

  it("knows no subsection outside the code", () => {
    expect(taxStatusFor("0")).toBeUndefined();
    expect(taxStatusFor("30")).toBeUndefined();
    expect(taxStatusFor("3a")).toBeUndefined();
  });
});

describe("subsectionOf", () => {
  it("reads the subsection back out of every canonical status", () => {
    for (const status of TAX_STATUSES) {
      expect(taxStatusFor(subsectionOf(status) ?? "")).toBe(status);
    }
  });

  it("knows nothing about a value outside the set", () => {
    expect(subsectionOf("501c3")).toBeUndefined();
    expect(subsectionOf("501(c)(30)")).toBeUndefined();
  });
});
