/**
 * The `customFields` keys more than one system fills in.
 *
 * CommonGrants has no field for tax status or classification, so each adapter
 * carries them as custom fields — and a custom field only lines up across
 * systems when both put it under the same key. Spelled once here so the Fluxx
 * and Temelio adapters cannot each pick their own vendor's name for it.
 */
export const SHARED_CUSTOM_FIELDS = {
  /** Tax-exempt status, such as `501c3`. */
  taxStatus: "taxStatus",

  /** National Taxonomy of Exempt Entities code, such as `W20`. */
  classification: "nteeCode",

  /** Standing with the IRS, such as `active_all_sources`. */
  irsStatus: "irsStatus",

  /** The year the IRS ruled on the organization's exemption, such as `2010`. */
  rulingYear: "irsRulingYear",
} as const;
