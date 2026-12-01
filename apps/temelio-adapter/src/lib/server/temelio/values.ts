/**
 * Temelio's spellings of the values CommonGrants holds canonically.
 *
 * Temelio's `legalStatus` is free text, so a person may have typed `501(c)3`,
 * `501(c)(3)`, `501c3` or `501(C) (3)` for the same status. Every one of those
 * reads as the canonical `501(c)(3)` (see `TAX_STATUSES`), and a status is
 * written back as `501(c)3`, the spelling the sandbox record held. So a
 * variant spelling does not survive a round trip unchanged — that is the cost
 * of reading free text as one value, and the fidelity report names it.
 *
 * Text that does not cite a 501(c) subsection at all is carried unchanged and
 * reported unmapped. Guessing that "Private foundation" means some particular
 * subsection would put a status on the record nobody entered.
 */

import { subsectionOf, taxStatusFor, type MappedValue } from "@cg-link/org-sync/utils";

/** A Temelio `legalStatus` as a canonical tax status. */
export function taxStatusFromTemelio(legalStatus: string): MappedValue {
  const subsection = /^501\s*\(?\s*c\s*\)?\s*\(?\s*([0-9]{1,2})\s*\)?$/i.exec(
    legalStatus.trim(),
  )?.[1];
  const status = subsection ? taxStatusFor(subsection) : undefined;

  return status ? { value: status, mapped: true } : { value: legalStatus, mapped: false };
}

/** A canonical tax status in the spelling written to Temelio's `legalStatus`. */
export function taxStatusToTemelio(status: string): MappedValue {
  const subsection = subsectionOf(status.trim());

  return subsection
    ? { value: `501(c)${subsection}`, mapped: true }
    : { value: status, mapped: false };
}
