/**
 * GrantPortal's own profile page, and the edit that starts the demo.
 *
 * The widget's specs all begin from the seed, so nothing else proves that a
 * change made *on a system* — by someone typing into that system's own form,
 * with no token and no Link involved — is what the comparison then reads. This
 * is the hop the demo opens with.
 */

import type { Page } from "@playwright/test";
import { PORTAL_ORG_ID, PORTAL_SEED } from "@cg-link/seed";
import { PORTAL_ORIGIN } from "../env.js";
import { expect, rowFor, test, valueHeldBy } from "../fixtures.js";

/** GrantPortal's profile page for the demo org. */
const PORTAL_PROFILE = `${PORTAL_ORIGIN}/orgs/${PORTAL_ORG_ID}`;

/**
 * Open a profile page and wait for the browser to have taken it over.
 *
 * The form is a plain `POST` and works without JavaScript, but the page is
 * server-rendered and SvelteKit's router hydrates over it — so a submit
 * clicked in that window starts a navigation the router then takes over
 * mid-flight, and the result is a save that occasionally goes missing.
 * `data-ready` is published on mount, the same way the widget does it.
 */
async function openProfile(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await expect(page.getByTestId("profile")).toHaveAttribute("data-ready", "true");
}

test("an edit on GrantPortal's page is what Link's comparison then reads", async ({
  page,
  api,
}) => {
  await openProfile(page, PORTAL_PROFILE);

  await page.getByTestId("input-street2").fill("Suite 400");
  await page.getByTestId("save").click();

  // The system's own sentence, and the re-render showing what it stored.
  await expect(page.getByTestId("save-message")).toContainText("Change applied");
  await expect(page.getByTestId("input-street2")).toHaveValue("Suite 400");

  const row = rowFor(await api.compare(), "addresses.primary");

  expect(valueHeldBy(row, "portal")).toMatchObject({ street2: "Suite 400" });
  expect(row.status).toBe("differs");
});

test("a change the schema refuses shows the system's message and stores nothing", async ({
  page,
  api,
}) => {
  await openProfile(page, PORTAL_PROFILE);

  // An organization has to have a legal name, so emptying the box is a change
  // the system declines — the beat that proves the page is behind the same
  // rules as the route rather than writing whatever it is handed.
  await page.getByTestId("input-name").fill("");
  await page.getByTestId("save").click();

  await expect(page.getByTestId("save-message")).toContainText("invalid");
  await expect(page.getByTestId("input-name")).toHaveValue(PORTAL_SEED.name);

  const row = rowFor(await api.compare(), "name");

  expect(valueHeldBy(row, "portal")).toBe(PORTAL_SEED.name);
});

test("a reset puts the page back to the seed", async ({ page, request }) => {
  await openProfile(page, PORTAL_PROFILE);

  await page.getByTestId("input-street2").fill("Suite 400");
  await page.getByTestId("save").click();
  await expect(page.getByTestId("save-message")).toContainText("Change applied");

  await request.post(`${PORTAL_ORIGIN}/__test/reset`);

  // Loaded afresh rather than reloaded. A reload is a history navigation, and
  // Chromium restores what was typed into a form across one — deliberately, so
  // a refresh does not lose your work — which would put "Suite 400" back into
  // the box over the seed value the server just rendered. Intermittently: it
  // depends on whether restoration or hydration lands last. Going away and
  // back is a new document, with nothing to restore.
  await page.goto(PORTAL_ORIGIN);
  await openProfile(page, PORTAL_PROFILE);

  await expect(page.getByTestId("input-street2")).toHaveValue("Suite 300");
});

test("the landing page links to the seeded profile", async ({ page }) => {
  await page.goto(PORTAL_ORIGIN);
  await page.getByTestId("profile-link").click();

  await expect(page.getByTestId("profile")).toHaveAttribute("data-ready", "true");
  await expect(page.getByTestId("input-name")).toHaveValue(PORTAL_SEED.name);
});

/**
 * #1190-T7 moves Mission, Email and Phone out of the read-only list and into
 * the form, so a disagreement in one of them can be fixed from the page that
 * holds it rather than only through the widget.
 */
test("Mission, Email and Phone are editable, and none is still in the read-only list", async ({
  page,
}) => {
  await openProfile(page, PORTAL_PROFILE);

  await expect(page.getByTestId("input-mission")).toHaveValue(PORTAL_SEED.mission ?? "");
  await expect(page.getByTestId("input-email")).toHaveValue(PORTAL_SEED.emails?.primary ?? "");
  await expect(page.getByTestId("input-phone")).toHaveValue(
    PORTAL_SEED.phones?.primary?.number ?? "",
  );

  await expect(page.getByTestId("field-mission")).toHaveCount(0);
  await expect(page.getByTestId("field-emails.primary")).toHaveCount(0);
  await expect(page.getByTestId("field-phones.primary.number")).toHaveCount(0);
});

test("an email edit on GrantPortal's page is what Link's comparison then reads", async ({
  page,
  api,
}) => {
  // The edited field is in the form because of #1190-T7, so it is worth
  // proving it travels the same way the address does above.
  await openProfile(page, PORTAL_PROFILE);

  await page.getByTestId("input-email").fill("changed@agile6.com");
  await page.getByTestId("save").click();

  await expect(page.getByTestId("save-message")).toContainText("Change applied");
  await expect(page.getByTestId("input-email")).toHaveValue("changed@agile6.com");

  const row = rowFor(await api.compare(), "emails.primary");

  expect(valueHeldBy(row, "portal")).toBe("changed@agile6.com");

  // Temelio still holds the address both systems shared before the edit, so
  // the edit is what made the row disagree.
  expect(row.status).toBe("differs");
});

test("clearing the email is refused, because a profile cannot hold an empty one", async ({
  page,
}) => {
  // Emptying a box posts `""`, which the action maps to `null` — an RFC 7396
  // delete. For `mission` that clears the field; for this one it cannot.
  // `emails.primary` is *required* inside an optional collection, so deleting
  // the leaf leaves `emails` present and incomplete, and the whole patch is
  // refused. Same outcome as emptying the legal name, reached down a different
  // path — a nested required field rather than a top-level one — which is why
  // it is worth its own case rather than assumed from that one.
  await openProfile(page, PORTAL_PROFILE);

  await page.getByTestId("input-email").fill("");
  await page.getByTestId("save").click();

  await expect(page.getByTestId("save-message")).toContainText("invalid");
  await expect(page.getByTestId("input-email")).toHaveValue(PORTAL_SEED.emails?.primary ?? "");
});

test("a malformed email is refused with the field and the reason, and stores nothing", async ({
  page,
}) => {
  // `emails.primary` is `z.email()`-validated, so this is a change the schema
  // declines before the store is touched — the same beat as the empty-name
  // case above, but on a field that now lives in the form because of #1190-T7.
  await openProfile(page, PORTAL_PROFILE);

  await page.getByTestId("input-email").fill("not-an-email");
  await page.getByTestId("save").click();

  await expect(page.getByTestId("save-message")).toContainText("emails.primary");
  await expect(page.getByTestId("input-email")).toHaveValue(PORTAL_SEED.emails?.primary ?? "");
});
