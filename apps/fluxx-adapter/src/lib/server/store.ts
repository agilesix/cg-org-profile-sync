/**
 * This system's store, and which Fluxx it is reading.
 *
 * The adapter runs in one of two modes. `live` reads Fluxx Open Exchange's
 * public API; `fixture` answers from an in-memory fake of it. Fluxx has no
 * sandbox — the public API is the only real one — so the fake is how the demo
 * runs offline and how `pnpm e2e` runs at all.
 */

import { AGILE_SIX_EIN } from "@cg-link/seed";
import type { Organization } from "@cg-link/org-sync/schemas";
import { scopedStore, type OrgRoutesConfig, type Principal } from "@cg-link/org-sync/server";
import { employerTaxId } from "@cg-link/org-sync/utils";
import { env } from "$env/dynamic/private";
import { FluxxHttpApi, type FluxxApi } from "./fluxx/api.js";
import { FakeFluxxApi } from "./fluxx/fixture.js";
import { fluxxOrgId } from "./fluxx/mapping.js";
import { FluxxOrgStore } from "./fluxx/store.js";

/**
 * This system's id.
 *
 * The `source` recorded on every change and the `aud` every access token it
 * accepts must name.
 */
export const SYSTEM_ID = "fluxx";

/** Which Fluxx this adapter is in front of. */
export type FluxxMode = "fixture" | "live";

const DEFAULT_API_ORIGIN = "https://open.fluxx.io";

interface Adapter {
  /** The env values this was built from, so a change rebuilds it. */
  builtFrom: string;
  mode: FluxxMode;
  store: FluxxOrgStore;

  /** The EINs this adapter serves. */
  allowlist: readonly string[];
}

/**
 * Built once per isolate, on the first request.
 *
 * Not at module load: `$env/dynamic/private` is empty until a request is in
 * flight on the Workers runtime, so anything read there comes back unset.
 */
let adapter: Adapter | undefined;

function current(): Adapter {
  const mode: FluxxMode = env.FLUXX_MODE === "live" ? "live" : "fixture";
  const origin = env.FLUXX_API_ORIGIN || DEFAULT_API_ORIGIN;
  const configured = env.FLUXX_ORG_ALLOWLIST ?? "";
  const builtFrom = JSON.stringify([mode, origin, configured]);

  if (adapter?.builtFrom === builtFrom) {
    return adapter;
  }

  const entries = configured
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const allowlist: string[] = [];

  for (const entry of entries) {
    const ein = employerTaxId(entry);

    // Named rather than dropped: a typo here would otherwise look exactly like
    // Fluxx holding no record of the organization.
    if (ein) {
      allowlist.push(ein);
    } else {
      console.warn(`FLUXX_ORG_ALLOWLIST: "${entry}" is not a nine-digit EIN, so it is ignored.`);
    }
  }

  // Fixture mode knows which organization it holds, so it needs no
  // configuration to be useful. Live mode is told: every comparison costs one
  // Fluxx request per EIN, under a rate limit, so the list is kept short and
  // explicit.
  const serving = allowlist.length > 0 ? allowlist : mode === "fixture" ? [AGILE_SIX_EIN] : [];
  const api: FluxxApi = mode === "live" ? new FluxxHttpApi({ origin }) : new FakeFluxxApi();

  adapter = {
    builtFrom,
    mode,
    allowlist: serving,
    store: new FluxxOrgStore({ api, allowlist: serving }),
  };

  announce(adapter, origin);

  return adapter;
}

/**
 * Say which Fluxx this is, once, where a presenter will see it.
 *
 * A demo that silently ran on the fake when it was meant to be reading the
 * real register would look exactly like success.
 */
function announce({ mode, allowlist }: Adapter, origin: string): void {
  const identity = env.IDENTITY_PROVIDER === "fake" ? "the stand-in sign-in form" : "Google";
  const reading = mode === "live" ? `reading ${origin}` : "reading the in-memory fake";

  console.info(
    `Fluxx adapter: ${mode} mode, ${reading}, ${allowlist.length} organization(s), signing people in with ${identity}.`,
  );

  if (mode === "live" && allowlist.length === 0) {
    console.warn("FLUXX_ORG_ALLOWLIST is empty, so this adapter serves no organizations.");
  }
}

/** Which Fluxx this adapter is in front of, for the landing page to say so. */
export function fluxxMode(): FluxxMode {
  return current().mode;
}

/**
 * What the shared handlers need to know about this system.
 *
 * No `unwritableFields`: nothing is writable, and the route has no `PATCH` to
 * apply a list to.
 */
export function routesFor(principal: Principal | undefined): OrgRoutesConfig {
  return {
    store: scopedStore(current().store, principal),
    source: SYSTEM_ID,
  };
}

/** The ids of the organizations this adapter serves, which is what its admin is granted. */
export function servedOrgIds(): readonly string[] {
  return current().allowlist.map(fluxxOrgId);
}

/**
 * The profiles this adapter is currently serving, for the landing page.
 *
 * Read through the unscoped store, because the landing page is the operator's
 * window on what this adapter is in front of rather than a request from a
 * person. Public register data either way, so nothing here needs hiding.
 */
export async function servedProfiles(): Promise<Organization[]> {
  return current().store.list();
}
