import { DEMO_FIELDS, formatFieldValue, getAtPath } from "@cg-link/org-sync/utils";
import { candidHasKey, candidMode, servedCount, servedProfiles } from "$lib/server/store.js";
import type { PageServerLoad } from "./$types.js";

/**
 * What this adapter is in front of, and what it currently serves.
 *
 * The mode is here as well as in the start-up log because the log scrolls away
 * and a presenter checking before a demo needs to see whether this is the real
 * API or the stand-in — and, in live mode, whether there is a key to send.
 *
 * In fixture mode the profiles are listed in full, re-read on every load.
 *
 * In live mode the page says how many organizations this adapter serves and
 * asks Candid nothing. This page sits outside the bearer guard, and the key is
 * a free trial: 10 requests a minute and 500 in all. A page that spent one
 * request per EIN on every load would be the easiest way to run it out.
 */
export const load: PageServerLoad = async () => {
  const mode = candidMode();
  const hasKey = candidHasKey();
  const count = servedCount();

  if (mode === "live") {
    return { mode, hasKey, count, problem: undefined, orgs: [] };
  }

  // The fake cannot be down; the catch is for a store that throws anyway.
  try {
    const profiles = await servedProfiles();

    return {
      mode,
      hasKey,
      count,
      problem: undefined,
      orgs: profiles.map((org) => ({
        id: org.id,
        name: org.name,
        fields: DEMO_FIELDS.map((field) => ({
          label: field.label,
          value: formatFieldValue(getAtPath(org, field.path)),
        })),
      })),
    };
  } catch (cause) {
    return {
      mode,
      hasKey,
      count,
      problem: cause instanceof Error ? cause.message : "Candid could not be read.",
      orgs: [],
    };
  }
};
