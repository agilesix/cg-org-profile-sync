import type { Organization } from "@cg-link/org-sync/schemas";
import { PORTAL_SEED, TEMELIO_SEED } from "./agile-six.js";

/**
 * The other organizations GrantPortal holds, so the picker has a choice in it.
 *
 * Wholly invented — the names, the EINs, the addresses and the email addresses
 * belong to nobody. They exist for one beat of the demo: after signing in, a
 * person is shown the organizations that system says they may touch, and a
 * list of one proves nothing about a chooser. They are also what the second
 * connect greys out, since a person links one organization at a time.
 *
 * GrantPortal only. Temelio holds Agile Six and nothing else, so linking one of
 * these and then connecting Temelio is what makes "Temelio holds no
 * organization with that EIN" reachable — a second system being partial about
 * whole records, not only about fields. Two independent systems do not hold the
 * same set of organizations, and the widget has to show that as an answer
 * rather than a failure.
 *
 * Deliberately undramatic. Agile Six is the org the demo is *about* — the
 * drifted copies, the disagreeing address. These two have no second copy to
 * disagree with, so they can never be mistaken for a second story the grid is
 * trying to tell.
 *
 * Neither carries `socials`: giving GrantPortal a website for an invented
 * nonprofit would put a URL nobody owns on screen.
 */

/** What GrantPortal's copy of one invented organization is built from. */
interface OtherOrg {
  /** The EIN GrantPortal publishes for it, and the key it is matched by. */
  ein: string;

  name: string;

  address: NonNullable<Organization["addresses"]>["primary"];

  email: string;

  /** The id GrantPortal assigned it. */
  portalId: string;
}

const OTHER_ORGS: readonly OtherOrg[] = [
  {
    ein: "112233445",
    name: "Rivermark Youth Coalition",
    address: {
      street1: "1400 Market Street",
      street2: "Suite 12",
      city: "Sacramento",
      stateOrProvince: "CA",
      country: "US",
      postalCode: "95814",
    },
    email: "contact@rivermarkyouth.org",
    portalId: "018f2e77-1a2b-7c3d-8e4f-000000000003",
  },
  {
    ein: "556677889",
    name: "Tallgrass Literacy Project",
    address: {
      street1: "220 Elm Avenue",
      city: "Lincoln",
      stateOrProvince: "NE",
      country: "US",
      postalCode: "68508",
    },
    email: "hello@tallgrassliteracy.org",
    portalId: "018f2e77-1a2b-7c3d-8e4f-000000000005",
  },
];

/** GrantPortal's record for one invented organization, under its own id. */
function portalCopyOf(org: OtherOrg): Organization {
  return {
    id: org.portalId,
    name: org.name,
    identifiers: {
      systemId: {
        registry: { code: "org:grants.gov:system" },
        id: org.portalId,
      },
      "org:us:ein": {
        registry: {
          code: "org:us:ein",
          url: "https://commongrants.org/registries/org-us-ein",
        },
        id: org.ein,
      },
    },
    addresses: { primary: org.address },
    emails: { primary: org.email },
  };
}

/** GrantPortal's copies of the two other organizations. */
export const PORTAL_OTHER_SEEDS: readonly Organization[] = OTHER_ORGS.map(portalCopyOf);

/**
 * Everything GrantPortal holds, Agile Six first.
 *
 * Order matters: `MemoryOrgStore` lists in seed order, and the picker shows
 * that order, so the organization the demo is about is the one already at the
 * top of the list rather than something the presenter has to hunt for.
 */
export const PORTAL_SEEDS: readonly Organization[] = [PORTAL_SEED, ...PORTAL_OTHER_SEEDS];

/**
 * Everything Temelio holds: Agile Six and nothing else.
 *
 * A list of one, and deliberately not padded out to match GrantPortal's. The
 * adapter's universe is whatever `TEMELIO_ORG_ALLOWLIST` names, so in sandbox
 * mode this constant does not decide anything — it is the fixture's seed, and
 * the fixture stands in for a shared external system we are guests on. Adding
 * invented orgs here would mean inventing them in Temelio's database too.
 */
export const TEMELIO_SEEDS: readonly Organization[] = [TEMELIO_SEED];
