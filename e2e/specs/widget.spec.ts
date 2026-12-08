/**
 * The widget itself, driven in a browser against the running systems.
 *
 * The API specs already prove the data moves; these prove a person can make it
 * move. That is a different claim, and it is the one the demo is judged on:
 * the drift is visible without reading JSON, one click chooses the correct
 * value, and the sentence a system returns when it declines a field reaches
 * the screen instead of being swallowed.
 *
 * Selectors are `data-testid` throughout, so restyling the grid cannot turn
 * into a red suite. The reset fixture is automatic, so each test starts from
 * the seed even though none of them ask for `api`.
 */

import {
  AGILE_SIX_EIN,
  FLUXX_ORG_ID,
  PORTAL_ORG_ID,
  PORTAL_SEED,
  TEMELIO_ORG_ID,
  TEMELIO_SEED,
} from "@cg-link/seed";
import { DEMO_FIELDS } from "@cg-link/org-sync/utils";
import type { Page } from "@playwright/test";
import { connect, expect, openWidget, test } from "../fixtures.js";
import { ADMIN_EMAIL, PORTAL_ORIGIN } from "../env.js";

/**
 * A seed value the assertions below are meaningless without.
 *
 * `toContainText("")` passes against anything, so a seed that quietly lost its
 * website would turn the website spec into a test of nothing. Throwing at
 * import time fails the whole file with the reason instead — the same trap
 * `fixtures.ts:valueHeldBy` exists to close, one level up.
 */
function required(value: string | undefined, what: string): string {
  if (!value) {
    throw new Error(`the seed no longer carries ${what}, so this spec cannot assert on it`);
  }

  return value;
}

const PORTAL_ADDRESS = PORTAL_SEED.addresses?.primary;
const PORTAL_STREET2 = required(PORTAL_ADDRESS?.street2, "portal's suite number");
const PORTAL_WEBSITE = required(PORTAL_SEED.socials?.website, "portal's website");
const TEMELIO_STREET2 = required(
  TEMELIO_SEED.addresses?.primary?.street2,
  "temelio's suite number",
);
const TEMELIO_WEBSITE = required(TEMELIO_SEED.socials?.website, "temelio's website");

/** A legal name neither system holds, for the one change Temelio refuses. */
const RENAMED = `${PORTAL_SEED.name} (renamed)`;

/**
 * Open the widget and sign in to both writable systems as the admin.
 *
 * Every test below is about the grid, and there is no grid until something is
 * connected — Link holds no credentials of its own. The tokens are obtained
 * through each system's real flow rather than injected, so what these specs go
 * on to prove about reading and writing is something the systems allowed, not
 * something the fixture arranged.
 */
async function openConnected(page: Page): Promise<void> {
  await openWidget(page);
  await connect(page, "portal", ADMIN_EMAIL, PORTAL_ORG_ID);
  await connect(page, "temelio", ADMIN_EMAIL, TEMELIO_ORG_ID);
}

/**
 * Sign in to Fluxx as well.
 *
 * `openConnected` stops at the two writable systems because most of the
 * grid's beats are about a value moving between them. The tests using this
 * one need a system that holds less than the others, or a third column.
 */
async function openWithFluxx(page: Page): Promise<void> {
  await openConnected(page);
  await connect(page, "fluxx", ADMIN_EMAIL, FLUXX_ORG_ID);
}

/**
 * Rename the org on GrantPortal's own page, before the widget is opened.
 *
 * Both systems seed the same legal name, so there is no rename to push until
 * someone makes one — and the profile page is where a person would. Waits for
 * `data-ready` first, because a submit clicked before hydration can go missing.
 */
async function renameOnPortal(page: Page): Promise<void> {
  await page.goto(`${PORTAL_ORIGIN}/orgs/${PORTAL_ORG_ID}`);
  await expect(page.getByTestId("profile")).toHaveAttribute("data-ready", "true");
  await page.getByTestId("input-name").fill(RENAMED);
  await page.getByTestId("save").click();
  await expect(page.getByTestId("save-message")).toContainText("Change applied");
}

