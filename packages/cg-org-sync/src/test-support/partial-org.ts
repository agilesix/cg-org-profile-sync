import { AGILE_SIX_EIN, PORTAL_SEED } from "@cg-link/seed";
import type { Organization } from "../schemas/index.js";

/** Id of the second system's copy of the org — distinct from GrantPortal's. */
export const PARTIAL_ORG_ID = "018f2e77-1a2b-7c3d-8e4f-000000000002";

/**
 * A second system's copy of the same org, remembered less well: the address is
 * a suite behind, the email differs, and the mission, socials and founding year
 * were never stored. Built here from `PORTAL_SEED` so the tests that need a
 * partial record do not depend on any one system's seed.
 */
export const PARTIAL_SEED: Organization = {
  id: PARTIAL_ORG_ID,
  name: PORTAL_SEED.name,
  identifiers: {
    systemId: { registry: { code: "org:example:system" }, id: PARTIAL_ORG_ID },
    "org:us:ein": {
      registry: { code: "org:us:ein", url: "https://commongrants.org/registries/org-us-ein" },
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
  phones: { primary: { countryCode: "+1", number: "619-555-0142", isMobile: false } },
  emails: { primary: "grants@agile6.com" },
};

/** Fields the partial system declines to store. */
export const PARTIAL_UNWRITABLE_FIELDS = ["socials", "yearFounded", "orgType"] as const;
