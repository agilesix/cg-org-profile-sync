/**
 * The widget as a host page sees it: an overlay iframe, and two messages back.
 *
 * Everything else in this suite drives Link standalone, which is not how a
 * nonprofit would ever meet it. Embedded is the shape the demo ships in, and
 * it is the shape with the parts that can only fail in a browser — a
 * `frame-ancestors` policy, a sign-in that has to leave the frame in a popup,
 * and a `postMessage` bridge whose two origin checks are the whole of its
 * security.
 *
 * The long spec near the end is the demo in one test: edit on GrantPortal,
 * open Link over that page, push the change to Temelio, close, and find it in
 * Temelio's own record.
 */

import type { APIRequestContext, FrameLocator, Page } from "@playwright/test";
import {
  FLUXX_ORG_ID,
  PORTAL_ORG_ID,
  PORTAL_SEED,
  TEMELIO_ORG_ID,
  TEMELIO_SEED,
} from "@cg-link/seed";
import { ADMIN_EMAIL, LINK_ORIGIN, PORTAL_ORIGIN, SYSTEM_ORIGINS } from "../env.js";
import { connectInFrame, expect, openWidget, rowFor, test, valueHeldBy } from "../fixtures.js";

/** The suite number typed on a portal's own page, before Link is opened. */
const NEW_SUITE = "Suite 450";

/** GrantPortal's profile page for the demo org: the host page the demo runs on. */
const PROFILE = `${PORTAL_ORIGIN}/orgs/${PORTAL_ORG_ID}`;

/** The widget, addressed inside the overlay the loader mounted. */
function widgetIn(page: Page): FrameLocator {
  return page.frameLocator('[data-testid="cg-link-frame"]');
}

/**
 * Open the widget over the profile page already loaded, and wait for it.
 *
 * `data-ready` is published on mount inside the frame, so waiting for it
 * covers both the frame navigating and the widget hydrating — a click before
 * that lands on server-rendered markup with no handler attached.
 */
async function openLinkOver(page: Page): Promise<FrameLocator> {
  // The host page is server-rendered too, so Open Link exists before it does
  // anything. Waiting on the page's own readiness first is the difference
  // between opening the widget and clicking inert markup.
  await expect(page.getByTestId("profile")).toHaveAttribute("data-ready", "true");
  await page.getByTestId("open-link").click();

  const widget = widgetIn(page);

  await expect(widget.getByTestId("widget")).toHaveAttribute("data-ready", "true");

  return widget;
}

/**
 * `origin` spelled as a loopback literal that actually answers.
 *
 * `localhost` resolves to `::1` on some machines and `127.0.0.1` on others, and
 * the dev server binds only what it resolved to — so the other spelling is a
 * connection error rather than a second origin. Picking the reachable one keeps
 * the assertion about `frame-ancestors`: an unreachable alias would leave the
 * frame empty too, and the test would pass without the policy doing anything.
 */
async function loopbackAlias(request: APIRequestContext, origin: string): Promise<string> {
  for (const literal of ["127.0.0.1", "[::1]"]) {
    const candidate = origin.replace("localhost", literal);

    try {
      await request.get(`${candidate}/`);

      return candidate;
    } catch {
      // Not bound to this spelling. Try the other one.
    }
  }

  throw new Error(`No loopback spelling of ${origin} answered — cannot test frame-ancestors.`);
}

