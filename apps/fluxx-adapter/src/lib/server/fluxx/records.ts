/**
 * Fluxx Open Exchange's records, as this adapter reads them.
 *
 * Fluxx republishes public registers — for a US nonprofit, the IRS exempt
 * organization files — behind one keyless route per EIN. So the record is
 * what the IRS holds rather than what the organization typed in: names,
 * addresses and the mission as filed come back upper-cased, and there is no
 * email or phone to read at all.
 *
 * These routes are not in Fluxx's published OpenAPI spec. The shape below is
 * what `/organizations/{ein}` answered on 2026-12-01, and it is an assumption
 * to re-check whenever the vendor is looked at again, not a contract.
 *
 * Only the fields a mapping could read are declared. Unknown keys are stripped
 * on the way in — the financials and the provenance list are large, and this
 * adapter never writes, so nothing is lost by not carrying them.
 */

import { z } from "zod";

/**
 * Fluxx's `type` values that name a nonprofit.
 *
 * A private foundation is a nonprofit too, so `us_pf` counts. Anything else —
 * Fluxx also indexes companies, such as an `us_accounting_firm` — is not a
 * record a grant system's org profile can be about.
 */
export const NONPROFIT_TYPES: ReadonlySet<string> = new Set(["us_npo", "us_pf"]);

/** A postal address in Fluxx's spelling: one street line, no suite. */
export const FluxxLocationSchema = z.object({
  street: z.string().nullish(),
  city: z.string().nullish(),
  state: z.string().nullish(),
  postalCode: z.string().nullish(),
  country: z.string().nullish(),
});

/** The mission as the organization filed it, and the tax year it was filed for. */
export const FluxxMissionSchema = z.object({
  text: z.string(),
  taxYear: z.number().nullish(),
});

/** One organization as Fluxx publishes it. */
export const FluxxRecordSchema = z.object({
  /** Fluxx's own id, such as `us_ein.271067272.HGMGW34JDJF8`. */
  id: z.string(),

  /** `fluxx:us.ein.<ein>`. */
  fluxxId: z.string().nullish(),

  /**
   * Nine digits, no hyphen. A string, never a number: an EIN can start with a
   * zero, and a number would lose it.
   */
  ein: z.string(),

  /** Upper-cased, as the IRS holds it. */
  name: z.string(),

  /** What kind of entity this is — see `NONPROFIT_TYPES`. */
  type: z.string(),

  website: z.string().nullish(),
  location: FluxxLocationSchema.nullish(),
  missionAsFiled: FluxxMissionSchema.nullish(),

  /** On every record sampled, the same text as `missionAsFiled.text`. */
  description: z.string().nullish(),

  /** A year, as a number. CommonGrants holds it as a string. */
  foundedYear: z.number().nullish(),

  /** The year the IRS ruled on the organization's exemption. */
  rulingYear: z.number().nullish(),

  /** Such as `501c3`. Absent on a private foundation. */
  nonprofitClass: z.string().nullish(),
  nteeCode: z.string().nullish(),

  /** Such as `active_all_sources`. */
  irsStatus: z.string().nullish(),
  isFunder: z.boolean().nullish(),
  fiscalYearEndMonth: z.number().nullish(),
});

/** Fluxx's envelope around a record. */
export const FluxxEnvelopeSchema = z.object({
  status: z.number(),
  message: z.string().nullish(),
  data: FluxxRecordSchema,
});

/** Fluxx's envelope around a refusal, such as `No organization for EIN …`. */
export const FluxxErrorSchema = z.object({
  status: z.number().nullish(),
  message: z.string().nullish(),
});

export type FluxxLocation = z.infer<typeof FluxxLocationSchema>;
export type FluxxRecord = z.infer<typeof FluxxRecordSchema>;
