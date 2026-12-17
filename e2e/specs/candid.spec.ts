/**
 * Candid as a source: read from, never written to.
 *
 * Candid's profile is curated rather than filed, so it holds what Fluxx's
 * register cannot — a phone and an email — and the beat is those leaving
 * Candid for Temelio. Candid itself is never a place a change can go.
 *
 * Its licence asks for attribution wherever its values are on screen, so the
 * browser spec checks the grid says so.
 */
import {
  CANDID_ORG_ID,
  CANDID_SEED,
  FLUXX_ORG_ID,
  PORTAL_ORG_ID,
  TEMELIO_ORG_ID,
} from "@cg-link/seed";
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
 * A Link client holding Candid's token as well as Temelio's.
 *
 * Built here rather than in the shared `api` fixture, as Fluxx's is, so the
 * other API specs keep pinning only the writable systems' disagreements.
 */
async function linkWithCandid(request: APIRequestContext): Promise<LinkApi> {
  return new LinkApi(request, {
    temelio: await tokenFor(request, "temelio", ADMIN_EMAIL),
    candid: await tokenFor(request, "candid", ADMIN_EMAIL),
  });
}

test("Candid's phone and email reach Temelio in one patch", async ({ request }) => {
  const api = await linkWithCandid(request);
  const before = await api.compare();
  const phone = valueHeldBy(rowFor(before, "phones.primary.number"), "candid");
  const email = valueHeldBy(rowFor(before, "emails.primary"), "candid");

  // Read back from the comparison rather than from the seed, so this proves
  // the values came out of the adapter — and they differ from Temelio's, so
  // the sync below changes something.
  expect(phone).toBe(CANDID_SEED.phones?.primary.number);
  expect(email).toBe(CANDID_SEED.emails?.primary);
  expect(valueHeldBy(rowFor(before, "phones.primary.number"), "temelio")).not.toBe(phone);
  expect(valueHeldBy(rowFor(before, "emails.primary"), "temelio")).not.toBe(email);

  const result = await api.sync({
    changes: [
      { path: "phones.primary.number", value: phone },
      { path: "emails.primary", value: email },
    ],
    targets: ["temelio"],
  });

  const temelio = resultFor(result, "temelio");
  expect(temelio.ok).toBe(true);
  expect(temelio.applied).toBe(true);
  expect(temelio.notStored).toEqual([]);

  const after = await api.compare();
  expect(rowFor(after, "phones.primary.number").values.temelio).toBe(phone);
  expect(rowFor(after, "emails.primary").values.temelio).toBe(email);
});

test("Candid is refused as a target without being contacted", async ({ request }) => {
  const api = await linkWithCandid(request);

  const result = await api.sync({
    changes: [{ path: "mission", value: "Anything at all." }],
    targets: ["candid"],
  });

  expect(resultFor(result, "candid").ok).toBe(false);
  expect(rowFor(await api.compare(), "mission").values.candid).toBe(CANDID_SEED.mission);
});

test("embedded in GrantPortal, Candid's values are pushed to Temelio under Candid's attribution", async ({
  page,
}) => {
  await page.goto(`${PORTAL_ORIGIN}/orgs/${PORTAL_ORG_ID}`);
  await expect(page.getByTestId("profile")).toHaveAttribute("data-ready", "true");
  await page.getByTestId("open-link").click();

  const widget = page.frameLocator('[data-testid="cg-link-frame"]');
  await expect(widget.getByTestId("widget")).toHaveAttribute("data-ready", "true");

  await connectInFrame(page, widget, "portal", ADMIN_EMAIL, PORTAL_ORG_ID);
  await connectInFrame(page, widget, "candid", ADMIN_EMAIL, CANDID_ORG_ID);
  await connectInFrame(page, widget, "temelio", ADMIN_EMAIL, TEMELIO_ORG_ID);

  // Candid's licence: wherever its values are on screen, so is this. Only
  // Candid's column carries it.
  const attribution = widget.getByTestId("attribution-candid");
  await expect(attribution).toContainText("Powered by Candid");
  await expect(attribution).toContainText("© 2026 Candid (www.candid.org)");
  await expect(widget.getByTestId("attribution-temelio")).toHaveCount(0);

  await expect(widget.getByTestId("system-candid")).toContainText("pull");
  await expect(widget.getByTestId("system-candid")).not.toContainText("push");

  await widget.getByTestId("pick-phones.primary.number-candid").click();

  // A push from a read-only system: every writable system is offered, the
  // host included, and Candid never.
  await expect(widget.getByTestId("direction")).toHaveAttribute("data-direction", "push");
  await expect(widget.getByTestId("target-temelio")).toBeVisible();
  await expect(widget.getByTestId("target-portal")).toBeVisible();
  await expect(widget.getByTestId("target-candid")).toHaveCount(0);

  await widget.getByTestId("target-portal").uncheck();
  await expect(widget.getByTestId("direction")).toContainText("Push Phone from Candid to Temelio");

  await widget.getByTestId("sync").click();

  await expect(widget.getByTestId("sync-result-temelio")).toHaveAttribute("data-ok", "true");
  await expect(widget.getByTestId("cell-phones.primary.number-temelio")).toContainText(
    String(CANDID_SEED.phones?.primary.number),
  );
});

test("with every system linked, the grid holds four columns and only the writable ones are targets", async ({
  page,
}) => {
  await openWidget(page);

  await connect(page, "portal", ADMIN_EMAIL, PORTAL_ORG_ID);
  await connect(page, "fluxx", ADMIN_EMAIL, FLUXX_ORG_ID);
  await connect(page, "candid", ADMIN_EMAIL, CANDID_ORG_ID);
  await connect(page, "temelio", ADMIN_EMAIL, TEMELIO_ORG_ID);

  for (const id of ["portal", "fluxx", "candid", "temelio"]) {
    await expect(page.getByTestId(`source-${id}`)).toBeVisible();
  }

  // Candid's attribution sits under its own column, and the grid still fits
  // its frame: the last row is reachable by scrolling the grid alone.
  await expect(page.getByTestId("attribution-candid")).toContainText("Powered by Candid");
  await expect(page.getByTestId("attribution-fluxx")).toHaveCount(0);
  await page.getByTestId("row-phones.primary.number").scrollIntoViewIfNeeded();
  await expect(page.getByTestId("row-phones.primary.number")).toBeInViewport();

  // Picks from both read-only systems at once are a push to the writable ones.
  await page.getByTestId("pick-mission-fluxx").click();
  await page.getByTestId("pick-phones.primary.number-candid").click();

  await expect(page.getByTestId("direction")).toHaveAttribute("data-direction", "push");
  await expect(page.getByTestId("target-temelio")).toBeVisible();
  await expect(page.getByTestId("target-portal")).toBeVisible();
  await expect(page.getByTestId("target-fluxx")).toHaveCount(0);
  await expect(page.getByTestId("target-candid")).toHaveCount(0);
});
