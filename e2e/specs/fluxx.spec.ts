/**
 * Fluxx Open Exchange as a source: read from, never written to.
 *
 * The public register is where a nonprofit's profile can be filled in from
 * without anyone typing it, so the beat is values leaving Fluxx for a system
 * that holds a hand-kept copy — Temelio here — while Fluxx itself is never a
 * place a change can go.
 *
 * The browser spec runs embedded in GrantPortal, because that is where the
 * direction rule used to stop this: picks from one other system on a host's
 * page were a pull, offered to the host alone. Picks from a read-only system
 * are a push instead, so Temelio is offered too.
 */

import { FLUXX_ORG_ID, FLUXX_SEED, PORTAL_ORG_ID, TEMELIO_ORG_ID } from "@cg-link/seed";
import { ADMIN_EMAIL, PORTAL_ORIGIN } from "../env.js";
import type { APIRequestContext } from "@playwright/test";
import {
  connect,
  connectInFrame,
  expect,
  LinkApi,
  openWidget,
  resultFor,
  rowFor,
  test,
  tokenFor,
  valueHeldBy,
} from "../fixtures.js";

/**
 * A Link client holding Fluxx's token as well as Temelio's.
 *
 * Built here rather than in the shared `api` fixture: the other API specs pin
 * the seed's disagreements between the three writable systems, and Fluxx's
 * upper-cased register data would be a fourth opinion on every one of them.
 */
async function linkWithFluxx(request: APIRequestContext): Promise<LinkApi> {
  return new LinkApi(request, {
    temelio: await tokenFor(request, "temelio", ADMIN_EMAIL),
    fluxx: await tokenFor(request, "fluxx", ADMIN_EMAIL),
  });
}

test("Fluxx's mission and website reach Temelio in one patch", async ({ request }) => {
  const api = await linkWithFluxx(request);
  const before = await api.compare();
  const mission = valueHeldBy(rowFor(before, "mission"), "fluxx");
  const website = valueHeldBy(rowFor(before, "socials.website"), "fluxx");

  // Read back from the comparison rather than from the seed, so this proves
  // the values came out of the adapter — and they differ from Temelio's, so
  // the sync below changes something.
  expect(mission).toBe(FLUXX_SEED.mission);
  expect(website).toBe(FLUXX_SEED.socials?.website);
  expect(valueHeldBy(rowFor(before, "socials.website"), "temelio")).not.toBe(website);

  const result = await api.sync({
    changes: [
      { path: "mission", value: mission },
      { path: "socials.website", value: website },
    ],
    targets: ["temelio"],
  });

  const temelio = resultFor(result, "temelio");
  expect(temelio.ok).toBe(true);
  expect(temelio.applied).toBe(true);
  expect(temelio.notStored).toEqual([]);

  const after = await api.compare();
  expect(rowFor(after, "mission").values.temelio).toBe(mission);
  expect(rowFor(after, "socials.website").values.temelio).toBe(website);
});

test("a name from Fluxx is reported as not stored at Temelio, as any name is", async ({
  request,
}) => {
  const api = await linkWithFluxx(request);

  // Temelio will not let a funder rename a grantee. Where the value came from
  // changes nothing about that: the adapter drops it and says so.
  const result = await api.sync({
    changes: [{ path: "name", value: "AGILE SIX APPLICATIONS INC" }],
    targets: ["temelio"],
  });

  const temelio = resultFor(result, "temelio");
  expect(temelio.ok).toBe(true);
  expect(temelio.notStored).toEqual(["name"]);
});

test("Fluxx is refused as a target without being contacted", async ({ request }) => {
  const api = await linkWithFluxx(request);

  // `write: false` in the registry, so `syncToTargets` refuses it before any
  // request — the adapter has no PATCH route to answer one anyway.
  const result = await api.sync({
    changes: [{ path: "mission", value: "Anything at all." }],
    targets: ["fluxx"],
  });

  expect(resultFor(result, "fluxx").ok).toBe(false);
  expect(rowFor(await api.compare(), "mission").values.fluxx).toBe(FLUXX_SEED.mission);
});