test("Link is framed by a host on the allow-list and refused by one outside it", async ({
  page,
  request,
}) => {
  // The policy itself. A spec that only drove the allowed case would pass just
  // as well against a Link that let anyone frame it, so every source the
  // directive names has to be one of the demo's own systems — no wildcard, no
  // stranger — and GrantPortal, the host this suite frames from, has to be
  // among them. Held to that set rather than to one exact string because the
  // list is Link's `.env`, which names whichever hosts that checkout runs.
  const response = await request.get(`${LINK_ORIGIN}/`);
  const [directive, ...sources] = (response.headers()["content-security-policy"] ?? "").split(" ");
  const allowed = new Set(["'self'", ...Object.values(SYSTEM_ORIGINS)]);

  expect(directive).toBe("frame-ancestors");
  expect(sources).toContain("'self'");
  expect(sources).toContain(PORTAL_ORIGIN);

  for (const source of sources) {
    expect(allowed, `frame-ancestors names ${source}`).toContain(source);
  }

  /**
   * Load one host page and put Link in an iframe on it.
   *
   * The frame is appended by script on a page the portal really served, rather
   * than by a `page.route` stand-in: a fulfilled response does not carry the
   * origin Chromium checks `frame-ancestors` against, so a stand-in host is
   * refused even when its URL is on the list.
   */
  const frameLinkFrom = async (hostOrigin: string): Promise<void> => {
    await page.goto(`${hostOrigin}/`);
    await page.evaluate((src) => {
      const frame = document.createElement("iframe");

      frame.src = src;
      frame.setAttribute("data-testid", "probe");
      document.body.appendChild(frame);
    }, `${LINK_ORIGIN}/`);
  };

  // GrantPortal's real origin, which the allow-list names.
  await frameLinkFrom(PORTAL_ORIGIN);
  await expect(page.frameLocator('[data-testid="probe"]').getByTestId("widget")).toBeVisible();

  // The same server, reached by a host name the allow-list does not name.
  // A loopback literal and `localhost` are one machine and two origins, which
  // is the whole point: the policy is about origins, not about whose server it
  // is. Chromium refuses the frame outright, so there is no document to query.
  const outside = await loopbackAlias(request, PORTAL_ORIGIN);

  await frameLinkFrom(outside);
  await expect(page.frameLocator('[data-testid="probe"]').getByTestId("widget")).toHaveCount(0);
});

test("standalone, the widget has no host to talk to and says so", async ({ page }) => {
  await openWidget(page);

  await expect(page.getByTestId("widget")).toHaveAttribute("data-embedded", "false");
  await expect(page.getByTestId("close")).toHaveCount(0);
  await expect(page.getByTestId("host-system")).toHaveCount(0);
});

test("a sync inside the frame updates the host page without reloading it", async ({ page }) => {
  // A pull, so the value lands on the host's own screen. That is the beat this
  // spec is about: the page behind the overlay catches up on its own. The
  // website rather than the address, so this and the pull spec below each
  // move a field the other does not.
  await page.goto(PROFILE);

  const widget = await openLinkOver(page);

  await expect(widget.getByTestId("host-system")).toContainText("GrantPortal");

  await connectInFrame(page, widget, "temelio", ADMIN_EMAIL, TEMELIO_ORG_ID);

  // A mark on the host window that only a document load would clear. Without
  // it "the values changed" would pass for a full reload too, which is the
  // thing the bridge exists to avoid.
  await page.evaluate(() => {
    (window as unknown as { embedProbe?: string }).embedProbe = "kept";
  });

  await widget.getByTestId("pick-socials.website-temelio").click();
  await widget.getByTestId("sync").click();
  await expect(widget.getByTestId("sync-result-portal")).toHaveAttribute("data-ok", "true");

  // The host re-read on the `synced` message, so its own form now holds what
  // the widget just wrote — with the frame still open over it.
  await expect(page.getByTestId("input-website")).toHaveValue(
    String(TEMELIO_SEED.socials?.website),
  );
  await expect(page.locator('[data-testid="cg-link-frame"]')).toHaveCount(1);
  expect(await page.evaluate(() => (window as unknown as { embedProbe?: string }).embedProbe)).toBe(
    "kept",
  );
});

test("the host system is already connected when the widget opens over its page", async ({
  page,
}) => {
  // The widget is embedded on the system it is asking about, so signing in to
  // the page you are already on proves nothing. The host hands the frame a
  // token it minted itself, and the column is there before anyone clicks.
  await page.goto(PROFILE);
  await expect(page.getByTestId("profile")).toHaveAttribute("data-ready", "true");

  const widget = await openLinkOver(page);

  // No sign-in, no organization step: the frame was opened at one organization
  // and the host vouched for the reader, so there is nothing left to choose.
  await expect(widget.getByTestId("connected-portal")).toBeVisible();
  await expect(widget.getByTestId("linked-org")).toContainText(
    String(PORTAL_SEED.identifiers?.["org:us:ein"]?.id),
  );

  // And it is a working token, not just a chip: the grid is GrantPortal's own
  // answer to a read Link made with it.
  await expect(widget.getByTestId("grid")).toBeVisible();
  await expect(widget.getByTestId("cell-addresses.primary-portal")).toContainText(
    String(PORTAL_SEED.addresses?.primary?.street2),
  );

  // The other systems are untouched by this. That a person can be known to one
  // system and a stranger to the next is the beat the demo turns on, and
  // vouching for the host must not quietly vouch for anybody else.
  await expect(widget.getByTestId("connected-temelio")).toHaveCount(0);
  await expect(widget.getByTestId("cell-addresses.primary-temelio")).toHaveCount(0);
});

