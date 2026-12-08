/**
 * `POST /api/sync` against the running systems.
 *
 * The two cases that matter are a change a system stores and a change it
 * declines: the demo's claim is that one protocol-shaped patch reaches several
 * systems, and that a system which keeps only part of it says so rather than
 * failing. Each spec re-compares afterwards, because a sync that reports `ok`
 * without the next read agreeing has proven nothing.
 */

import { AGILE_SIX_EIN, PORTAL_SEED, TEMELIO_ORG_ID } from "@cg-link/seed";
import { ADMIN_EMAIL, EIN_REGISTRY, TEMELIO_ORIGIN } from "../env.js";
import { expect, resultFor, rowFor, test, tokenFor, valueHeldBy } from "../fixtures.js";

test("pushing portal's address to temelio settles that disagreement", async ({ api }) => {
  const before = rowFor(await api.compare(), "addresses.primary");
  expect(before.status).toBe("differs");

  // Pinned against the seed, not just "whatever portal said". `valueHeldBy`
  // catches an absent value; this catches a wrong one, so the spec cannot
  // quietly end up proving that portal's mistake reached temelio intact.
  const chosen = valueHeldBy(before, "portal");
  expect(chosen).toEqual(PORTAL_SEED.addresses?.primary);

  // One merge patch, to a vendor behind an adapter that translates it into a
  // call shaped nothing like one. Neither Link nor this spec can tell, which
  // is the whole claim.
  const sync = await api.sync({
    changes: [{ path: "addresses.primary", value: chosen }],
    targets: ["temelio"],
  });

  const temelio = resultFor(sync, "temelio");
  expect(temelio.ok, temelio.message).toBe(true);
  expect(temelio.status).toBe(200);
  expect(temelio.applied, temelio.message).toBe(true);

  const after = rowFor(await api.compare(), "addresses.primary");
  expect(valueHeldBy(after, "temelio")).toEqual(chosen);
  expect(after.values.temelio).toMatchObject({ street2: "Suite 300" });
  expect(after.status).toBe("agree");
  expect(after.distinctCount).toBe(1);
});

test("pushing a value a system already holds is accepted, so a demo can be run twice", async ({
  api,
}) => {
  const before = rowFor(await api.compare(), "addresses.primary");
  const chosen = valueHeldBy(before, "portal");

  await api.sync({ changes: [{ path: "addresses.primary", value: chosen }], targets: ["temelio"] });

  // The same push again. Nothing has changed, so the adapter has nothing to
  // send — but it must still report success rather than failing or reporting a
  // change it did not make. A presenter re-running the demo, or clicking Sync
  // twice, should not have to care which of those they just did.
  const second = await api.sync({
    changes: [{ path: "addresses.primary", value: chosen }],
    targets: ["temelio"],
  });
  const result = resultFor(second, "temelio");

  expect(result.ok, result.message).toBe(true);

  const after = rowFor(await api.compare(), "addresses.primary");
  expect(valueHeldBy(after, "temelio")).toEqual(chosen);
});

test("pushing a changed legal name to temelio comes back as not stored", async ({ api }) => {
  const name = rowFor(await api.compare(), "name");
  const held = valueHeldBy(name, "portal");

  // A *different* name, deliberately. Both systems already agree on this
  // one, so pushing it unchanged would land trivially — the snapshot would
  // hold the value whether or not the vendor took the write, and the case
  // would pass while proving nothing.
  const renamed = `${String(held)} (renamed)`;

  const sync = await api.sync({
    changes: [{ path: "name", value: renamed }],
    targets: ["temelio"],
  });

  // A funder cannot rename a grantee through the vendor's API. The adapter is
  // asked anyway and reports what happened rather than failing: `ok` is about
  // the request and `applied` about the outcome, and this is exactly where the
  // two come apart. It is the adapter's own answer rather than Link's
  // prediction, which matters most here: the vendor answers 200 to a rename
  // and stores nothing, so only reading the record back can tell.
  //
  // #1191-T2 used to refuse this before sending, which meant unpicking the
  // value or dropping the system to send anything else. The guard was right
  // that a silent partial send is a surprise; the cure cost more than it saved.
  const result = resultFor(sync, "temelio");
  expect(result.ok).toBe(true);
  expect(result.applied).toBe(false);
  expect(result.notStored).toEqual(["name"]);
  expect(result.message).toContain("name");

  // And the rename really went nowhere.
  expect(valueHeldBy(rowFor(await api.compare(), "name"), "temelio")).toBe(held);
});

