/**
 * Fluxx, in memory.
 *
 * Two jobs. It is the offline mode the adapter runs in by default — which is
 * how `pnpm e2e` and a fresh checkout work with no network — and it is what
 * the unit suite exercises the store against.
 *
 * Unlike Temelio's fixture, the record here is invented. The real Fluxx holds
 * no Agile Six (it answers the placeholder EIN with an accounting firm), so
 * every key and value shape below is taken from a real record — Code for
 * America's, captured 2026-12-01 — and every value from `FLUXX_SEED`.
 */

import { AGILE_SIX_EIN } from "@cg-link/seed";
import type { FluxxApi } from "./api.js";
import { FluxxRecordSchema, type FluxxRecord } from "./records.js";

const MISSION =
  "WE USE MODERN TECHNOLOGY AND USER-FRIENDLY, ACCESSIBLE DESIGN TO BUILD BETTER " +
  "GOVERNMENT AND PUBLIC SERVICES FOR EVERYONE.";

const AS_OF = "2026-12-01T08:32:04.726Z";

/**
 * Agile Six as Fluxx would publish it, in the vendor's own shape.
 *
 * Deliberately raw and untyped: this is what a response's `data` looks like,
 * provenance and financials included, so parsing it is a real parse rather
 * than a cast. The keys the adapter ignores are here for the same reason — a
 * test asserts the key set matches a real record's.
 */
export const AGILE_SIX_FLUXX_RECORD: Record<string, unknown> = {
  id: `us_ein.${AGILE_SIX_EIN}.AGILESIXDEMO`,
  ein: AGILE_SIX_EIN,
  fluxxId: `fluxx:us.ein.${AGILE_SIX_EIN}`,

  // Mixed case: the register keeps the name as filed. It is the address and
  // the mission that come back upper-cased.
  name: "Agile Six Applications, Inc.",
  type: "us_npo",
  nonprofitClass: "501c3",
  nteeCode: "W20",
  isFunder: false,
  totalAssets: { amount: "1250000.00", currency: "USD" },

  // One street line: the register has nowhere to put the suite.
  location: {
    street: "600 B STREET",
    city: "SAN DIEGO",
    state: "CA",
    postalCode: "92101",
    country: "US",
  },

  // A fourth spelling of the website, so every system disagrees on it.
  website: "https://www.agile6.com",
  irsStatus: "active_all_sources",
  exchangeUrl: `https://open.fluxx.io/organizations/${AGILE_SIX_EIN}`,
  source: "us_ein",
  sourceLabel: "IRS Exempt Organizations (BMF · Pub 78 · Auto-Revocation · Form 990 series)",
  jurisdiction: "US",
  sourceUrl: "https://www.irs.gov/charities-non-profits/tax-exempt-organization-search",
  asOf: AS_OF,
  sources: [
    {
      source: "us_irs_bmf",
      sourceLabel: "IRS Exempt Organizations Business Master File",
      sourceUrl:
        "https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf",
      asOf: AS_OF,
    },
  ],
  description: MISSION,
  foundedYear: 2015,
  rulingYear: 2016,
  missionAsFiled: { text: MISSION, taxYear: 2025 },
  fiscalYearEndMonth: 12,
  irsStatusDescription:
    "Listed in Publication 78 and the Business Master File; not on the Auto-Revocation list",
  lastSeenInPub78: AS_OF,
  lastSeenInBmf: AS_OF,
  latestFinancial: {
    fiscalYear: 2025,
    totalRevenue: 4200000,
    totalExpenses: 3900000,
    currency: "USD",
    asOf: AS_OF,
  },
  disclaimer:
    "As filed in public registers on the stated as-of date. Not an eligibility, tax-status " +
    "or legal determination. Verify with the source before relying on it.",
};

/** The seeded records, parsed, keyed by EIN. */
function seedRecords(): Map<string, FluxxRecord> {
  return new Map([[AGILE_SIX_EIN, FluxxRecordSchema.parse(AGILE_SIX_FLUXX_RECORD)]]);
}

/**
 * Fluxx, in memory, answering the way the real API does once its unreliable
 * 200s have been filtered out: the record for an EIN it holds, nothing for
 * one it does not.
 */
export class FakeFluxxApi implements FluxxApi {
  readonly #records = seedRecords();

  async read(ein: string): Promise<FluxxRecord | undefined> {
    const record = this.#records.get(ein);

    return record ? structuredClone(record) : undefined;
  }
}
