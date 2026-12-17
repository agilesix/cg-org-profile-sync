/**
 * The translation from a Candid profile to a CommonGrants `Organization`.
 *
 * One way only. Candid takes no writes, and the fidelity suite measures Fluxx
 * and Temelio, so there is no `toCandidRecord`.
 *
 * What CommonGrants has no field for — tax status, classification, the ruling
 * year — travels as `customFields`, under the keys in `SHARED_CUSTOM_FIELDS`
 * rather than Candid's own names, so the same fact read out of Fluxx or
 * Temelio lands under the same key and the systems can be compared at all.
 * Tax status goes through `values.ts` on the way, so it is the canonical
 * `501(c)(3)` rather than Candid's `03`.
 */

import { z } from "zod";
import { EmailSchema, type Address, type Organization } from "@cg-link/org-sync/schemas";
import { employerTaxId, SHARED_CUSTOM_FIELDS } from "@cg-link/org-sync/utils";
import type { CandidAddress, CandidSummary } from "./records.js";
import { taxStatusFromCandid } from "./values.js";

/** The registry code naming Candid as the system that assigned an id. */
export const CANDID_SYSTEM_REGISTRY = "org:candid:system";

/** Every vendor key this mapping reads. */
export const MAPPED_FIELDS: readonly string[] = [
  "ein",
  "organization_name",
  "website_url",
  "mission",
  "year_founded",
  "ruling_year",
  "addresses",

  // Read only when `addresses` holds nothing.
  "address_line_1",
  "address_line_2",
  "city",
  "state",
  "zip",
  "telephone_numbers",

  // The profile's contact address. Candid's own example fills it with a
  // general inbox, and the decision was to map it.
  "contact_email",
  "ntee_codes",

  // Read only when `ntee_codes` is empty: the code before its description.
  "ntee_code",
  "subsection_code",
];

/**
 * Every vendor key this mapping deliberately leaves behind.
 *
 * Maintained by hand and pinned by a test against the fixture's own keys, so a
 * vendor field that appears and is neither mapped nor listed here fails the
 * suite rather than disappearing quietly.
 */
export const DROPPED_FIELDS: readonly string[] = [
  // Candid's own id. The CommonGrants id is derived from the EIN instead — see
  // `candidOrgId` — so it can be turned back into one without a request.
  "organization_id",

  // The IRS's spelling of the name. `organization_name` is the one the
  // organization goes by, which is what GrantPortal and Temelio show.
  "govt_registered_name",

  // A named person, and their direct line, rather than the organization's.
  "contact_name",
  "contact_title",
  "contact_phone",

  // Restates `subsection_code`, which is the part that maps.
  "subsection_description",
  "county",
  "logo_url",
  "social_media_urls",
  "is_non_bmf_org",

  // The rest of the Premier profile beside `summary`: nothing another grant
  // system has a place for.
  "programs",
  "financials",
  "operations",
  "charitycheck",
];

/**
 * The CommonGrants id for the organization Candid holds under this EIN.
 *
 * The same kind of template as Fluxx's: a fixed UUID with the nine digits in
 * it, reversible without a request. `8001` where Fluxx has `8000`, so the two
 * systems never answer the same id.
 */
export function candidOrgId(ein: string): string {
  return `00000000-0000-4000-8001-000${ein}`;
}

/** The EIN a `candidOrgId` carries, or `undefined` for any other id. */
export function einFromOrgId(id: string): string | undefined {
  return /^00000000-0000-4000-8001-000([0-9]{9})$/.exec(id)?.[1];
}

/**
 * Read one Candid profile as an organization profile.
 *
 * Absent and blank are the same thing on the way in: neither is a value the
 * comparison should show.
 */