test("the adapter still declines a rename itself when patched directly", async ({
  api,
  request,
}) => {
  // The other half of the claim above. Link's denylist is a copy, and a copy
  // can be wrong; what makes copying safe is that the adapter enforces the
  // rule itself, proven against the system rather than through Link, and
  // turns the vendor's silence about a rename into a sentence of its own.
  const token = await tokenFor(request, "temelio", ADMIN_EMAIL);
  const before = rowFor(await api.compare(), "name");
  const chosen = valueHeldBy(before, "portal");

  const response = await request.patch(`${TEMELIO_ORIGIN}/common-grants/orgs/${TEMELIO_ORG_ID}`, {
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/merge-patch+json",
    },
    data: { name: `${chosen} (renamed)` },
  });

  expect(response.status()).toBe(200);

  const body = (await response.json()) as { message: string };
  expect(body.message).toContain("name");
  expect(body.message).toContain("does not store");

  // And the rename really went nowhere.
  expect(valueHeldBy(rowFor(await api.compare(), "name"), "temelio")).toBe(chosen);
});

test("a sync reaching every target reports each one separately", async ({ api }) => {
  const sync = await api.sync({
    changes: [
      {
        path: "addresses.primary",
        value: valueHeldBy(rowFor(await api.compare(), "addresses.primary"), "portal"),
      },
    ],
    targets: ["portal", "temelio"],
  });

  expect(sync.results.map((result) => result.id)).toEqual(["portal", "temelio"]);
  expect(sync.results.every((result) => result.ok)).toBe(true);
});

test("two fields travel to one target in a single patch, and both land", async ({ api }) => {
  const before = await api.compare();
  const address = valueHeldBy(rowFor(before, "addresses.primary"), "portal");
  const website = valueHeldBy(rowFor(before, "socials.website"), "portal");

  // Worth pinning: Temelio starts out disagreeing with portal about both, so
  // the assertions below are about values that actually moved.
  expect(valueHeldBy(rowFor(before, "addresses.primary"), "temelio")).not.toEqual(address);
  expect(valueHeldBy(rowFor(before, "socials.website"), "temelio")).not.toEqual(website);

  const sync = await api.sync({
    changes: [
      { path: "addresses.primary", value: address },
      { path: "socials.website", value: website },
    ],
    targets: ["temelio"],
  });

  // One row, not two. Temelio was asked once and answered once, and that one
  // answer covers both changes — and it is a vendor behind an adapter, so the
  // single patch became whatever call its own API takes.
  expect(sync.results).toHaveLength(1);

  const temelio = resultFor(sync, "temelio");
  expect(temelio.ok, temelio.message).toBe(true);
  expect(temelio.applied, temelio.message).toBe(true);

  const after = await api.compare();
  expect(valueHeldBy(rowFor(after, "addresses.primary"), "temelio")).toEqual(address);
  expect(valueHeldBy(rowFor(after, "socials.website"), "temelio")).toEqual(website);
});

test("the three fields #1190-T6 added reach the vendor in one patch", async ({ api }) => {
  // GrantPortal and Temelio agree on all three in the seed, so new values are
  // sent rather than GrantPortal's own: a push of something Temelio already
  // holds would pass whether or not the adapter's mapping carried it.
  const changes = [
    { path: "mission", value: "A mission typed for this spec." },
    { path: "emails.primary", value: "spec@agile6.com" },
    { path: "phones.primary.number", value: "619-555-0199" },
  ];

  const sync = await api.sync({ changes, targets: ["temelio"] });
  const temelio = resultFor(sync, "temelio");

  expect(temelio.ok, temelio.message).toBe(true);
  expect(temelio.applied, temelio.message).toBe(true);
  expect(temelio.notStored).toEqual([]);

  // Read back through the adapter, which re-maps the vendor's record: a field
  // `toMetadataPatch` dropped on the way in would come back as the seed.
  const after = await api.compare();

  for (const { path, value } of changes) {
    expect(valueHeldBy(rowFor(after, path), "temelio")).toBe(value);
  }
});

test("a push fills a field the target holds nothing for", async ({ api }) => {
  // Cleared first, since every writable seed holds a mission. `null` is how
  // RFC 7396 spells "remove this", so this is the same request a person makes
  // when they want a field gone.
  const cleared = resultFor(
    await api.sync({ changes: [{ path: "mission", value: null }], targets: ["temelio"] }),
    "temelio",
  );
  expect(cleared.ok, cleared.message).toBe(true);

  // A gap, not a disagreement: Temelio drops out of the row rather than being
  // counted as a second opinion.
  const gap = rowFor(await api.compare(), "mission");
  expect(gap.values).not.toHaveProperty("temelio");
  expect(gap.status).toBe("agree");

  const mission = valueHeldBy(gap, "portal");
  const filled = resultFor(
    await api.sync({ changes: [{ path: "mission", value: mission }], targets: ["temelio"] }),
    "temelio",
  );
  expect(filled.applied, filled.message).toBe(true);

  expect(valueHeldBy(rowFor(await api.compare(), "mission"), "temelio")).toBe(mission);
});

