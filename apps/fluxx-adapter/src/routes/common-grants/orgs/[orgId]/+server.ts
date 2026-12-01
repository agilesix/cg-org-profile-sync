import { readOrg } from "@cg-link/org-sync/server";
import { routesFor } from "$lib/server/store.js";
import type { RequestHandler } from "./$types.js";

export const GET: RequestHandler = ({ params, locals }) =>
  readOrg(params.orgId, routesFor(locals.principal));

// No `PATCH`. Fluxx publishes public registers and takes no writes, so this
// route answers 405 before any code here runs — and the store refuses a write
// as well, for a caller that reaches it some other way.