test("the grid opens on the seeded org, with the address and website rows marked as the disagreements", async ({
  page,
}) => {
  await openConnected(page);

  // The organization is named in the header now, not typed into a field: it
  // was chosen in the modal, and one organization is linked at a time.
  await expect(page.getByTestId("linked-org")).toContainText(PORTAL_SEED.name);
  await expect(page.getByTestId("linked-org")).toContainText(AGILE_SIX_EIN);

  // One column per connected system, named as the registry names it.
  await expect(page.getByTestId("source-portal")).toContainText("GrantPortal");
  await expect(page.getByTestId("source-temelio")).toContainText("Temelio");

  // One row per compared field — counted off `DEMO_FIELDS` rather than
  // written as 7, since the library's promise is that adding a field to the
  // demo is one entry there and nothing else. Seven of them as of #1190-T6.
  await expect(page.locator('[data-testid^="row-"]')).toHaveCount(DEMO_FIELDS.length);

  // The ones that differ are the address and the website. GrantPortal holds
  // the current suite and the current site; Temelio is a suite behind and
  // still on the old `http://www.` form.
  await expect(page.getByTestId("row-addresses.primary")).toHaveAttribute("data-status", "differs");
  await expect(page.getByTestId("row-socials.website")).toHaveAttribute("data-status", "differs");
  await expect(page.getByTestId("row-name")).toHaveAttribute("data-status", "agree");
  await expect(page.getByTestId("row-identifiers.org:us:ein.id")).toHaveAttribute(
    "data-status",
    "agree",
  );

  // Nothing was invented to make these drift, so they are the demo's example
  // of fields two systems simply agree about.
  for (const path of ["mission", "emails.primary", "phones.primary.number"]) {
    await expect(page.getByTestId(`row-${path}`)).toHaveAttribute("data-status", "agree");
  }

  // Rendered as a line someone can read, not as a JSON blob.
  await expect(page.getByTestId("cell-addresses.primary-portal")).toContainText(
    [
      PORTAL_ADDRESS?.street1,
      PORTAL_STREET2,
      `${PORTAL_ADDRESS?.city}, ${PORTAL_ADDRESS?.stateOrProvince}`,
      PORTAL_ADDRESS?.postalCode,
    ].join(", "),
  );
  await expect(page.getByTestId("cell-addresses.primary-temelio")).toContainText(TEMELIO_STREET2);
  await expect(page.getByTestId("cell-socials.website-portal")).toContainText(PORTAL_WEBSITE);
  await expect(page.getByTestId("cell-socials.website-temelio")).toContainText(TEMELIO_WEBSITE);

  // Nothing is chosen yet, so there is nothing to send.
  await expect(page.getByTestId("prompt")).toBeVisible();
  await expect(page.getByTestId("sync")).toBeHidden();
});

test("a system that holds no value for a field reads as a gap, not a conflict", async ({
  page,
}) => {
  await openWithFluxx(page);

  // Fluxx republishes the IRS register, which carries no email address. A
  // field two systems hold and a third has never heard of has to read as a
  // gap — otherwise every partial system would look like it was contradicting
  // everybody.
  await expect(page.getByTestId("row-emails.primary")).toHaveAttribute("data-status", "agree");
  await expect(page.getByTestId("cell-emails.primary-fluxx")).toHaveAttribute("data-held", "false");
  await expect(page.getByTestId("cell-emails.primary-temelio")).toHaveAttribute(
    "data-held",
    "true",
  );
});

