/**
 * The translation from a Fluxx record to a CommonGrants `Organization`.
 *
 * Fluxx republishes public registers, so there is nothing to write back to and
 * the adapter never sends a record anywhere. `toFluxxRecord` exists for the
 * fidelity suite alone: a value can only be shown to survive a round trip
 * through Fluxx if there is a way back.
 *
 * What CommonGrants has no field for — tax status, classification, IRS
 * standing, the ruling year — travels as `customFields`, under the keys in
 * `SHARED_CUSTOM_FIELDS` rather than Fluxx's own names, so the same fact read
 * out of Temelio lands under the same key and the two can be compared at all.
 * Tax status goes through `values.ts` on the way, so it is the canonical
 * `501(c)(3)` rather than Fluxx's `501c3`.
 */

import type { Address, Organization } from "@cg-link/org-sync/schemas";
import { employerTaxId, SHARED_CUSTOM_FIELDS } from "@cg-link/org-sync/utils";
import type { FluxxLocation, FluxxRecord } from "./records.js";
import { taxStatusFromFluxx, taxStatusToFluxx } from "./values.js";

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

/**
 * The Fluxx record an organization profile would be, were it Fluxx's.
 *
 * The inverse of `toOrganization`, so that a Fluxx record read and turned back
 * comes out as it went in, short of what the mapping deliberately leaves
 * behind (provenance, financials, the mission's tax year). Never sent: Fluxx
 * takes no writes. What Fluxx cannot know about a profile it is handed — its
 * own record id, what kind of entity this is — is filled with the values a
 * nonprofit's record would carry.
 *
 * A second street line has nowhere to go but onto the first, which is the one
 * thing a round trip from a richer system cannot bring back.
 */
export function toFluxxRecord(org: Organization): FluxxRecord {
  const ein = employerTaxId(org.identifiers?.["org:us:ein"]?.id) ?? einFromOrgId(org.id) ?? "";
  const mission = text(org.mission);
  const taxStatus = customText(org, SHARED_CUSTOM_FIELDS.taxStatus);

  return {
    id: `us_ein.${ein}`,
    fluxxId: `fluxx:us.ein.${ein}`,
    ein,
    name: org.name,
    type: "us_npo",
    website: text(org.socials?.website) ?? null,
    location: fromAddress(org.addresses?.primary),
    missionAsFiled: mission ? { text: mission, taxYear: null } : null,
    description: mission ?? null,
    foundedYear: year(org.yearFounded),
    rulingYear: year(customText(org, SHARED_CUSTOM_FIELDS.rulingYear)),
    nonprofitClass: taxStatus ? taxStatusToFluxx(taxStatus).value : null,
    nteeCode: customText(org, SHARED_CUSTOM_FIELDS.classification) ?? null,
    irsStatus: customText(org, SHARED_CUSTOM_FIELDS.irsStatus) ?? null,
    isFunder: null,
    fiscalYearEndMonth: null,
  };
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

/** An address in Fluxx's spelling, both street lines on its one. */
function fromAddress(address: Address | undefined): FluxxLocation | null {
  if (!address) {
    return null;
  }

  return {
    street: [address.street1, address.street2].filter(Boolean).join(", "),
    city: address.city,
    state: address.stateOrProvince,
    postalCode: address.postalCode,
    country: address.country,
  };
}

/** A year held as a string, as the number Fluxx sends, or `null`. */
function year(value: string | undefined): number | null {
  return value && /^[0-9]{4}$/.test(value) ? Number(value) : null;
}

/** A custom field's value, when it is text. */
function customText(org: Organization, key: string): string | undefined {
  const value = org.customFields?.[key]?.value;

  return typeof value === "string" ? text(value) : undefined;
}

/** The register facts the protocol has no name for, as shared custom fields. */
function toCustomFields(record: FluxxRecord): Organization["customFields"] | undefined {
  const customFields: NonNullable<Organization["customFields"]> = {};
  const nonprofitClass = text(record.nonprofitClass);
  const taxStatus = nonprofitClass ? taxStatusFromFluxx(nonprofitClass) : undefined;
  const pairs = [
    [SHARED_CUSTOM_FIELDS.classification, text(record.nteeCode)],
    [SHARED_CUSTOM_FIELDS.irsStatus, text(record.irsStatus)],
    [SHARED_CUSTOM_FIELDS.rulingYear, calendarYear(record.rulingYear)],
  ] as const;

  for (const [key, value] of pairs) {
    if (value) {
      customFields[key] = { name: key, fieldType: "string", value };
    }
  }

  if (taxStatus) {
    const key = SHARED_CUSTOM_FIELDS.taxStatus;

    customFields[key] = taxStatus.mapped
      ? { name: key, fieldType: "string", value: taxStatus.value }
      : {
          name: key,
          fieldType: "string",
          value: taxStatus.value,
          description: "Not a tax status this adapter knows; carried as Fluxx holds it.",
        };
  }

  return Object.keys(customFields).length > 0 ? customFields : undefined;
}
