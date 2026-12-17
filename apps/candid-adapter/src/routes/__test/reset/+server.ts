import { env } from "$env/dynamic/private";
import { error } from "@sveltejs/kit";
import type { RequestHandler } from "./$types.js";

/**
 * `POST /__test/reset` — nothing to reset, said the same way the others say it.
 *
 * Candid takes no writes, so there is no state for a spec to have dirtied. The
 * route exists so the e2e reset fixture can treat this system like every
 * other one instead of carrying a special case for it.
 */
export const POST: RequestHandler = () => {
  if (env.ENABLE_TEST_ROUTES !== "true") {
    error(404, "Not Found");
  }

  return new Response(null, { status: 204 });
};