test("standalone, nothing is connected — the token is the host's to give", async ({ page }) => {
  // Opened directly rather than framed, so there is no host and no offer. The
  // widget holds no credentials of its own, and this is what says so.
  await openWidget(page);

  await expect(page.getByTestId("nothing-linked")).toBeVisible();
  await expect(page.getByTestId("connected-portal")).toHaveCount(0);
});

test("embedded, the grid is the only thing that scrolls", async ({ page }) => {
  // The overlay cannot grow — `embed.js` sizes it at `min(46rem, 92vh)` — so
  // something has to give when seven compared fields will not fit. The answer
  // is the grid, which has a scroller of its own. What must *not* happen is
  // both: scrolling the frame to reach the grid and then scrolling the grid to
  // reach a row is two gestures for one lookup, and it is what this layout
  // exists to remove.
  await page.goto(PROFILE);
  await expect(page.getByTestId("profile")).toHaveAttribute("data-ready", "true");

  const widget = await openLinkOver(page);

  // Every system, because that is the state the demo runs in and it is the
  // worst case for height: every system linked is another chip above the grid.
  await connectInFrame(page, widget, "temelio", ADMIN_EMAIL, TEMELIO_ORG_ID);
  await connectInFrame(page, widget, "fluxx", ADMIN_EMAIL, FLUXX_ORG_ID);
  await expect(widget.getByTestId("grid")).toBeVisible();

  const layout = await widget.locator("body").evaluate(() => {
    const scrolls = (el: Element | null) => (el ? el.scrollHeight > el.clientHeight + 1 : null);
    const main = document.querySelector('[data-testid="widget"]');

    return {
      embedded: main?.getAttribute("data-embedded"),
      columnScrolls: scrolls(main),
      gridScrolls: scrolls(document.querySelector('[data-testid="grid-scroller"]')),
      panelVisible:
        (document.querySelector('[data-testid="panel"]')?.getBoundingClientRect().bottom ??
          Infinity) <= window.innerHeight,
    };
  });

  // Standalone none of this applies, so the whole test would be vacuous.
  expect(layout.embedded, "the widget does not know it is embedded").toBe("true");

  // Which of the two scrolls is the entire point, and both halves are load-
  // bearing: before this layout the grid ran to its full height and the *frame*
  // took the overflow, so a row cost one scroll; after the grid gained a
  // scroller of its own it briefly cost two. The grid scrolls, the column does
  // not.
  expect(layout.gridScrolls, "the grid is not the scroller").toBe(true);
  expect(layout.columnScrolls, "the frame scrolls as well as the grid").toBe(false);

  // And the panel under the grid — where Sync lives — is on screen rather than
  // pushed below the fold by a grid that took all the room.
  expect(layout.panelVisible, "the panel is below the fold of the overlay").toBe(true);
});

