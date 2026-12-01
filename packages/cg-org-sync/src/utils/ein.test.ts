import { describe, expect, it } from "vitest";
import { employerTaxId } from "./ein.js";

describe("employerTaxId", () => {
  const accepted = [
    ["nine bare digits", "123456789", "123456789"],
    ["a hyphenated EIN", "12-3456789", "123456789"],
    ["surrounding whitespace", "  12-3456789  ", "123456789"],
    ["leading zeros", "012345678", "012345678"],
  ] as const;

  it.each(accepted)("keeps %s as nine digits", (_label, value, expected) => {
    expect(employerTaxId(value)).toBe(expected);
  });

  const absent = [
    ["null", null],
    ["undefined", undefined],
    ["an empty string", ""],
    ["a blank string", "   "],
  ] as const;

  it.each(absent)("reads %s as no EIN", (_label, value) => {
    expect(employerTaxId(value)).toBeUndefined();
  });

  const malformed = [
    ["eight digits", "12-345678"],
    ["ten digits", "12-34567890"],
    ["text that is not an EIN", "not-an-ein"],
  ] as const;

  it.each(malformed)("refuses %s", (_label, value) => {
    expect(employerTaxId(value)).toBeUndefined();
  });
});
