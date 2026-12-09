/**
 * Candid's spellings of the values CommonGrants holds canonically.
 *
 * Candid gives a tax status as the bare 501(c) subsection, zero-padded:
 * `03`. The canonical value is the code's own citation, `501(c)(3)` (see
 * `TAX_STATUSES`), so the map reads the number and cites it.
 *
 * One way only. Nothing writes to Candid, and the fidelity suite does not
 * measure it, so there is no `taxStatusToCandid`.
 */

import { taxStatusFor, type MappedValue } from "@cg-link/org-sync/utils";

/** A Candid `subsection_code`, such as `03`, as a canonical tax status. */
export function taxStatusFromCandid(subsectionCode: string): MappedValue {
  const digits = /^[0-9]{1,2}$/.exec(subsectionCode.trim())?.[0];

  // `taxStatusFor` takes exact digits by design, so the padding comes off
  // here rather than there.
  const status = digits ? taxStatusFor(String(Number(digits))) : undefined;

  return status ? { value: status, mapped: true } : { value: subsectionCode, mapped: false };
}