test("an edit on GrantPortal, pushed from the frame, lands in Temelio's own record", async ({
  page,
  api,
}) => {
  // 1. The presenter changes the suite number where they keep their profile.
  //
  // Waiting for `data-ready` before typing, not out of habit: the page is
  // server-rendered and SvelteKit's router hydrates over it, so a submit
  // clicked in that window starts a navigation the router then takes over
  // mid-flight and the save goes missing. `openLinkOver` below waits for the
  // same attribute for the same reason; this save happens before it is called.
  await page.goto(PROFILE);
  await expect(page.getByTestId("profile")).toHaveAttribute("data-ready", "true");

  await page.getByTestId("input-street2").fill(NEW_SUITE);
  await page.getByTestId("save").click();
  await expect(page.getByTestId("save-message")).toContainText("Change applied");

  // 2. Link opens over that page, already looking up this organization and
  //    knowing whose page it is on.
  const widget = await openLinkOver(page);

  await expect(widget.getByTestId("host-system")).toContainText("GrantPortal");

  await connectInFrame(page, widget, "portal", ADMIN_EMAIL, PORTAL_ORG_ID);
  await connectInFrame(page, widget, "temelio", ADMIN_EMAIL, TEMELIO_ORG_ID);

  // The org the loader passed in the frame URL, which is this page's own EIN
  // rather than anything the person typed — the widget is deep-linked at it,
  // which is why the organization step had nothing left to choose.
  await expect(widget.getByTestId("linked-org")).toContainText(
    String(PORTAL_SEED.identifiers?.["org:us:ein"]?.id),
  );

  // 3. The row disagrees, because step 1 is what made it disagree.
  await expect(widget.getByTestId("row-addresses.primary")).toHaveAttribute(
    "data-status",
    "differs",
  );
  await expect(widget.getByTestId("cell-addresses.primary-portal")).toContainText(NEW_SUITE);

  // 4. Push GrantPortal's address to Temelio. The host's own value going
  //    outward is a push, and the panel says so before anything is sent.
  await widget.getByTestId("pick-addresses.primary-portal").click();
  await expect(widget.getByTestId("direction")).toHaveAttribute("data-direction", "push");
  await expect(widget.getByTestId("direction")).toContainText(
    "Push Primary address from GrantPortal to Temelio",
  );

  await widget.getByTestId("sync").click();
  await expect(widget.getByTestId("sync-result-temelio")).toHaveAttribute("data-ok", "true");
  await expect(widget.getByTestId("row-addresses.primary")).toHaveAttribute("data-status", "agree");

  // 5. Close from inside the frame: the widget asks, the host page removes it.
  await widget.getByTestId("close").click();
  await expect(page.locator('[data-testid="cg-link-frame"]')).toHaveCount(0);

  // 6. And the value is in Temelio's own record, typed by nobody there. The
  //    adapter has no profile page to look at, so this asks it directly —
  //    through Link's comparison, a read independent of the widget that wrote.
  const row = rowFor(await api.compare(), "addresses.primary");

  expect(valueHeldBy(row, "temelio")).toMatchObject({ street2: NEW_SUITE });
});

test("pulling Temelio's value into GrantPortal lands on GrantPortal's own page", async ({
  page,
}) => {
  // The mirror of the spec above, and the second beat of the demo: standing on
  // GrantPortal, the presenter takes the value Temelio holds. Same request
  // over the protocol — a PATCH to one system — and the opposite direction on
  // screen, which is the whole point of naming it.
  await page.goto(PROFILE);

  const widget = await openLinkOver(page);

  await connectInFrame(page, widget, "portal", ADMIN_EMAIL, PORTAL_ORG_ID);
  await connectInFrame(page, widget, "temelio", ADMIN_EMAIL, TEMELIO_ORG_ID);

  await widget.getByTestId("pick-addresses.primary-temelio").click();

  await expect(widget.getByTestId("direction")).toHaveAttribute("data-direction", "pull");
  await expect(widget.getByTestId("direction")).toContainText(
    "Pull Primary address from Temelio into GrantPortal",
  );

  // A pull goes into the page you are on and nowhere else, so the host is the
  // only target offered — and it is offered, rather than the pick leaving a
  // disabled button with nothing to explain it.
  await expect(widget.getByTestId("target-portal")).toBeChecked();
  await expect(widget.getByTestId("target-temelio")).toHaveCount(0);

  await widget.getByTestId("sync").click();

  const result = widget.getByTestId("sync-result-portal");

  await expect(result).toHaveAttribute("data-ok", "true");
  await expect(result).toContainText("pulled into");
  await expect(widget.getByTestId("row-addresses.primary")).toHaveAttribute("data-status", "agree");

  // And the host page behind the overlay has caught up on its own: the suite
  // number GrantPortal now holds is the one Temelio had.
  const temelioStreet2 = TEMELIO_SEED.addresses?.primary?.street2;

  await expect(page.getByTestId("input-street2")).toHaveValue(String(temelioStreet2));
});