test("embedded in GrantPortal, Fluxx's values are pushed to Temelio and Fluxx is never a target", async ({
  page,
}) => {
  await page.goto(`${PORTAL_ORIGIN}/orgs/${PORTAL_ORG_ID}`);
  await expect(page.getByTestId("profile")).toHaveAttribute("data-ready", "true");
  await page.getByTestId("open-link").click();

  const widget = page.frameLocator('[data-testid="cg-link-frame"]');
  await expect(widget.getByTestId("widget")).toHaveAttribute("data-ready", "true");

  await connectInFrame(page, widget, "portal", ADMIN_EMAIL, PORTAL_ORG_ID);
  await connectInFrame(page, widget, "fluxx", ADMIN_EMAIL, FLUXX_ORG_ID);
  await connectInFrame(page, widget, "temelio", ADMIN_EMAIL, TEMELIO_ORG_ID);

  // The chip says what linking Fluxx is for: its values can be taken, and
  // nothing is sent back.
  await expect(widget.getByTestId("system-fluxx")).toContainText("pull");
  await expect(widget.getByTestId("system-fluxx")).not.toContainText("push");

  // Fluxx holds no email or phone. Those rows read as the other systems'
  // agreement or disagreement, never as Fluxx contradicting anyone.
  await expect(widget.getByTestId("pick-emails.primary-fluxx")).toHaveCount(0);
  await expect(widget.getByTestId("row-phones.primary.number")).toHaveAttribute(
    "data-status",
    "agree",
  );

  await widget.getByTestId("pick-mission-fluxx").click();
  await widget.getByTestId("pick-socials.website-fluxx").click();

  // A push, not a pull: on a host's page, picks from one other system would
  // otherwise be offered to the host alone.
  await expect(widget.getByTestId("direction")).toHaveAttribute("data-direction", "push");
  await expect(widget.getByTestId("direction")).toContainText("Push 2 fields from Fluxx to");
  await expect(widget.getByTestId("target-temelio")).toBeVisible();
  await expect(widget.getByTestId("target-portal")).toBeVisible();
  await expect(widget.getByTestId("target-fluxx")).toHaveCount(0);

  // Temelio only: the host is offered, and leaving it out is the person's call.
  await widget.getByTestId("target-portal").uncheck();
  await expect(widget.getByTestId("direction")).toContainText(
    "Push 2 fields from Fluxx to Temelio",
  );

  await widget.getByTestId("sync").click();

  const result = widget.getByTestId("sync-result-temelio");
  await expect(result).toHaveAttribute("data-ok", "true");
  await expect(result).toContainText("pushed to");
  await expect(widget.getByTestId("sync-result-portal")).toHaveCount(0);

  await expect(widget.getByTestId("cell-mission-temelio")).toContainText(
    String(FLUXX_SEED.mission),
  );
  await expect(widget.getByTestId("cell-socials.website-temelio")).toContainText(
    String(FLUXX_SEED.socials?.website),
  );
});

test("unreachable from any target list even when every other system is picked from", async ({
  page,
}) => {
  // Standalone and from the writable side: GrantPortal's value is a push to
  // every writable system, which Fluxx is not.
  await openWidget(page);

  await connect(page, "portal", ADMIN_EMAIL, PORTAL_ORG_ID);
  await connect(page, "fluxx", ADMIN_EMAIL, FLUXX_ORG_ID);
  await connect(page, "temelio", ADMIN_EMAIL, TEMELIO_ORG_ID);

  await page.getByTestId("pick-mission-portal").click();

  await expect(page.getByTestId("target-temelio")).toBeVisible();
  await expect(page.getByTestId("target-fluxx")).toHaveCount(0);
});