test("choosing portal's address and syncing turns the row from differs to agree", async ({
  page,
}) => {
  await openConnected(page);

  const row = page.getByTestId("row-addresses.primary");
  await expect(row).toHaveAttribute("data-status", "differs");

  await page.getByTestId("pick-addresses.primary-portal").click();

  // The pick is visible in the grid and echoed in the panel, and every other
  // system that holds a record is offered as a target. Temelio is a checkbox
  // like any other: nothing on this screen says it is a proxy over a vendor's
  // own API rather than a system that speaks the protocol, and nothing should.
  await expect(page.getByTestId("cell-addresses.primary-portal")).toHaveAttribute(
    "data-selected",
    "true",
  );
  await expect(page.getByTestId("selection")).toContainText(PORTAL_STREET2);
  await expect(page.getByTestId("selection")).toContainText("GrantPortal");
  await expect(page.getByTestId("target-temelio")).toBeChecked();

  // Standalone there is no page to pull anything into, so every pick is a push
  // — and the panel says which copy is about to be overwritten rather than
  // leaving it to the word "sync".
  const direction = page.getByTestId("direction");

  await expect(direction).toHaveAttribute("data-direction", "push");
  await expect(direction).toContainText("Push Primary address from GrantPortal to Temelio");

  // The source of the value is never a target — it already holds it.
  await expect(page.getByTestId("target-portal")).toHaveCount(0);

  await page.getByTestId("sync").click();

  const result = page.getByTestId("sync-result-temelio");
  await expect(result).toHaveAttribute("data-ok", "true");
  await expect(result).toHaveAttribute("data-applied", "true");
  await expect(result).toContainText("pushed to");

  // A result line is only published once the grid behind it has been re-read,
  // and a re-read that failed would say so here. Without this the next two
  // assertions could be describing a pre-sync paint.
  await expect(page.getByTestId("problem")).toHaveCount(0);

  await expect(row).toHaveAttribute("data-status", "agree");
  await expect(page.getByTestId("cell-addresses.primary-temelio")).toContainText(PORTAL_STREET2);
});

test("the grid is capped at a fixed height, and its headings stick when it scrolls", async ({
  page,
}) => {
  await openWithFluxx(page);

  const scroller = page.getByTestId("grid-scroller");

  // Seven fields against three systems fit inside the cap today, which is why
  // this does not assert that the grid is scrolling: it asserts the cap is
  // real and the grid is inside it. The scrolling case is pinned where it
  // actually happens — `embedded.spec.ts`, in an overlay that cannot grow.
  const capped = await scroller.evaluate((el) => {
    const max = getComputedStyle(el).maxHeight;

    return {
      max,
      maxPx: Number.parseFloat(max),
      height: el.clientHeight,
      overflows: el.scrollHeight > el.clientHeight,
    };
  });

  expect(capped.max, "the grid has no fixed height at all").not.toBe("none");
  expect(capped.height).toBeLessThanOrEqual(capped.maxPx);

  // Scrolled to the bottom whether or not there is anywhere to go. If the
  // comparison ever outgrows the cap this still holds, and the heading check
  // below is then doing real work rather than reading an unscrolled table.
  await scroller.evaluate((el) => el.scrollTo(0, el.scrollHeight));

  const geometry = await scroller.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const rowOf = (path: string) =>
      el.querySelector(`[data-testid="row-${path}"]`)?.getBoundingClientRect();

    return {
      top: box.top,
      bottom: box.bottom,
      lastRowBottom: rowOf("phones.primary.number")?.bottom,
      headingTop: el.querySelector('[data-testid="source-temelio"]')?.getBoundingClientRect().top,
    };
  });

  // The last row is inside the box — reachable, by scrolling or because it
  // already fits. Geometry rather than visibility: a row scrolled out of a
  // container is still "visible" to Playwright.
  expect(geometry.lastRowBottom, "no phone row in the grid").toBeDefined();
  expect(geometry.lastRowBottom!).toBeLessThanOrEqual(geometry.bottom + 1);

  // And the heading is at the top of the box rather than scrolled away with
  // the rows, which is the point of making it sticky.
  expect(geometry.headingTop, "no Temelio column heading").toBeDefined();
  expect(Math.abs(geometry.headingTop! - geometry.top)).toBeLessThan(2);
});