test("a target that cannot store one of two picks still keeps the other", async ({ api }) => {
  const before = await api.compare();
  const address = valueHeldBy(rowFor(before, "addresses.primary"), "portal");
  const name = valueHeldBy(rowFor(before, "name"), "portal");
  const temelioAddress = valueHeldBy(rowFor(before, "addresses.primary"), "temelio");

  // A changed name, for the same reason as the rename case above: an
  // unchanged one would land trivially and prove nothing about the drop.
  const renamed = `${String(name)} (renamed)`;

  const sync = await api.sync({
    changes: [
      { path: "addresses.primary", value: address },
      { path: "name", value: renamed },
    ],
    targets: ["temelio"],
  });

  // Temelio keeps the address and drops the name, and says which. This used
  // to cost the sender both: one unstorable field refused the whole patch,
  // and the only way to move the address was to unpick the name first.
  // `applied: false` still says "not everything landed" — `notStored` is what
  // turns that into something a person can read.
  const temelio = resultFor(sync, "temelio");
  expect(temelio.ok).toBe(true);
  expect(temelio.applied).toBe(false);
  expect(temelio.notStored).toEqual(["name"]);

  const after = await api.compare();
  expect(valueHeldBy(rowFor(after, "addresses.primary"), "temelio")).toEqual(address);
  expect(valueHeldBy(rowFor(after, "addresses.primary"), "temelio")).not.toEqual(temelioAddress);
  expect(valueHeldBy(rowFor(after, "name"), "temelio")).toBe(name);
});

test("a repeated path is a 400", async ({ api }) => {
  const response = await api.rawSync({
    registry: EIN_REGISTRY,
    id: AGILE_SIX_EIN,
    changes: [
      { path: "name", value: PORTAL_SEED.name },
      { path: "name", value: "Something else entirely" },
    ],
    targets: ["temelio"],
  });

  // Two values for one field describe two different outcomes depending on
  // which is applied last, so the request is refused rather than resolved by
  // an ordering nothing in the UI made visible.
  expect(response.status()).toBe(400);

  const after = rowFor(await api.compare(), "name");
  expect(valueHeldBy(after, "temelio")).not.toBe("Something else entirely");
});

test("an empty changes list is a 400", async ({ api }) => {
  const response = await api.rawSync({
    registry: EIN_REGISTRY,
    id: AGILE_SIX_EIN,
    changes: [],
    targets: ["temelio"],
  });

  expect(response.status()).toBe(400);
});

test("a target that is not in the registry fails on its own row", async ({ api }) => {
  const sync = await api.sync({
    changes: [{ path: "name", value: PORTAL_SEED.name }],
    targets: ["portal", "nowhere"],
  });

  expect(resultFor(sync, "portal").ok).toBe(true);

  const missing = resultFor(sync, "nowhere");
  expect(missing.ok).toBe(false);
  expect(missing.status).toBeNull();
});

test("a path outside DEMO_FIELDS is a 400", async ({ api }) => {
  // `yearFounded` rather than `mission`, which was the example here until
  // #1190-T6 put mission in the list. A real path the demo deliberately does
  // not compare is what this case needs: an invented one would only prove that
  // nonsense is refused, which is a weaker claim than the list being the rule.
  const response = await api.rawSync({
    registry: EIN_REGISTRY,
    id: AGILE_SIX_EIN,
    changes: [{ path: "yearFounded", value: "1999" }],
    targets: ["temelio"],
  });

  expect(response.status()).toBe(400);

  // And nothing moved.
  const yearFounded = (await api.compare()).fields.find((field) => field.path === "yearFounded");
  expect(yearFounded).toBeUndefined();
});

test("a body missing its targets is a 400", async ({ api }) => {
  const response = await api.rawSync({
    registry: EIN_REGISTRY,
    id: AGILE_SIX_EIN,
    changes: [{ path: "name", value: PORTAL_SEED.name }],
  });

  expect(response.status()).toBe(400);
});

test("a body that is not JSON at all is a 400", async ({ api }) => {
  const response = await api.rawSync("this is not JSON");

  expect(response.status()).toBe(400);
});
