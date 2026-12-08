/**
 * Employer Identification Numbers, in the one spelling every system matches on.
 *
 * In the library rather than in an adapter because every adapter reads one: an
 * EIN is how an organization is found across systems that agree on nothing
 * else, so two adapters normalizing it two ways would be two systems that
 * cannot find each other's records.
 */

/** Nine digits, or nothing. An EIN in any other shape is not one we can match on. */
export function employerTaxId(value: string | null | undefined): string | undefined {
  const digits = value?.trim().replace(/[^0-9]/g, "");

  return digits?.length === 9 ? digits : undefined;
}
