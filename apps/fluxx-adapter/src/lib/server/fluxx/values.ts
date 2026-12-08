/**
 * Fluxx's spellings of the values CommonGrants holds canonically.
 *
 * Fluxx spells a tax status `501c<subsection>`, such as `501c3`. The canonical
 * value is the code's own citation, `501(c)(3)` (see `TAX_STATUSES`), so the
 * map is a rewrite of one pattern into another: every subsection the code
 * defines goes both ways and comes back unchanged.
 *
 * A value outside that pattern is carried unchanged and reported unmapped,
 * because the register is the IRS's and a value this map does not know is
 * more likely new than wrong.
 */

import { subsectionOf, taxStatusFor, type MappedValue } from "@cg-link/org-sync/utils";

/** A Fluxx `nonprofitClass` as a canonical tax status. */
export function taxStatusFromFluxx(nonprofitClass: string): MappedValue {
  const subsection = /^501c([0-9]{1,2})$/.exec(nonprofitClass.trim())?.[1];
  const status = subsection ? taxStatusFor(subsection) : undefined;

  return status ? { value: status, mapped: true } : { value: nonprofitClass, mapped: false };
}

/** A canonical tax status as Fluxx would spell its `nonprofitClass`. */
export function taxStatusToFluxx(status: string): MappedValue {
  const subsection = subsectionOf(status.trim());

  return subsection
    ? { value: `501c${subsection}`, mapped: true }
    : { value: status, mapped: false };
}