export function toOrganization(summary: CandidSummary): Organization {
  const ein = employerTaxId(summary.ein);

  // `api.ts` only hands over a profile whose EIN is the one asked for, so the
  // fallback is for a caller that skipped it, not a case seen in use.
  const id = candidOrgId(ein ?? summary.ein);
  const org: Organization = {
    id,
    name: text(summary.organization_name) ?? "",
    identifiers: {
      systemId: {
        registry: { code: CANDID_SYSTEM_REGISTRY },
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

  const primary = toAddress(summary);

  if (primary) {
    org.addresses = { primary };
  }

  // Candid's profiles are US nonprofits and its numbers carry no country
  // code, so `+1` is the only one they can have.
  const phone = toPhone(summary);

  if (phone) {
    org.phones = { primary: { countryCode: "+1", number: phone } };
  }

  const email = text(summary.contact_email);

  if (email && EmailSchema.safeParse(email).success) {
    org.emails = { primary: email };
  }

  const mission = text(summary.mission);

  if (mission) {
    org.mission = mission;
  }

  const yearFounded = calendarYear(summary.year_founded);

  if (yearFounded) {
    org.yearFounded = yearFounded;
  }

  const website = toWebsite(summary.website_url);

  if (website) {
    org.socials = { website };
  }

  const customFields = toCustomFields(summary);

  if (customFields) {
    org.customFields = customFields;
  }

  return org;
}

/** A value, or `undefined` when Candid holds nothing meaningful. */
function text(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();

  return trimmed ? trimmed : undefined;
}

/**
 * A four-digit year no later than this one, or nothing.
 *
 * The same rule as Fluxx's: an old year is not junk, but a year that is not
 * four digits, or has not happened yet, is not one to show. Candid sends it as
 * a string, so "four digits" is the pattern, with no leading zero.
 */
function calendarYear(value: string | null | undefined): string | undefined {
  const year = text(value);

  return year && /^[1-9][0-9]{3}$/.test(year) && Number(year) <= new Date().getUTCFullYear()
    ? year
    : undefined;
}

/**
 * A website as a URL, or nothing. Candid stores it without a scheme, such as
 * `candid.org`, so one is added; anything that is still not a URL is left out,
 * since `socials.website` must be one and a bad value would fail the profile.
 */
function toWebsite(value: string | null | undefined): string | undefined {
  const website = text(value);

  if (!website) {
    return undefined;
  }

  const candidate = /^https?:\/\//i.test(website) ? website : `https://${website}`;

  return WebsiteSchema.safeParse(candidate).success ? candidate : undefined;
}

/** A website the profile will accept: a URL whose host is a plausible domain. */
const WebsiteSchema = z.url({ hostname: /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i });

/** Candid's spellings of the United States, as the code every other system uses. */
const UNITED_STATES: ReadonlySet<string> = new Set([
  "us",
  "usa",
  "united states",
  "united states of america",
]);

/**
 * The organization's main address, complete, or nothing.
 *
 * The `Main Address` entry, else the first entry, else the flat fields on the
 * summary, whichever first is complete. CommonGrants requires a street, city,
 * region, country and postal code together, so a partial one is passed over
 * rather than guessed at.
 */
function toAddress(summary: CandidSummary): Address | undefined {
  const entries = summary.addresses ?? [];
  const chosen =
    entries.find((entry) => text(entry.address_type)?.toLowerCase() === "main address") ??
    entries[0];

  // The flat fields carry no country; they are a US nonprofit's.
  const flat: CandidAddress = {
    address_line_1: summary.address_line_1,
    address_line_2: summary.address_line_2,
    city: summary.city,
    state: summary.state,
    postal_code: summary.zip,
    country: "US",
  };

  return (chosen && addressFrom(chosen)) ?? addressFrom(flat);
}

/** One Candid address as a complete CommonGrants one, or nothing. */
function addressFrom(source: CandidAddress): Address | undefined {
  const street1 = text(source.address_line_1);
  const street2 = text(source.address_line_2);
  const city = text(source.city);
  const stateOrProvince = text(source.state);
  const postalCode = text(source.postal_code);
  const country = text(source.country);

  if (!street1 || !city || !stateOrProvince || !postalCode || !country) {
    return undefined;
  }

  const address: Address = {
    street1,
    city,
    stateOrProvince,
    country: UNITED_STATES.has(country.toLowerCase()) ? "US" : country,
    postalCode,
  };

  if (street2) {
    address.street2 = street2;
  }

  return address;
}

/**
 * The organization's main number: the `Preferred` entry, else the first that
 * is not a fax. `contact_phone` is a person's line, not the organization's.
 */
function toPhone(summary: CandidSummary): string | undefined {
  const numbers = (summary.telephone_numbers ?? []).filter((entry) => text(entry.telephone_number));
  const typeOf = (entry: (typeof numbers)[number]) => text(entry.telephone_type)?.toLowerCase();
  const chosen =
    numbers.find((entry) => typeOf(entry) === "preferred") ??
    numbers.find((entry) => typeOf(entry) !== "fax");

  return text(chosen?.telephone_number);
}

/**
 * The bare NTEE code: from `ntee_codes`, else the code at the start of
 * `ntee_code`, read by its shape (a letter and two digits) rather than by what
 * separates it from the description.
 */
function nteeCode(summary: CandidSummary): string | undefined {
  return (
    text(summary.ntee_codes?.[0]?.ntee_code) ??
    /^[A-Z][0-9]{2}[A-Z0-9]?/i.exec(text(summary.ntee_code) ?? "")?.[0]
  );
}

/** What the protocol has no name for, as shared custom fields. */
function toCustomFields(summary: CandidSummary): Organization["customFields"] | undefined {
  const customFields: NonNullable<Organization["customFields"]> = {};
  const subsection = text(summary.subsection_code);
  const taxStatus = subsection ? taxStatusFromCandid(subsection) : undefined;
  const pairs = [
    [SHARED_CUSTOM_FIELDS.classification, nteeCode(summary)],
    [SHARED_CUSTOM_FIELDS.rulingYear, calendarYear(summary.ruling_year)],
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
          description: "Not a tax status this adapter knows; carried as Candid holds it.",
        };
  }

  return Object.keys(customFields).length > 0 ? customFields : undefined;
}
