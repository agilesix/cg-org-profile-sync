/**
 * The `customFields` keys more than one system fills in.
 *
 * CommonGrants has no field for tax status or classification, so each adapter
 * carries them as custom fields — and a custom field only lines up across
 * systems when both put it under the same key. Spelled once here so the Fluxx
 * and Temelio adapters cannot each pick their own vendor's name for it.
 */
export const SHARED_CUSTOM_FIELDS = {
  /** Tax-exempt status, one of `TAX_STATUSES`, such as `501(c)(3)`. */
  taxStatus: "taxStatus",

  /** National Taxonomy of Exempt Entities code, such as `W20`. */
  classification: "nteeCode",

  /** Standing with the IRS, such as `active_all_sources`. */
  irsStatus: "irsStatus",

  /** The year the IRS ruled on the organization's exemption, such as `2010`. */
  rulingYear: "irsRulingYear",
} as const;

/**
 * Every canonical tax status: the Internal Revenue Code's own citation for
 * each 501(c) subsection, `501(c)(1)` through `501(c)(29)`.
 *
 * Neither vendor's spelling — Fluxx writes `501c3`, Temelio `501(c)3` — so
 * that each adapter maps its own to and from one value and neither is the
 * other's reference. A vendor value outside this set is carried as stored and
 * flagged, never guessed at.
 */
export const TAX_STATUSES: readonly string[] = Array.from(
  { length: 29 },
  (_, index) => `501(c)(${index + 1})`,
);

/**
 * One vendor value translated through a value map.
 *
 * `mapped: false` means the map did not know the value, so `value` is the
 * input unchanged: the caller carries what the vendor stored rather than a
 * guess at what it meant.
 */
export interface MappedValue {
  value: string;
  mapped: boolean;
}

/**
 * The canonical tax status for a 501(c) subsection number, or `undefined`
 * outside the set.
 *
 * Exact digits only: `03` is not read as `3`, since a value mapped and written
 * back would then come back spelled differently from how it was stored.
 */
export function taxStatusFor(subsection: string): string | undefined {
  const status = `501(c)(${subsection})`;

  return TAX_STATUSES.includes(status) ? status : undefined;
}

/** The subsection number a canonical tax status cites, or `undefined` for any other value. */
export function subsectionOf(status: string): string | undefined {
  return TAX_STATUSES.includes(status) ? /^501\(c\)\(([0-9]+)\)$/.exec(status)?.[1] : undefined;
}
