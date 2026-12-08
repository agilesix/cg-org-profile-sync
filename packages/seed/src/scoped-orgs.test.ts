import { describe, expect, it } from "vitest";
import { MemoryOrgStore, listOrgs, scopedStore } from "@cg-link/org-sync/server";
import type { Principal } from "@cg-link/org-sync/server";
import { PORTAL_ORG_ID } from "./agile-six.js";
import { DEMO_USERS, grantsFor, roleFor } from "./demo-users.js";
import { PORTAL_SEEDS, TEMELIO_SEEDS } from "./other-orgs.js";

/**
 * What each demo person actually sees when a system lists its organizations.
 *
 * The pieces are all tested separately — `scopedStore` filters, `listOrgs`
 * paginates, `grantsFor` looks a person up — but the demo's claim is about the
 * three of them together: the admin is offered a choice of organizations on
 * GrantPortal, and the portal-only person is offered exactly one there and is a
 * stranger to Temelio.
 *
 * Temelio is listed here through `roleFor` rather than `grantsFor`, the way its
 * adapter decides: the admin gets everything it serves, everyone else nothing.
 *
 * Lives here rather than in `@cg-link/org-sync` because it needs the seeds,
 * and that package cannot import them without the dependency becoming
 * circular. Same reason `compare.test.ts` sits here.
 */

const systems = [
  ["portal", PORTAL_SEEDS],
  ["temelio", TEMELIO_SEEDS],
] as const;

/** What `systemId` grants `email`: the seed's grants, or the adapter's role rule. */
function grantedOn(
  systemId: string,
  email: string,
  seeds: readonly (typeof PORTAL_SEEDS)[number][],
): readonly string[] {
  if (systemId === "temelio") {
    return roleFor(email, DEMO_USERS) === "admin" ? seeds.map((seed) => seed.id) : [];
  }

  return grantsFor(systemId, email, DEMO_USERS);
}

/** The org ids `GET /common-grants/orgs` would return to this person, in order. */
async function listedIdsFor(
  systemId: string,
  email: string,
  seeds: readonly (typeof PORTAL_SEEDS)[number][],
): Promise<string[]> {
  const principal: Principal = { sub: email, orgs: grantedOn(systemId, email, seeds) };
  const store = scopedStore(new MemoryOrgStore(seeds), principal);

  const response = await listOrgs(new URL("https://system.example/common-grants/orgs"), {
    store,
    source: systemId,
  });

  const body = (await response.json()) as { items: { id: string }[] };

  return body.items.map((item) => item.id);
}

describe("listing organizations as each demo person", () => {
  it.each(systems)("offers the admin every organization %s holds", async (systemId, seeds) => {
    const listed = await listedIdsFor(systemId, "admin@example.org", seeds);

    expect(listed).toEqual(seeds.map((seed) => seed.id));
  });

  it.each(systems)(
    "lists the admin's organizations with Agile Six first on %s",
    async (systemId, seeds) => {
      const listed = await listedIdsFor(systemId, "admin@example.org", seeds);

      expect(listed[0]).toBe(seeds[0]?.id);
    },
  );

  it("offers the portal-only person just their one organization on GrantPortal", async () => {
    const listed = await listedIdsFor("portal", "portal-only@example.org", PORTAL_SEEDS);

    expect(listed).toEqual([PORTAL_ORG_ID]);
  });

  it("offers the portal-only person nothing at all on Temelio", async () => {
    const listed = await listedIdsFor("temelio", "portal-only@example.org", TEMELIO_SEEDS);

    // Not an error and not a refusal: Temelio simply has no organization of
    // theirs on file, which is the beat the whole of #1188 turns on.
    expect(listed).toEqual([]);
  });

  it.each(systems)("offers someone nobody has heard of nothing on %s", async (systemId, seeds) => {
    const listed = await listedIdsFor(systemId, "nobody@example.org", seeds);

    expect(listed).toEqual([]);
  });
});