test("pushing a renamed org to temelio is sent, and reported as not stored", async ({ page }) => {
  await renameOnPortal(page);
  await openConnected(page);

  await expect(page.getByTestId("row-name")).toHaveAttribute("data-status", "differs");
  await page.getByTestId("pick-name-portal").click();

  // Warned up front, but not stopped. The widget knows Temelio will not take a
  // rename — a funder cannot rename a grantee through the vendor's API — and
  // says so while there is still time to change your mind. #1191-T2 used to
  // disable Sync here, which meant unpicking the value or dropping the system
  // to send anything else at all.
  const warning = page.getByTestId("blocked-temelio");
  await expect(warning).toBeVisible();
  await expect(warning).toContainText("Temelio");
  await expect(warning).toContainText("Legal name");
  await expect(page.getByTestId("sync")).toBeEnabled();

  await page.getByTestId("sync").click();

  // It was sent, and Temelio answered. The verdict follows what is actually
  // stored rather than the status code — a system that drops a field still
  // answers 200, which is the silent success this widget exists to expose.
  // Nothing landed here — one pick, and Temelio could not keep it — so this
  // is the outright case rather than the partial one.
  const result = page.getByTestId("sync-result-temelio");
  await expect(result).toHaveAttribute("data-ok", "true");
  await expect(result).toHaveAttribute("data-applied", "false");
  await expect(result).toHaveAttribute("data-partial", "false");
  await expect(result).toContainText("not stored");

  // Named in the row's own words: the person clicked "Legal name", and that is
  // what they should be told about rather than the API's `name`.
  const notStored = page.getByTestId("not-stored-temelio");
  await expect(notStored).toBeVisible();
  await expect(notStored).toContainText("Temelio");
  await expect(notStored).toContainText("Legal name");

  // And the rename really did go nowhere.
  await expect(page.getByTestId("cell-name-portal")).toContainText(RENAMED);
  await expect(page.getByTestId("cell-name-temelio")).not.toContainText(RENAMED);
  await expect(page.getByTestId("row-name")).toHaveAttribute("data-status", "differs");
});

test("a pick a target cannot store no longer costs the picks it can", async ({ page }) => {
  await renameOnPortal(page);
  await openConnected(page);

  // The beat that was impossible before: two picks, one of which Temelio will
  // not keep. It used to refuse both.
  await page.getByTestId("pick-addresses.primary-portal").click();
  await page.getByTestId("pick-name-portal").click();

  await expect(page.getByTestId("sync")).toBeEnabled();
  await page.getByTestId("sync").click();

  // "Partly stored", not "not stored": Temelio kept the address. A blanket
  // refusal here would be as wrong as a tick, and the whole point of this
  // change is that a target can now keep some of what it was sent.
  const result = page.getByTestId("sync-result-temelio");
  await expect(result).toHaveAttribute("data-ok", "true");
  await expect(result).toHaveAttribute("data-partial", "true");
  await expect(result).toContainText("partly stored");
  await expect(page.getByTestId("not-stored-temelio")).toContainText("Legal name");

  // The address landed; only the rename did not.
  await expect(page.getByTestId("row-addresses.primary")).toHaveAttribute("data-status", "agree");
  await expect(page.getByTestId("cell-addresses.primary-temelio")).toContainText(PORTAL_STREET2);
  await expect(page.getByTestId("cell-name-temelio")).not.toContainText(RENAMED);
});

test("picking two rows sends them together, and each pick can be taken back", async ({ page }) => {
  await openConnected(page);

  const addressRow = page.getByTestId("row-addresses.primary");
  await expect(addressRow).toHaveAttribute("data-status", "differs");

  await page.getByTestId("pick-addresses.primary-portal").click();
  await page.getByTestId("pick-socials.website-portal").click();

  // Both picks stand at once, each on its own line.
  await expect(page.getByTestId("selected-addresses.primary")).toContainText(PORTAL_STREET2);
  await expect(page.getByTestId("selected-socials.website")).toContainText(PORTAL_WEBSITE);

  // Picking again in a row replaces that row's choice rather than adding to
  // it — otherwise the patch would carry two values for one field.
  await page.getByTestId("pick-addresses.primary-temelio").click();
  await expect(page.getByTestId("selected-addresses.primary")).toContainText(TEMELIO_STREET2);
  await expect(page.getByTestId("cell-addresses.primary-portal")).toHaveAttribute(
    "data-selected",
    "false",
  );

  // Put it back, then prove a pick is removable.
  await page.getByTestId("pick-addresses.primary-portal").click();
  await page.getByTestId("unpick-socials.website").click();
  await expect(page.getByTestId("selected-socials.website")).toHaveCount(0);
  await expect(page.getByTestId("selected-addresses.primary")).toBeVisible();

  await page.getByTestId("pick-socials.website-portal").click();
  await page.getByTestId("sync").click();

  // One result line, because both changes went to that target in one request.
  await expect(page.getByTestId("sync-result-temelio")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("sync-result-temelio")).toHaveAttribute("data-applied", "true");
  await expect(page.getByTestId("sync-results").locator("li")).toHaveCount(1);
  await expect(page.getByTestId("problem")).toHaveCount(0);

  // Both picks landed on Temelio, from the one click.
  await expect(page.getByTestId("cell-addresses.primary-temelio")).toContainText(PORTAL_STREET2);
  await expect(page.getByTestId("cell-socials.website-temelio")).toContainText(PORTAL_WEBSITE);
});

