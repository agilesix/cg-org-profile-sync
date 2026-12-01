import { DEMO_FIELDS, formatFieldValue, getAtPath } from "@cg-link/org-sync/utils";
import { fluxxMode, servedOrgIds, servedProfiles } from "$lib/server/store.js";
import type { PageServerLoad } from "./$types.js";

/**
 * What this adapter is in front of, and what it currently serves.
 *
 * The mode is here as well as in the start-up log because the log scrolls away
 * and a presenter checking before a demo needs to see whether this is the real
 * register or the stand-in.
 *
 * In fixture mode the profiles are listed in full, re-read on every load.
 *
 * In live mode the page says how many organizations this adapter serves and
 * asks Fluxx nothing. Not to hide anything — it is public register data — but
 * because Fluxx allows 60 requests a minute per client address and every
 * person using the widget shares this adapter's. An unauthenticated page that
 * spent one request per EIN on every load would be the easiest way to run the
 * widget out of them.
 */
export const load: PageServerLoad = async () => {
  const mode = fluxxMode();

  if (mode === "live") {
    return { mode, count: servedOrgIds().length, problem: undefined, orgs: [] };
  }

  // The fake cannot be down; the catch is for a store that throws anyway.
  try {
    const profiles = await servedProfiles();

    return {
      mode,
      count: servedOrgIds().length,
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
      count: servedOrgIds().length,
      problem: cause instanceof Error ? cause.message : "Fluxx could not be read.",
      orgs: [],
    };
  }
};
