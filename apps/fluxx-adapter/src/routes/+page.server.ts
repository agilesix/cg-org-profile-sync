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
 * Unlike the Temelio adapter's page, live mode lists profiles too: they are
 * public register data, so there is nothing to keep off an unauthenticated
 * page. A Fluxx that is down or rate limiting is said so rather than shown as
 * an empty list, for the same reason the store refuses to.
 */
export const load: PageServerLoad = async () => {
  const mode = fluxxMode();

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
