/**
 * Candid, in memory.
 *
 * Two jobs. It is the offline mode the adapter runs in by default — which is
 * how `pnpm e2e`, rehearsals and a fresh checkout work with no key and no
 * network — and it is what the unit suite exercises the store against.
 *
 * The record is invented, as Fluxx's is: every key and value shape below is
 * taken from the example response in Candid's Premier v4 reference (read
 * 2026-12-07, to be replaced by a captured response in #1497-T5), and every
 * value from `CANDID_SEED`.
 */

import { AGILE_SIX_EIN, CANDID_SEED } from "@cg-link/seed";
import type { CandidApi } from "./api.js";
import { CandidEnvelopeSchema, type CandidSummary } from "./records.js";

const ADDRESS = CANDID_SEED.addresses?.primary;

/**
 * Agile Six as Candid's Premier v4 would answer `/premier/v4/12-3456789`, the
 * whole response body in the vendor's own shape.
 *
 * Deliberately raw and untyped: parsing it is a real parse rather than a cast.
 * The sections and keys the adapter ignores are here for the same reason.
 */
export const AGILE_SIX_CANDID_RECORD: Record<string, unknown> = {
  code: 200,
  message: "Request was processed successfully!",
  took: 41,
  errors: [],
  data: {
    summary: {
      organization_id: 99123456,
      organization_name: CANDID_SEED.name,
      govt_registered_name: "AGILE SIX APPLICATIONS INC",
      ein: `${AGILE_SIX_EIN.slice(0, 2)}-${AGILE_SIX_EIN.slice(2)}`,

      // Candid stores the website without a scheme.
      website_url: "www.agile6.com",
      mission: CANDID_SEED.mission,
      year_founded: CANDID_SEED.yearFounded,
      ruling_year: "2016",
      addresses: [
        {
          address_line_1: ADDRESS?.street1,
          address_line_2: ADDRESS?.street2,
          city: ADDRESS?.city,
          state: ADDRESS?.stateOrProvince,
          postal_code: ADDRESS?.postalCode,
          country: "USA",
          address_type: "Main Address",
        },
      ],
      address_line_1: ADDRESS?.street1,
      address_line_2: ADDRESS?.street2,
      city: ADDRESS?.city,
      state: ADDRESS?.stateOrProvince,
      zip: ADDRESS?.postalCode,
      county: "San Diego",
      telephone_numbers: [
        { telephone_number: CANDID_SEED.phones?.primary.number, telephone_type: "Preferred" },
        { telephone_number: "619-555-0199", telephone_type: "Fax" },
      ],
      contact_name: "Demo Contact",
      contact_title: "Operations Lead",
      contact_email: CANDID_SEED.emails?.primary,
      contact_phone: CANDID_SEED.phones?.primary.number,
      ntee_code: "W20 - Government and Public Administration",
      ntee_codes: [
        {
          ntee_code: "W20",
          primary_code: "W",
          primary_description: "Public, Society Benefit",
          sub_code: "20",
          sub_description: "Government and Public Administration",
        },
      ],
      subsection_code: "03",
      subsection_description: "501(c)(3) Public Charity",
      logo_url: "https://example.invalid/agile-six-logo.png",
      social_media_urls: [
        { platform: "LinkedIn", url: "https://www.linkedin.com/company/agilesix/" },
      ],
      is_non_bmf_org: false,
    },
    programs: { programs: [] },
    financials: { most_recent_year_financials: { fiscal_year: 2025 } },
    operations: { leader_name: "Demo Leader" },
    charitycheck: { bmf_status: "True", pub78_verified: "True" },
  },
};

/** The seeded summaries, parsed, keyed by EIN. */
function seedSummaries(): Map<string, CandidSummary> {
  return new Map([
    [AGILE_SIX_EIN, CandidEnvelopeSchema.parse(AGILE_SIX_CANDID_RECORD).data.summary],
  ]);
}

/**
 * Candid, in memory, answering the way the real API does: the profile for an
 * EIN it holds, nothing for one it does not.
 */
export class FakeCandidApi implements CandidApi {
  readonly #summaries = seedSummaries();

  async read(ein: string): Promise<CandidSummary | undefined> {
    const summary = this.#summaries.get(ein);

    return summary ? structuredClone(summary) : undefined;
  }
}
