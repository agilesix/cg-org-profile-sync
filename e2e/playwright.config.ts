import { defineConfig, devices } from "@playwright/test";
import { CANDID_ORIGIN, FLUXX_ORIGIN, LINK_ORIGIN, PORTAL_ORIGIN, TEMELIO_ORIGIN } from "./env.js";

const isCI = Boolean(process.env.CI);

/**
 * Boot every system and the widget, then run the suite against them.
 *
 * This is the only test in the repo that proves the apps actually
 * exchange data — the Vitest suites stub the transport, so nothing else
 * catches a route that is wired up wrong. That is worth the cost of starting
 * real dev servers.
 *
 * Serial on purpose. The systems hold their profiles in memory and every spec
 * resets them, so two workers would be resetting each other's fixtures
 * mid-test. Parallelism would need a seed namespace per worker, which is more
 * machinery than a four-field demo justifies.
 */
export default defineConfig({
  testDir: "./specs",
  fullyParallel: false,
  workers: 1,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: isCI ? "list" : [["list"], ["html", { open: "never" }]],

  use: {
    baseURL: LINK_ORIGIN,
    trace: "on-first-retry",
  },

  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],

  /**
   * Each app's own dev server, waited for at its root page.
   *
   * The root page rather than an API route because Vite compiles on demand:
   * the root is the one URL that answers as soon as the server is listening,
   * and the reset fixture absorbs the compile of everything else.
   *
   * `reuseExistingServer` locally means `pnpm e2e` joins a `pnpm dev` that is
   * already up instead of failing on the ports, which are `strictPort`.
   *
   * The trade-off is that Playwright cannot tell whose server it joined. A
   * `pnpm dev` left running from an earlier session serves stale code, and a
   * `pnpm dev` in a second checkout of this repo — a parallel git worktree,
   * say — serves *another branch's* code on the same ports, so the suite
   * quietly reports on work that is not in front of you. If a spec passes or
   * fails in a way the source does not explain, check what is on 5173-5178
   * before believing it.
   */
  webServer: [
    {
      command: "pnpm --filter @cg-link/portal dev",
      url: PORTAL_ORIGIN,
      reuseExistingServer: !isCI,
      timeout: 120_000,
      stdout: "pipe",
      stderr: "pipe",
    },
    {
      command: "pnpm --filter @cg-link/temelio-adapter dev",
      url: TEMELIO_ORIGIN,
      reuseExistingServer: !isCI,
      timeout: 120_000,
      stdout: "pipe",
      stderr: "pipe",

      // The one server whose configuration this suite will not take from a
      // `.env`. The adapter's other mode writes to Temelio's own API — a live
      // system holding other foundations' data — and a test suite must never
      // be one flag away from editing it. An environment variable beats the
      // `.env` file, so this pins the fake whatever the demo's checkout is set
      // to, and the demo can stay in sandbox mode without the suite following
      // it there. It applies only to a server Playwright starts; one it joins
      // is refused by the reset fixture instead, which is the case this cannot
      // reach.
      env: { TEMELIO_MODE: "fixture" },
    },
    {
      command: "pnpm --filter @cg-link/fluxx-adapter dev",
      url: FLUXX_ORIGIN,
      reuseExistingServer: !isCI,
      timeout: 120_000,
      stdout: "pipe",
      stderr: "pipe",

      // Pinned to the fake for the same reason as the Temelio adapter's, with
      // a different risk: live mode writes nothing, but it reads Fluxx's public
      // API under a shared rate limit, and a suite must not depend on a third
      // party being up — or spend that party's budget — to pass.
      env: { FLUXX_MODE: "fixture" },
    },
    {
      command: "pnpm --filter @cg-link/candid-adapter dev",
      url: CANDID_ORIGIN,
      reuseExistingServer: !isCI,
      timeout: 120_000,
      stdout: "pipe",
      stderr: "pipe",

      // Pinned to the fake, and blank-keyed so no `.env` can hand it one: live
      // mode spends calls from a free trial key with a 500-call cap, and a
      // suite must neither depend on Candid being up nor spend that budget.
      env: { CANDID_MODE: "fixture", CANDID_SUBSCRIPTION_KEY: "" },
    },
    {
      command: "pnpm --filter @cg-link/link dev",
      url: LINK_ORIGIN,
      reuseExistingServer: !isCI,
      timeout: 120_000,
      stdout: "pipe",
      stderr: "pipe",
    },
  ],
});
