/**
 * The translation from a Fluxx record to a CommonGrants `Organization`.
 *
 * One direction only. Fluxx republishes public registers, so there is nothing
 * to write back to and no `toPatch` to keep in step — unlike Temelio's
 * mapping, where both directions have to agree.
 *
 * What CommonGrants has no field for — tax status, classification, IRS
 * standing, the ruling year — travels as `customFields`, under the keys in
 * `SHARED_CUSTOM_FIELDS` rather than Fluxx's own names, so the same fact read
 * out of Temelio lands under the same key and the two can be compared at all.
 */

import type { Address, Organization } from "@cg-link/org-sync/schemas";
import { employerTaxId, SHARED_CUSTOM_FIELDS } from "@cg-link/org-sync/utils";
import type { FluxxLocation, FluxxRecord } from "./records.js";

/** The registry code naming Fluxx as the system that assigned an id. */
export const FLUXX_SYSTEM_REGISTRY = "org:fluxx:system";

/** Every vendor key this mapping reads. */
export const MAPPED_FIELDS: readonly string[] = [
  "ein",
  "name",
  "website",
  "location",
  "missionAsFiled",

  // Read only when `missionAsFiled` is absent. On every record sampled the
  // two hold the same text, so carrying both would show one value twice.
  "description",

  "foundedYear",
  "rulingYear",
  "nonprofitClass",
  "nteeCode",
  "irsStatus",
];

/**
 * Every vendor key this mapping deliberately leaves behind.
 *
 * Fluxx's own identifiers, the register's provenance, and the financials:
 * facts about the filing rather than the organization's profile, and nothing
 * another grant system has a place for.
 *
 * Maintained by hand and pinned by a test against the fixture's own keys, so a
 * vendor field that appears and is neither mapped nor listed here fails the
 * suite rather than disappearing quietly.
 */
export const DROPPED_FIELDS: readonly string[] = [
  // Fluxx's ids. The CommonGrants id is derived from the EIN instead — see
  // `fluxxOrgId` — so it can be turned back into one without a request.
  "id",
  "fluxxId",
  "exchangeUrl",

  // Checked by `api.ts` before a record gets this far: a record that is not a
  // nonprofit never reaches the mapping.
  "type",

  "isFunder",
  "totalAssets",
  "latestFinancial",
  "fiscalYearEndMonth",
  "irsStatusDescription",
  "lastSeenInPub78",
  "lastSeenInBmf",
  "source",
  "sourceLabel",
  "sourceUrl",
  "jurisdiction",
  "sources",
  "asOf",
  "disclaimer",
];

/**
 * The CommonGrants id for the organization Fluxx holds under this EIN.
 *
 * The schema requires a UUID and Fluxx has none to give, so this fills a fixed
 * template with the nine digits — valid hex as they stand. Reversible without
 * a request, and synchronous: a hash would be neither, since WebCrypto is
 * async and `toOrganization` is not.
 */
export function fluxxOrgId(ein: string): string {
  return `00000000-0000-4000-8000-000${ein}`;
}

/** The EIN a `fluxxOrgId` carries, or `undefined` for any other id. */
export function einFromOrgId(id: string): string | undefined {
  return /^00000000-0000-4000-8000-000([0-9]{9})$/.exec(id)?.[1];
}

/**
 * Read one vendor record as an organization profile.
 *
 * Absent and blank are the same thing on the way in: neither is a value the
 * comparison should show.
 */
export function toOrganization(record: FluxxRecord): Organization {
  const ein = employerTaxId(record.ein);

  // `api.ts` only hands over a record whose EIN is the nine digits asked for,
  // so the fallback is for a caller that skipped it, not a case seen in use.
  const id = fluxxOrgId(ein ?? record.ein);

  const org: Organization = {
    id,
    name: text(record.name) ?? "",
    identifiers: {
      systemId: {
        registry: { code: FLUXX_SYSTEM_REGISTRY },
        id,
      },
    },
  };

  if (ein && org.identifiers) {
    org.identifiers["org:us:ein"] = {
      registry: {
        code: "org:us:ein",
        url: "https://commongrants.org/registries/org-us-ein",
      },
      id: ein,
    };
  }

  const mission = text(record.missionAsFiled?.text) ?? text(record.description);

  if (mission) {
    org.mission = mission;
  }

  const yearFounded = calendarYear(record.foundedYear);

  if (yearFounded) {
    org.yearFounded = yearFounded;
  }

  const primary = toAddress(record.location);

  if (primary) {
    org.addresses = { primary };
  }

  const website = text(record.website);

  if (website) {
    org.socials = { website };
  }

  const customFields = toCustomFields(record);

  if (customFields) {
    org.customFields = customFields;
  }

  return org;
}

/** A value, or `undefined` when the vendor holds nothing meaningful. */
function text(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();

  return trimmed ? trimmed : undefined;
}

/**
 * A four-digit year no later than this one, or nothing.
 *
 * Fluxx's years come from filings and are occasionally junk. An old year is
 * not junk — Middlebury College's `1800` is when it was founded — but a year
 * that is not four digits, or has not happened yet, is not one to show.
 */
function calendarYear(value: number | null | undefined): string | undefined {
  if (value == null || !Number.isInteger(value)) {
    return undefined;
  }

  return value >= 1000 && value <= new Date().getUTCFullYear() ? String(value) : undefined;
}

/**
 * A complete address, or nothing.
 *
 * CommonGrants requires a street, city, region, country and postal code
 * together. A half-filled register entry cannot become a valid one, and
 * guessing at the missing parts would put an address on screen nobody filed.
 */
function toAddress(value: FluxxLocation | null | undefined): Address | undefined {
  const street1 = text(value?.street);
  const city = text(value?.city);
  const stateOrProvince = text(value?.state);
  const country = text(value?.country);
  const postalCode = text(value?.postalCode);

  if (!street1 || !city || !stateOrProvince || !country || !postalCode) {
    return undefined;
  }

  return { street1, city, stateOrProvince, country, postalCode };
}

/** The register facts the protocol has no name for, as shared custom fields. */
function toCustomFields(record: FluxxRecord): Organization["customFields"] | undefined {
  const customFields: NonNullable<Organization["customFields"]> = {};
  const pairs = [
    [SHARED_CUSTOM_FIELDS.taxStatus, text(record.nonprofitClass)],
    [SHARED_CUSTOM_FIELDS.classification, text(record.nteeCode)],
    [SHARED_CUSTOM_FIELDS.irsStatus, text(record.irsStatus)],
    [SHARED_CUSTOM_FIELDS.rulingYear, calendarYear(record.rulingYear)],
  ] as const;

  for (const [key, value] of pairs) {
    if (value) {
      customFields[key] = { name: key, fieldType: "string", value };
    }
  }

  return Object.keys(customFields).length > 0 ? customFields : undefined;
}
