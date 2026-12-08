import type { Organization } from "@cg-link/org-sync/schemas";
import { SHARED_CUSTOM_FIELDS } from "@cg-link/org-sync/utils";

/**
 * Seed profiles for Agile Six, one per system, deliberately out of step.
 *
 * Real values, taken from agile6.com: the legal name, the mission statement,
 * the website, and the LinkedIn and GitHub links.
 *
 * Invented for the demo: the UUIDs, the EIN and UEI, every address, the phone
 * number, the email addresses, and the founding year. The EIN and UEI are the
 * example values published in the CommonGrants registry catalog, so nobody
 * mistakes them for real identifiers.
 *
 * `orgType` is left unset throughout. It takes a Philanthropy Classification
 * System code, and there isn't an honest one to give a for-profit public
 * benefit corporation without inventing a taxonomy entry.
 */

/** The EIN every system carries, and the key the widget matches the org on. */
export const AGILE_SIX_EIN = "123456789";

export const PORTAL_ORG_ID = "018f2e77-1a2b-7c3d-8e4f-000000000001";

/**
 * Temelio's id for the org — a real one, not an invented one.
 *
 * GrantPortal's id is made up because the system that holds it is ours. This
 * record exists in Temelio's own database, created through their API, and
 * the adapter reads it there in sandbox mode. Inventing an id here would give
 * the fixture and the sandbox two different answers to "which record is this",
 * and the whole point of the fixture is to stand in for the sandbox exactly.
 */
export const TEMELIO_ORG_ID = "412fd95e-f4aa-41c0-96da-5822254f280a";

const LEGAL_NAME = "Agile Six Applications, Inc.";

const MISSION =
  "We use modern technology and user-friendly, accessible design to build better " +
  "government and public services for everyone.";

/**
 * GrantPortal's copy: complete, and the one that is actually current.
 *
 * This is where someone updates their profile, so it holds the newer suite
 * number and the working email address.
 */
export const PORTAL_SEED: Organization = {
  id: PORTAL_ORG_ID,
  name: LEGAL_NAME,
  identifiers: {
    systemId: {
      registry: { code: "org:grants.gov:system" },
      id: PORTAL_ORG_ID,
    },
    "org:us:ein": {
      registry: {
        code: "org:us:ein",
        url: "https://commongrants.org/registries/org-us-ein",
      },
      id: AGILE_SIX_EIN,
    },
    "org:us:uei": {
      registry: {
        code: "org:us:uei",
        url: "https://commongrants.org/registries/org-us-uei",
      },
      id: "AB0123456789",
    },
  },
  addresses: {
    primary: {
      street1: "600 B Street",
      street2: "Suite 300",
      city: "San Diego",
      stateOrProvince: "CA",
      country: "US",
      postalCode: "92101",
    },
  },
  phones: {
    primary: { countryCode: "+1", number: "619-555-0142", isMobile: false },
  },
  emails: { primary: "hello@agile6.com" },
  mission: MISSION,
  yearFounded: "2015",
  socials: {
    website: "https://agile6.com",
    linkedin: "https://www.linkedin.com/company/agilesix/",
    otherSocials: { github: "https://github.com/agilesix" },
  },
};

/**
 * Temelio's copy: the same organization, remembered less well.
 *
 * Drifted its own way, each difference standing for a way these copies come
 * apart in practice — someone has to choose which copy is right, and the grid
 * is where they see that there is a choice:
 *
 * - the address is a suite behind, because nobody told the funder about a move
 * - the website is the old `http://www.` form
 * - no LinkedIn, because Temelio's record has nowhere to put the GitHub link
 *   either and a profile that is merely *less complete* is the common case
 *
 * The values match what the real Temelio record holds, field for field. That
 * is what lets the adapter's fixture and the live sandbox be swapped for each
 * other without a spec noticing.
 */
export const TEMELIO_SEED: Organization = {
  id: TEMELIO_ORG_ID,
  name: LEGAL_NAME,
  identifiers: {
    systemId: {
      registry: { code: "org:temelio:system" },
      id: TEMELIO_ORG_ID,
    },
    "org:us:ein": {
      registry: {
        code: "org:us:ein",
        url: "https://commongrants.org/registries/org-us-ein",
      },
      id: AGILE_SIX_EIN,
    },
  },
  addresses: {
    primary: {
      street1: "600 B Street",
      street2: "Suite 210",
      city: "San Diego",
      stateOrProvince: "CA",
      country: "US",
      postalCode: "92101",
    },
  },
  phones: {
    primary: { countryCode: "+1", number: "619-555-0142" },
  },
  emails: { primary: "hello@agile6.com" },
  mission: MISSION,
  yearFounded: "2015",
  socials: { website: "http://www.agile6.com" },
};

/**
 * Fluxx's id for the org, as the adapter's `fluxxOrgId` derives it from the
 * EIN: a fixed UUID template carrying the nine digits. Written out rather than
 * imported, since the seed cannot depend on an app; the adapter's mapping test
 * pins the two together.
 */
