/**
 * Candid's records, as this adapter reads them.
 *
 * Candid's Premier API (v4) answers one route per EIN with a profile Candid
 * curates from IRS filings and from what the organization tells it. So unlike
 * Fluxx's register data the record is mixed case and carries a phone number and
 * a contact address.
 *
 * The shape below is the one in Candid's Premier v4 reference, read on
 * 2026-12-07, and it is an assumption to reconcile against a captured response
 * (#1497-T5), not a contract.
 *
 * Only the fields a mapping could read are declared. Unknown keys are stripped
 * on the way in — programs, financials and operations are large, and this
 * adapter never writes, so nothing is lost by not carrying them.
 */

import { z } from "zod";

/** One postal address. `address_type` says which, such as `Main Address`. */
export const CandidAddressSchema = z.object({
  address_line_1: z.string().nullish(),
  address_line_2: z.string().nullish(),
  city: z.string().nullish(),
  state: z.string().nullish(),
  postal_code: z.string().nullish(),

  /** `USA` rather than `US`. */
  country: z.string().nullish(),
  address_type: z.string().nullish(),
});

/** One phone number. `telephone_type` says which, such as `Preferred` or `Fax`. */
export const CandidTelephoneSchema = z.object({
  telephone_number: z.string().nullish(),
  telephone_type: z.string().nullish(),
});

/** One NTEE classification. `ntee_code` is the bare code, such as `T50`. */
export const CandidNteeCodeSchema = z.object({
  ntee_code: z.string().nullish(),
  primary_code: z.string().nullish(),
  sub_code: z.string().nullish(),
});

/** The part of a Premier profile an org profile can be built from. */
export const CandidSummarySchema = z.object({
  /**
   * Hyphenated, such as `13-1837418`. A string, never a number: an EIN can
   * start with a zero, and a number would lose it.
   */
  ein: z.string(),

  /** The name the organization goes by. */
  organization_name: z.string(),

  /** The name on the IRS's books. */
  govt_registered_name: z.string().nullish(),

  /** May lack a scheme, such as `candid.org`. */
  website_url: z.string().nullish(),
  mission: z.string().nullish(),

  /** A year, as a string. */
  year_founded: z.string().nullish(),

  /** A year, as a string. */
  ruling_year: z.string().nullish(),

  addresses: z.array(CandidAddressSchema).nullish(),

  /** The flat fallback for when `addresses` is absent. `zip`, not `postal_code`. */
  address_line_1: z.string().nullish(),
  address_line_2: z.string().nullish(),
  city: z.string().nullish(),
  state: z.string().nullish(),
  zip: z.string().nullish(),

  telephone_numbers: z.array(CandidTelephoneSchema).nullish(),

  contact_name: z.string().nullish(),
  contact_title: z.string().nullish(),
  contact_email: z.string().nullish(),
  contact_phone: z.string().nullish(),

  /** The code and its description, such as `T50 - Philanthropy ...`. */
  ntee_code: z.string().nullish(),
  ntee_codes: z.array(CandidNteeCodeSchema).nullish(),

  /** The 501(c) subsection, zero-padded, such as `03`. */
  subsection_code: z.string().nullish(),

  /** Such as `501(c)(3) Public Charity`. */
  subsection_description: z.string().nullish(),
  logo_url: z.string().nullish(),
  social_media_urls: z.unknown().optional(),
});

/**
 * Candid's envelope around a profile.
 *
 * `code` is an integer on success, but the reference declares it a string on
 * errors, so both are accepted everywhere.
 */
export const CandidEnvelopeSchema = z.object({
  code: z.union([z.number(), z.string()]),
  message: z.string().nullish(),
  data: z.object({ summary: CandidSummarySchema }),
});

/** Candid's envelope around a refusal, such as a 404 for an EIN it does not hold. */
export const CandidErrorSchema = z.object({
  code: z.union([z.number(), z.string()]).nullish(),
  message: z.string().nullish(),
});

export type CandidAddress = z.infer<typeof CandidAddressSchema>;
export type CandidSummary = z.infer<typeof CandidSummarySchema>;