test("clicking the cell that is already chosen takes the choice back", async ({ page }) => {
  await openConnected(page);

  const cell = page.getByTestId("cell-addresses.primary-portal");

  await page.getByTestId("pick-addresses.primary-portal").click();
  await expect(cell).toHaveAttribute("data-selected", "true");
  await expect(page.getByTestId("selected-addresses.primary")).toBeVisible();

  // The same cell again. It carries `aria-pressed`, so it describes itself as
  // a toggle to anyone not looking at the highlight — a second click has to
  // undo the first rather than re-assert it.
  await page.getByTestId("pick-addresses.primary-portal").click();
  await expect(cell).toHaveAttribute("data-selected", "false");
  await expect(page.getByTestId("selected-addresses.primary")).toHaveCount(0);

  // Back to nothing chosen, so the panel is offering nothing to send.
  await expect(page.getByTestId("prompt")).toBeVisible();
  await expect(page.getByTestId("sync")).toBeHidden();
});

test("clicking a different cell in a chosen row replaces the choice rather than clearing it", async ({
  page,
}) => {
  await openConnected(page);

  await page.getByTestId("pick-addresses.primary-portal").click();

  // A different system in the same row is a change of mind, not a toggle: one
  // field cannot travel with two values, and clearing the row here would make
  // switching between two candidates a two-click operation.
  await page.getByTestId("pick-addresses.primary-temelio").click();

  await expect(page.getByTestId("selected-addresses.primary")).toContainText(TEMELIO_STREET2);
  await expect(page.getByTestId("cell-addresses.primary-portal")).toHaveAttribute(
    "data-selected",
    "false",
  );
  await expect(page.getByTestId("cell-addresses.primary-temelio")).toHaveAttribute(
    "data-selected",
    "true",
  );
});

test("unchecking a target survives a later pick in another row", async ({ page }) => {
  await openConnected(page);

  await page.getByTestId("pick-addresses.primary-portal").click();
  await expect(page.getByTestId("target-temelio")).toBeChecked();

  // Deliberately taken off the list.
  await page.getByTestId("target-temelio").uncheck();
  await expect(page.getByTestId("sync")).toBeDisabled();

  // A pick in an unrelated row must not put it back. Re-checking here would
  // undo a decision on a click that had nothing to do with that system.
  await page.getByTestId("pick-socials.website-portal").click();
  await expect(page.getByTestId("target-temelio")).not.toBeChecked();
  await expect(page.getByTestId("sync")).toBeDisabled();
});

test("the linked organization and both systems survive a reload", async ({ page }) => {
  await openConnected(page);

  await page.reload();
  await expect(page.getByTestId("widget")).toHaveAttribute("data-ready", "true");

  // Tokens and the linked organization both live in `sessionStorage`, so a
  // reload is not a fresh start — and it must not reopen the modal, which
  // would read as the link having come undone.
  await expect(page.getByTestId("linked-org")).toContainText(AGILE_SIX_EIN);
  await expect(page.getByTestId("connected-portal")).toBeVisible();
  await expect(page.getByTestId("connected-temelio")).toBeVisible();
  await expect(page.getByTestId("link-modal")).toBeHidden();
  await expect(page.getByTestId("grid")).toContainText(PORTAL_SEED.name);
});