export const FLUXX_ORG_ID = `00000000-0000-4000-8000-000${AGILE_SIX_EIN}`;

/**
 * Fluxx Open Exchange's copy: what the IRS holds, which nobody types in.
 *
 * Fluxx republishes public registers, so this is the organization as filed
 * rather than as maintained — and invented, unlike Temelio's, because the real
 * Fluxx holds no Agile Six. The adapter's fixture serves it in Fluxx's own
 * shape, upper-cased where IRS data is.
 *
 * - the mission and address arrive upper-cased, so they read as differing from
 *   every other system even where the words agree
 * - one street line and no suite, because the register has nowhere to put one
 * - the `https://www.` form of the website, a fourth spelling
 * - no email or phone: the register does not carry them
 */
export const FLUXX_SEED: Organization = {
  id: FLUXX_ORG_ID,
  name: LEGAL_NAME,
  identifiers: {
    systemId: {
      registry: { code: "org:fluxx:system" },
      id: FLUXX_ORG_ID,
    },
    "org:us:ein": {
      registry: {
        code: "org:us:ein",
        url: "https://commongrants.org/registries/org-us-ein",
      },
      id: AGILE_SIX_EIN,
    },
  },
  addresses: {
    primary: {
      street1: "600 B STREET",
      city: "SAN DIEGO",
      stateOrProvince: "CA",
      country: "US",
      postalCode: "92101",
    },
  },
  mission: MISSION.toUpperCase(),
  yearFounded: "2015",
  socials: { website: "https://www.agile6.com" },

  // What the register knows that CommonGrants has no field for, under the
  // keys every adapter shares.
  customFields: {
    [SHARED_CUSTOM_FIELDS.taxStatus]: {
      name: SHARED_CUSTOM_FIELDS.taxStatus,
      fieldType: "string",
      value: "501(c)(3)",
    },
    [SHARED_CUSTOM_FIELDS.classification]: {
      name: SHARED_CUSTOM_FIELDS.classification,
      fieldType: "string",
      value: "W20",
    },
    [SHARED_CUSTOM_FIELDS.irsStatus]: {
      name: SHARED_CUSTOM_FIELDS.irsStatus,
      fieldType: "string",
      value: "active_all_sources",
    },
    [SHARED_CUSTOM_FIELDS.rulingYear]: {
      name: SHARED_CUSTOM_FIELDS.rulingYear,
      fieldType: "string",
      value: "2016",
    },
  },
};

/**
 * Candid's id for the org, as the adapter's `candidOrgId` derives it from the
 * EIN: the same kind of template as Fluxx's, with `8001` where Fluxx has
 * `8000`, so the two systems never answer the same id. Written out rather than
 * imported, since the seed cannot depend on an app; the adapter's mapping test
 * pins the two together.
 */
export const CANDID_ORG_ID = `00000000-0000-4000-8001-000${AGILE_SIX_EIN}`;

/**
 * Candid's copy: a curated profile, mixed case, with a phone and a contact
 * address. Invented, as Fluxx's is, and served by the adapter's fixture in
 * Candid's own Premier v4 shape.
 *
 * - GrantPortal's address, suite included, so the address row can agree
 * - a different phone number and a general inbox, so there is something to send
 * - the `https://www.` form of the website, which Candid stores without a scheme
 * - no `irsStatus`: Candid's profile has no field for it
 */
export const CANDID_SEED: Organization = {
  id: CANDID_ORG_ID,
  name: LEGAL_NAME,
  identifiers: {
    systemId: {
      registry: { code: "org:candid:system" },
      id: CANDID_ORG_ID,
    },
    "org:us:ein": {
      registry: {
        code: "org:us:ein",
        url: "https://commongrants.org/registries/org-us-ein",
      },
      id: AGILE_SIX_EIN,
    },
  },
  addresses: {
    primary: {
      street1: "600 B Street",
      street2: "Suite 300",
      city: "San Diego",
      stateOrProvince: "CA",
      country: "US",
      postalCode: "92101",
    },
  },
  phones: {
    primary: { countryCode: "+1", number: "619-555-0100", isMobile: false },
  },
  emails: { primary: "info@agile6.com" },
  mission: MISSION,
  yearFounded: "2015",
  socials: { website: "https://www.agile6.com" },
  customFields: {
    [SHARED_CUSTOM_FIELDS.taxStatus]: {
      name: SHARED_CUSTOM_FIELDS.taxStatus,
      fieldType: "string",
      value: "501(c)(3)",
    },
    [SHARED_CUSTOM_FIELDS.classification]: {
      name: SHARED_CUSTOM_FIELDS.classification,
      fieldType: "string",
      value: "W20",
    },
    [SHARED_CUSTOM_FIELDS.rulingYear]: {
      name: SHARED_CUSTOM_FIELDS.rulingYear,
      fieldType: "string",
      value: "2016",
    },
  },
};
