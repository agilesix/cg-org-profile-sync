/**
 * `GET /api/compare` against the running systems.
 *
 * The assertions are about the seed's deliberate disagreements, which are the
 * whole point of the demo: GrantPortal's copy of Agile Six's profile and
 * Temelio's agree on who the org is and disagree on where it is and what its
 * website says. Temelio is a vendor behind an adapter rather than a
 * CommonGrants-native system, and nothing here can tell — which is the claim.
 */

import type { APIRequestContext } from "@playwright/test";
import { DEMO_FIELDS } from "@cg-link/org-sync/utils";
import { AGILE_SIX_EIN, PORTAL_SEED, TEMELIO_SEED } from "@cg-link/seed";
import { ADMIN_EMAIL } from "../env.js";
import { expect, LinkApi, rowFor, test, tokenFor } from "../fixtures.js";

/**
 * A Link client that has also signed in to Fluxx.
 *
 * The shared `api` fixture deliberately holds no Fluxx token — its upper-cased
 * register data would be one more opinion on every row the other specs pin —
 * so the one spec here that needs a system holding *less* builds its own.
 */
async function linkWithFluxx(request: APIRequestContext): Promise<LinkApi> {
  return new LinkApi(request, {
    portal: await tokenFor(request, "portal", ADMIN_EMAIL),
    temelio: await tokenFor(request, "temelio", ADMIN_EMAIL),
    fluxx: await tokenFor(request, "fluxx", ADMIN_EMAIL),
  });
}

test("every configured source answers with its own id for the org", async ({ api }) => {
  const result = await api.compare();

  // Asserted as present rather than as the whole list: which systems the
  // registry names is `sources.ts`'s business, and this spec is about what the
  // ones it signed in to answered.
  const ids = result.sources.map((source) => source.id);
  expect(ids).toEqual(expect.arrayContaining(["portal", "temelio", "fluxx"]));

  // Fluxx is configured, and this client never signed in to it — so it reads
  // as not connected, without a request, and the rest of the fan-out goes on.
  const fluxx = result.sources.find((source) => source.id === "fluxx");
  expect(fluxx?.connection).toBe("not-connected");

  const connected = result.sources.filter((source) => source.connection !== "not-connected");
  expect(connected.map((source) => source.id)).toEqual(["portal", "temelio"]);

  for (const source of connected) {
    expect(source.error, `${source.id} did not answer`).toBeUndefined();
    expect(source.orgId, `${source.id} holds no record of the org`).not.toBeNull();
  }

  // Ids are assigned per system, so the same org has one per system. If any
  // two matched, the widget would be reading one system twice.
  const orgIds = connected.map((source) => source.orgId);
  expect(new Set(orgIds).size).toBe(orgIds.length);
});

test("the primary address differs — portal holds Suite 300, temelio Suite 210", async ({ api }) => {
  const row = rowFor(await api.compare(), "addresses.primary");

  expect(row.status).toBe("differs");

  // Temelio is a suite behind: nobody told the funder about the move, which
  // is the drift the demo opens on.
  expect(row.distinctCount).toBe(2);
  expect(row.values.portal).toMatchObject({ street2: "Suite 300" });
  expect(row.values.temelio).toMatchObject({ street2: "Suite 210" });
});

test("the legal name and the EIN agree across both systems", async ({ api }) => {
  const result = await api.compare();

  const name = rowFor(result, "name");
  expect(name.status).toBe("agree");
  expect(name.values.portal).toBe(PORTAL_SEED.name);
  expect(name.values.temelio).toBe(name.values.portal);

  const ein = rowFor(result, "identifiers.org:us:ein.id");
  expect(ein.status).toBe("agree");
  expect(ein.values.portal).toBe(AGILE_SIX_EIN);

  // The adapter normalizes Temelio's stored EIN to the nine bare digits the
  // protocol asks for, so the org matches across systems that spell it
  // differently.
  expect(ein.values.temelio).toBe(AGILE_SIX_EIN);
});

test("the website differs — portal holds the https form, temelio the old http://www one", async ({
  api,
}) => {
  const row = rowFor(await api.compare(), "socials.website");

  expect(row.status).toBe("differs");
  expect(row.distinctCount).toBe(2);
  expect(row.values.portal).toBe(PORTAL_SEED.socials?.website);
  expect(row.values.temelio).toBe(TEMELIO_SEED.socials?.website);
});

test("the email, mission and phone agree between the two writable systems", async ({ api }) => {
  const result = await api.compare();

  // The phone is the leaf, not the object: GrantPortal seeds `isMobile: false`
  // and the adapter's mapping never produces it, so comparing `phones.primary`
  // would report a disagreement about a key nobody typed.
  const expected = {
    "emails.primary": PORTAL_SEED.emails?.primary,
    mission: PORTAL_SEED.mission,
    "phones.primary.number": PORTAL_SEED.phones?.primary.number,
  };

  for (const [path, value] of Object.entries(expected)) {
    const row = rowFor(result, path);

    expect(row.status, path).toBe("agree");
    expect(row.distinctCount, path).toBe(1);
    expect(row.values.portal, path).toBe(value);
    expect(row.values.temelio, path).toBe(value);
  }
});

test("a system holding no email is a gap, not a third opinion", async ({ request }) => {
  const row = rowFor(await (await linkWithFluxx(request)).compare(), "emails.primary");

  // Fluxx republishes the IRS register, which carries no email address. A
  // field two systems hold and a third has never heard of must not count the
  // absent one as a value, or every partial system would look like it was
  // contradicting everybody.
  expect(row.values).not.toHaveProperty("fluxx");
  expect(row.status).toBe("agree");
  expect(row.distinctCount).toBe(1);
  expect(row.values.portal).toBe(PORTAL_SEED.emails?.primary);
});

test("an org no system holds comes back as sources with no record, not an error", async ({
  api,
}) => {
  const result = await api.compare("000000000");

  for (const source of result.sources.filter((s) => s.connection !== "not-connected")) {
    expect(source.error, `${source.id} treated an unknown EIN as a failure`).toBeUndefined();
    expect(source.orgId).toBeNull();
  }

  // Every field is still a row, so the grid has a shape to render. Counted
  // from `DEMO_FIELDS` rather than written out: the library's promise is that
  // adding a field to the demo is one entry there and nothing else, and a
  // literal here would be the "nothing else" that breaks.
  expect(result.fields.map((field) => field.path)).toEqual(DEMO_FIELDS.map((field) => field.path));
  expect(result.fields.every((field) => field.status === "agree")).toBe(true);
});

test("a compare with no registry or id is a 400", async ({ api }) => {
  const response = await api.rawCompare({ id: AGILE_SIX_EIN });

  expect(response.status()).toBe(400);
});
