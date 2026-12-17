/**
 * This system's store, and which Candid it is reading.
 *
 * The adapter runs in one of two modes. `live` reads Candid's Premier API with
 * a subscription key; `fixture` answers from an in-memory fake of it and needs
 * no key. The key we hold is a free trial (10 requests a minute, 500 in all),
 * so the fake is how development, rehearsals and `pnpm e2e` run.
 */

import { AGILE_SIX_EIN } from "@cg-link/seed";
import type { Organization } from "@cg-link/org-sync/schemas";
import { scopedStore, type OrgRoutesConfig, type Principal } from "@cg-link/org-sync/server";
import { employerTaxId } from "@cg-link/org-sync/utils";
import { env } from "$env/dynamic/private";
import { CandidHttpApi, type CandidApi } from "./candid/api.js";
import { FakeCandidApi } from "./candid/fixture.js";
import { candidOrgId } from "./candid/mapping.js";
import { CandidOrgStore, cacheSecondsFrom } from "./candid/store.js";

/**
 * This system's id.
 *
 * The `source` recorded on every change and the `aud` every access token it
 * accepts must name.
 */
export const SYSTEM_ID = "candid";

/** Which Candid this adapter is in front of. */
export type CandidMode = "fixture" | "live";

const DEFAULT_API_ORIGIN = "https://api.candid.org";

interface Adapter {
  /** The env values this was built from, so a change rebuilds it. */
  builtFrom: string;
  mode: CandidMode;
  store: CandidOrgStore;

  /** The EINs this adapter serves. */
  allowlist: readonly string[];

  /** Whether there is a key to send. Always true in fixture mode, which sends none. */
  hasKey: boolean;
}

/**
 * Built once per isolate, on the first request.
 *
 * Not at module load: `$env/dynamic/private` is empty until a request is in
 * flight on the Workers runtime, so anything read there comes back unset.
 */
let adapter: Adapter | undefined;

function current(): Adapter {
  const mode: CandidMode = env.CANDID_MODE === "live" ? "live" : "fixture";
  const origin = env.CANDID_API_ORIGIN || DEFAULT_API_ORIGIN;
  const key = (env.CANDID_SUBSCRIPTION_KEY ?? "").trim();
  const configured = env.CANDID_ORG_ALLOWLIST ?? "";
  const cacheSeconds = cacheSecondsFrom(env.CANDID_CACHE_SECONDS);

  // The key is in here so an edited `.env` rebuilds the client. It is
  // compared, never logged.
  const builtFrom = JSON.stringify([mode, origin, key, configured, cacheSeconds]);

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
    // Candid holding no record of the organization.
    if (ein) {
      allowlist.push(ein);
    } else {
      console.warn(`CANDID_ORG_ALLOWLIST: "${entry}" is not a nine-digit EIN, so it is ignored.`);
    }
  }

  // Fixture mode knows which organization it holds, so it needs no
  // configuration to be useful. Live mode is told: every comparison costs one
  // Candid request per EIN, under a per-minute limit and a call quota, so the
  // list is kept short and explicit.
  const serving = allowlist.length > 0 ? allowlist : mode === "fixture" ? [AGILE_SIX_EIN] : [];
  const api: CandidApi = mode === "live" ? new CandidHttpApi({ origin, key }) : new FakeCandidApi();

  adapter = {
    builtFrom,
    mode,
    allowlist: serving,
    hasKey: mode === "fixture" || key !== "",

    // Only live reads cost anything, so only they are kept. The fake answers
    // for free, and caching it would only hide a change to the fixture.
    store: new CandidOrgStore({
      api,
      allowlist: serving,
      cacheSeconds: mode === "live" ? cacheSeconds : 0,
    }),
  };

  announce(adapter, origin);

  return adapter;
}

/**
 * Say which Candid this is, once, where a presenter will see it.
 *
 * A demo that silently ran on the fake when it was meant to be reading the
 * real API would look exactly like success — and one with no key would look
 * like Candid being down.
 */
function announce({ mode, allowlist, hasKey }: Adapter, origin: string): void {
  const identity = env.IDENTITY_PROVIDER === "fake" ? "the stand-in sign-in form" : "Google";
  const reading = mode === "live" ? `reading ${origin}` : "reading the in-memory fake";

  console.info(
    `Candid adapter: ${mode} mode, ${reading}, ${allowlist.length} organization(s), signing people in with ${identity}.`,
  );

  if (!hasKey) {
    console.warn(
      "CANDID_SUBSCRIPTION_KEY is blank, so Candid will refuse every request. Set it in .env, or use CANDID_MODE=fixture.",
    );
  }

  if (mode === "live" && allowlist.length === 0) {
    console.warn("CANDID_ORG_ALLOWLIST is empty, so this adapter serves no organizations.");
  }
}

/** Which Candid this adapter is in front of, for the landing page to say so. */
export function candidMode(): CandidMode {
  return current().mode;
}

/** Whether live mode has a subscription key to send, for the landing page to say so. */
export function candidHasKey(): boolean {
  return current().hasKey;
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
  return current().allowlist.map(candidOrgId);
}

/** How many organizations this adapter is configured to serve. */
export function servedCount(): number {
  return current().allowlist.length;
}

/**
 * The profiles this adapter is currently serving, for the landing page.
 *
 * Read through the unscoped store, because the landing page is the operator's
 * window on what this adapter is in front of rather than a request from a
 * person.
 */
export async function servedProfiles(): Promise<Organization[]> {
  return current().store.list();
}
