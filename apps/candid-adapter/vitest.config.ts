import { defineConfig } from "vitest/config";

/**
 * The adapter's own suite.
 *
 * GrantPortal and Link have no test harness — their logic lives in
 * `@cg-link/org-sync`, which has one. This app is an exception, as the Temelio
 * adapter is: the client and the mapping between Candid's records and
 * `Organization` are real behaviour that belongs nowhere else, because nothing
 * outside this adapter knows Candid's shape.
 */
export default defineConfig({
  test: {
    globals: true,
    include: ["src/**/*.test.ts"],
  },
});
