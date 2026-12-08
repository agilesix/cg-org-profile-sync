/**
 * The isolation the rest of the suite is built on.
 *
 * Every other spec assumes `POST /__test/reset` really put the systems back,
 * but none of them prove it: the fixture only checks that the route answered
 * 200, and a reset that returned 200 while doing nothing would show up much
 * later as some unrelated assertion failing in whichever spec happened to run
 * after a mutation. Worse, the compare specs sort ahead of the sync specs, so
 * on a cold run nothing has written anything by the time they read — a dead
 * reset would sail through a whole first run untouched.
 *
 * These two tests are ordered on purpose: the first writes, the second reads.
 * Playwright runs tests within a file in declaration order, so the second only
 * sees the seed again if the fixture between them did its job.
 */

import { PORTAL_SEED, TEMELIO_SEED } from "@cg-link/seed";
import { expect, rowFor, test, valueHeldBy } from "../fixtures.js";

test("a spec can move temelio off its seed", async ({ api }) => {
  const before = rowFor(await api.compare(), "addresses.primary");

  await api.sync({
    changes: [{ path: "addresses.primary", value: valueHeldBy(before, "portal") }],
    targets: ["temelio"],
  });

  // Asserted on temelio's own value rather than on the row agreeing: the row
  // reads every system that answered, so its status says as much about the
  // others as about whether this one write landed.
  const after = rowFor(await api.compare(), "addresses.primary");
  expect(valueHeldBy(after, "temelio")).toEqual(PORTAL_SEED.addresses?.primary);
});

test("and the next spec still starts from the seed", async ({ api }) => {
  const row = rowFor(await api.compare(), "addresses.primary");

  // The write above is gone. If this reads Suite 300, the reset route answered
  // 200 without re-seeding, and every other spec in the suite is only passing
  // because of the order it happens to run in. Temelio is the system worth
  // proving this on: its reset puts back a fake of someone else's API rather
  // than an in-memory store of our own, so it is the one most able to drift.
  expect(valueHeldBy(row, "temelio")).toEqual(TEMELIO_SEED.addresses?.primary);
  expect(row.values.temelio).toMatchObject({ street2: "Suite 210" });
  expect(row.status).toBe("differs");
});
