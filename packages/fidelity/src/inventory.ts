/**
 * Every organization field Fluxx and Temelio hold, and which of them both do.
 *
 * This is the denominator of the fidelity metric: a field counts toward "at
 * least 90% of shared fields translate deterministically in both directions"
 * only if it is listed here as `shared`. Kept as data rather than prose so the
 * round-trip suite and the generated mapping table read the same list.
 *
 * Sources, all captured 2026-12-01:
 * - Fluxx: `GET https://open.fluxx.io/organizations/{ein}` for ten real
 *   nonprofits and one private foundation. Every record carried the same 29
 *   top-level keys. These routes are not in Fluxx's published spec.
 * - Temelio: the `FoundationNonprofitMetadata` schema in Temelio's public
 *   OpenAPI spec, checked against our sandbox grantee's live record. That is
 *   the funder's copy of a grantee profile — the only one a foundation can
 *   reach — so it is the record both directions go through. The spec names
 *   five keys the fixture does not (`entityTagDetails`, `proposalTags`,
 *   `foundationPOCId`, `signatory`, `interactionAdditionalInfo`); they are
 *   listed here as dropped, though the adapter's `DROPPED_FIELDS` does not yet
 *   name them.
 *
 * Field names and public value sets only. Examples come from the demo's
 * invented Agile Six where the fixtures hold it, so nothing here describes a
 * real record in Temelio.
 *
 * ## Projected score (open question 3)
 *
 * Seven shared fields counting the address as one, eleven counting its five
 * parts. Read off `projectedScore`:
 *
 * | Rule      | Address as | Pass | At risk | Fail | Projected |
 * | --------- | ---------- | ---- | ------- | ---- | --------- |
 * | strict    | one field  | 4    | 1       | 2    | 57–71%    |
 * | strict    | five       | 8    | 1       | 2    | 73–82%    |
 * | canonical | one field  | 7    | 0       | 0    | 100%      |
 * | canonical | five       | 11   | 0       | 0    | 100%      |
 *
 * The strict rule cannot reach 90% however the address is counted: founding
 * date and the second street line are lost by design, not by a bug a mapping
 * could fix. The range is tax status, which passes only if each Fluxx class
 * maps to exactly one Temelio spelling and back.
 */

/** Which platforms hold a field. */
export type Sharing = "shared" | "fluxx-only" | "temelio-only";

/** How one field is expected to fare under a counting rule, before T3 measures it. */
export type Outcome = "pass" | "at-risk" | "fail";

/** The two readings of "translates deterministically" in open question 3. */
export type CountingRule = "strict" | "canonical";

/** One field as a vendor spells it. */
export interface VendorField {
  /** The key, dotted for a nested one, such as `location.street`. */
  key: string;

  /** The JSON type on the wire, `| null` where the vendor sends one. */
  type: string;

  /** A representative value, as the vendor would send it. */
  example: string;
}

/** A projection under one rule, with the reason when it is not a plain pass. */
export interface Projection {
  outcome: Outcome;
  reason?: string;
}

interface BaseEntry {
  /** What the field is, in a few words. */
  label: string;

  /** Where CommonGrants holds it, or `null` when the adapter drops it. */
  commonGrants: string | null;
  note?: string;
}

/** A field both platforms hold: what the metric counts. */
export interface SharedEntry extends BaseEntry {
  sharing: "shared";
  fluxx: VendorField;
  temelio: VendorField;

  /**
   * Set on the five parts of a postal address, which count as one field or as
   * five depending on how open question 3 is settled.
   */
  group?: "address";
  projected: Record<CountingRule, Projection>;
}

/** A field only Fluxx holds. */
export interface FluxxOnlyEntry extends BaseEntry {
  sharing: "fluxx-only";
  fluxx: VendorField;
}

/** A field only Temelio holds. */
export interface TemelioOnlyEntry extends BaseEntry {
  sharing: "temelio-only";
  temelio: VendorField;
}

export type InventoryEntry = SharedEntry | FluxxOnlyEntry | TemelioOnlyEntry;

const PASS: Projection = { outcome: "pass" };

/** Every field both platforms hold. */
export const SHARED_FIELDS: readonly SharedEntry[] = [
  {
    label: "Legal name",
    sharing: "shared",
    commonGrants: "name",
    fluxx: { key: "name", type: "string", example: "Agile Six Applications, Inc." },
    temelio: { key: "legalName", type: "string | null", example: "Agile Six Applications, Inc." },
    projected: { strict: PASS, canonical: PASS },
    note:
      "Translates unchanged both ways, but a funder cannot write `legalName`, so the live " +
      "push never carries it. Counts as a pass with a note. Fluxx's case varies by record " +
      "(some mixed case, some upper-cased as filed).",
  },
  {
    label: "EIN",
    sharing: "shared",
    commonGrants: 'identifiers["org:us:ein"].id',
    fluxx: { key: "ein", type: "string", example: "123456789" },
    temelio: { key: "ein", type: "string | null", example: "123456789" },
    projected: { strict: PASS, canonical: PASS },
    note: "Nine digits on both sides. Temelio must have it restated on every write.",
  },
  {
    label: "Website",
    sharing: "shared",
    commonGrants: "socials.website",
    fluxx: { key: "website", type: "string | null", example: "https://www.agile6.com" },
    temelio: { key: "website", type: "string | null", example: "http://www.agile6.com" },
    projected: { strict: PASS, canonical: PASS },
    note: "Free text on both sides, so it carries unchanged, case and scheme included.",
  },
  {
    label: "Mission",
    sharing: "shared",
    commonGrants: "mission",
    fluxx: {
      key: "missionAsFiled.text",
      type: "string",
      example: "WE USE MODERN TECHNOLOGY AND USER-FRIENDLY, ACCESSIBLE DESIGN …",
    },
    temelio: {
      key: "mission",
      type: "string | null",
      example: "We use modern technology and user-friendly, accessible design …",
    },
    projected: { strict: PASS, canonical: PASS },
    note:
      "Fluxx's is upper-cased as filed. Its `description` held the same text on all eleven " +
      "records sampled, so it is read only as a fallback, not counted as a field of its own.",
  },
  {
    label: "Year founded",
    sharing: "shared",
    commonGrants: "yearFounded",
    fluxx: { key: "foundedYear", type: "number | null", example: "2015" },
    temelio: { key: "foundingDate", type: "string (YYYY-MM-DD) | null", example: "2015-01-01" },
    projected: {
      strict: {
        outcome: "fail",
        reason:
          "Temelio to Fluxx to Temelio loses the month and day: `2015-03-14` comes back " +
          "`2015-01-01`.",
      },
      canonical: PASS,
    },
  },
  {
    label: "Street",
    sharing: "shared",
    group: "address",
    commonGrants: "addresses.primary.street1 (+ street2)",
    fluxx: { key: "location.street", type: "string | null", example: "600 B STREET" },
    temelio: { key: "headquarters.address1", type: "string | null", example: "600 B Street" },
    projected: {
      strict: {
        outcome: "fail",
        reason:
          "Temelio's `headquarters.address2` has nowhere to go in Fluxx's one street line, " +
          "and once joined into it cannot be split back deterministically.",
      },
      canonical: PASS,
    },
    note:
      "Fluxx sometimes already folds a suite into the line (`134 WEST 37TH STREET - 11 FL`). " +
      "Under the canonical rule the two lines compare joined.",
  },
  {
    label: "City",
    sharing: "shared",
    group: "address",
    commonGrants: "addresses.primary.city",
    fluxx: { key: "location.city", type: "string | null", example: "SAN DIEGO" },
    temelio: { key: "headquarters.city", type: "string | null", example: "San Diego" },
    projected: { strict: PASS, canonical: PASS },
  },
  {
    label: "State",
    sharing: "shared",
    group: "address",
    commonGrants: "addresses.primary.stateOrProvince",
    fluxx: { key: "location.state", type: "string | null", example: "CA" },
    temelio: { key: "headquarters.state", type: "string | null", example: "CA" },
    projected: { strict: PASS, canonical: PASS },
  },
  {
    label: "Postal code",
    sharing: "shared",
    group: "address",
    commonGrants: "addresses.primary.postalCode",
    fluxx: { key: "location.postalCode", type: "string | null", example: "92101" },
    temelio: { key: "headquarters.zipcode", type: "string | null", example: "92101" },
    projected: { strict: PASS, canonical: PASS },
    note:
      "Fluxx sends five digits or nine without a hyphen (`200622000`); Temelio is free " +
      "text. Neither side reformats, so either form carries unchanged.",
  },
  {
    label: "Country",
    sharing: "shared",
    group: "address",
    commonGrants: "addresses.primary.country",
    fluxx: { key: "location.country", type: "string | null", example: "US" },
    temelio: { key: "headquarters.country", type: "string | null", example: "US" },
    projected: { strict: PASS, canonical: PASS },
    note: "See `VALUE_SETS.country`.",
  },
  {
    label: "Tax status",
    sharing: "shared",
    commonGrants: 'customFields["taxStatus"]',
    fluxx: { key: "nonprofitClass", type: "string | null", example: "501c3" },
    temelio: { key: "legalStatus", type: "string | null", example: "501(c)3" },
    projected: {
      strict: {
        outcome: "at-risk",
        reason:
          "Passes only if each Fluxx class maps to exactly one Temelio spelling and back. " +
          "Temelio is free text, so a variant outside the map is a caveat, not a failure.",
      },
      canonical: PASS,
    },
    note:
      "Canonical value `501(c)(N)`; each adapter maps its own spelling through its " +
      "`values.ts` and carries anything else unchanged, flagged. The canonical set is " +
      "`TAX_STATUSES` in `@cg-link/org-sync`; the vendors' sets are `VALUE_SETS.taxStatus`. " +
      "Absent on Fluxx for a private foundation.",
  },
];

/** Every field only Fluxx holds, mapped or dropped. */
export const FLUXX_ONLY_FIELDS: readonly FluxxOnlyEntry[] = [
  {
    label: "NTEE classification",
    sharing: "fluxx-only",
    commonGrants: 'customFields["nteeCode"]',
    fluxx: { key: "nteeCode", type: "string | null", example: "W20" },
    note: "Temelio's grantee record has no NTEE field. See `VALUE_SETS.classification`.",
  },
  {
    label: "Register standing",
    sharing: "fluxx-only",
    commonGrants: 'customFields["irsStatus"]',
    fluxx: { key: "irsStatus", type: "string | null", example: "active_all_sources" },
    note:
      "Which IRS lists the organization appears on. Not the same fact as Temelio's " +
      "`irsRecipientStatus` — see `VALUE_SETS.irsStatus`.",
  },
  {
    label: "IRS ruling year",
    sharing: "fluxx-only",
    commonGrants: 'customFields["irsRulingYear"]',
    fluxx: { key: "rulingYear", type: "number | null", example: "2016" },
  },
  {
    label: "Description",
    sharing: "fluxx-only",
    commonGrants: "mission (fallback)",
    fluxx: { key: "description", type: "string | null", example: "WE USE MODERN TECHNOLOGY …" },
    note:
      "The same text as `missionAsFiled.text` on every record sampled. Not shared with " +
      "Temelio's `description`, which is a separate profile field a person writes, not the mission.",
  },
  {
    label: "Mission tax year",
    sharing: "fluxx-only",
    commonGrants: null,
    fluxx: { key: "missionAsFiled.taxYear", type: "number | null", example: "2025" },
  },
  ...fluxxDropped([
    ["Fluxx record id", "id", "string", "us_ein.123456789.AGILESIXDEMO"],
    ["Fluxx global id", "fluxxId", "string | null", "fluxx:us.ein.123456789"],
    ["Register entity type", "type", "string", "us_npo"],
    ["Is a funder", "isFunder", "boolean | null", "false"],
    ["Total assets", "totalAssets", "{ amount, currency } | null", '{ "amount": "1250000.00" }'],
    ["Latest financials", "latestFinancial", "object | null", '{ "fiscalYear": 2025, … }'],
    ["Fiscal year end month", "fiscalYearEndMonth", "number | null", "12"],
    ["Register standing, in words", "irsStatusDescription", "string | null", "Listed in …"],
    ["Last seen in Pub 78", "lastSeenInPub78", "string (date-time) | null", "2026-12-01T…"],
    ["Last seen in the BMF", "lastSeenInBmf", "string (date-time) | null", "2026-12-01T…"],
    ["Exchange URL", "exchangeUrl", "string", "https://open.fluxx.io/organizations/123456789"],
    ["Source", "source", "string", "us_ein"],
    ["Source label", "sourceLabel", "string", "IRS Exempt Organizations (BMF · Pub 78 · …)"],
    ["Source URL", "sourceUrl", "string", "https://www.irs.gov/…"],
    ["Jurisdiction", "jurisdiction", "string", "US"],
    ["Sources", "sources", "array", '[{ "source": "us_irs_bmf", … }]'],
    ["As of", "asOf", "string (date-time)", "2026-12-01T08:32:04.726Z"],
    ["Disclaimer", "disclaimer", "string", "As filed in public registers …"],
  ]),
];

/** Every field only Temelio holds, mapped or dropped. */
export const TEMELIO_ONLY_FIELDS: readonly TemelioOnlyEntry[] = [
  ...temelioMapped([
    ["Second street line", "headquarters.address2", "addresses.primary.street2", "Suite 210"],
    ["Mailing address", "mailingAddress", "addresses.otherAddresses.mailing", "{ address1, … }"],
    ["Email", "orgEmail", "emails.primary", "hello@agile6.com"],
    ["Phone", "phoneNumber", "phones.primary", "+1 619-555-0142"],
    ["Facebook", "facebook", "socials.facebook", "https://facebook.com/…"],
    ["Twitter / X", "twitter", "socials.twitterOrX", "https://x.com/…"],
    ["Instagram", "instagram", "socials.instagram", "https://instagram.com/…"],
    ["LinkedIn", "linkedIn", "socials.linkedin", "https://linkedin.com/company/…"],
    ["Doing business as", "dba", 'customFields["dba"]', "Agile Six"],
    ["Vision", "vision", 'customFields["vision"]', "…"],
    ["Description", "description", 'customFields["description"]', "…"],
    ["GuideStar profile", "guidestarProfile", 'customFields["guidestarProfile"]', "https://…"],
  ]),
  {
    label: "IRS public charity status",
    sharing: "temelio-only",
    commonGrants: 'customFields["irsRecipientStatus"]',
    temelio: { key: "irsRecipientStatus", type: "IRS990Status | null", example: "PC" },
    note:
      "A 509(a) class, such as public charity or private foundation. Fluxx's `type` " +
      "separates `us_pf` from `us_npo` but carries nothing finer. See `VALUE_SETS.irsStatus`.",
  },
  {
    label: "Temelio grantee id",
    sharing: "temelio-only",
    commonGrants: "id, identifiers.systemId",
    temelio: { key: "nonprofitId", type: "string (uuid)", example: "<uuid>" },
  },
  ...temelioDropped([
    [
      "Organization name (mirror)",
      "organizationName",
      "string | null",
      "Agile Six Applications, Inc.",
    ],
    ["Foundation id", "foundationId", "string (uuid) | null", "<uuid>"],
    ["Grantee entity type", "entityType", "ORGANIZATION | INDIVIDUAL", "ORGANIZATION"],
    ["Has a fiscal sponsor", "hasFiscalSponsor", "boolean", "false"],
    ["Fiscal sponsor", "fiscalSponsor", "FiscalSponsor | null", "null"],
    ["Foundation custom fields", "customFields", "object (uuid keys) | null", '{ "<uuid>": … }'],
    ["Tags", "tags", "array", "[]"],
    ["Entity tags", "entityTags", "array", "[]"],
    ["Entity tag details", "entityTagDetails", "array | null", "[]"],
    ["Submission tags", "submissionTags", "array", "[]"],
    ["Proposal tags", "proposalTags", "array | null", "[]"],
    ["Statuses", "statuses", "array", "[]"],
    ["Custom statuses", "customStatuses", "array", "[]"],
    ["Coloured tags", "coloredTags", "array | null", "[]"],
    ["Total awarded", "totalAwarded", "number | null", "0"],
    ["Next payment date", "nextPaymentDate", "string | null", "null"],
    ["Foundation point of contact", "foundationPOC", "FoundationUser | null", "null"],
    ["Foundation point of contact id", "foundationPOCId", "string | null", "null"],
    ["Primary contact", "primaryContact", "NonprofitUser | null", "null"],
    ["Signatory", "signatory", "NonprofitUser | null", "null"],
    ["Submission details", "submissionDetails", "array | null", "[]"],
    [
      "Additional info (IRS, Plaid)",
      "additionalInfo",
      "NonprofitAdditionalInfo | null",
      '{ "irsData": …, "plaidData": … }',
    ],
    ["Interaction additional info", "interactionAdditionalInfo", "object | null", "null"],
    ["OFAC flags", "ofacFlags", "OfacFlags | null", "null"],
    ["Send email", "sendEmail", "boolean", "false"],
    ["Completed onboarding", "completedOnboarding", "boolean", "false"],
    ["Completed onboarding at", "completedOnboardingAt", "string | null", "null"],
    ["Logo", "organizationLogo", "string | null", "null"],
    ["IRS determination letter", "irsDeterminationLetter", "string | null", "null"],
  ]),
];

/** Every field on either platform. */
export const INVENTORY: readonly InventoryEntry[] = [
  ...SHARED_FIELDS,
  ...FLUXX_ONLY_FIELDS,
  ...TEMELIO_ONLY_FIELDS,
];

/** Both platforms' values for a field that may need a value map. */
export interface ValueSet {
  fluxx: { key: string; values: readonly string[]; note: string };
  temelio: { key: string | null; values: readonly string[]; note: string };
}

/**
 * The value sets behind every field a value map might translate.
 *
 * Only tax status is shared and needs one. Classification and IRS status are
 * listed because the plan expected them to be shared: they are not, and the
 * sets are what shows it.
 */
export const VALUE_SETS = {
  taxStatus: {
    fluxx: {
      key: "nonprofitClass",
      values: ["501c3", "501c4", "501c6"],
      note:
        "Observed. Spelled `501c<subsection>`, which suggests the full set is the IRS " +
        "subsection codes; only these three were seen. Absent on a private foundation.",
    },
    temelio: {
      key: "legalStatus",
      values: ["501(c)3"],
      note:
        "Free text (`string` in the spec), so any spelling is accepted. Observed once. " +
        "Whether Temelio's own form constrains it is unconfirmed without a sandbox write.",
    },
  },
  classification: {
    fluxx: {
      key: "nteeCode",
      values: ["A510", "B122", "B430", "C30", "W20"],
      note: "Observed. The set is the public NTEE-CC code list: a letter A–Z and two or three digits.",
    },
    temelio: {
      key: null,
      values: [],
      note:
        "No field on the grantee record. NTEE appears only on Temelio's directory search " +
        "results and Candid data, neither readable nor writable through the metadata route.",
    },
  },
  country: {
    fluxx: {
      key: "location.country",
      values: ["US"],
      note: "Observed. The register is the IRS's, so every record is US.",
    },
    temelio: {
      key: "headquarters.country",
      values: ["US"],
      note:
        "Free text in the spec; observed `US`. CommonGrants takes a name or an ISO code, " +
        "so no map is needed while both hold ISO alpha-2.",
    },
  },
  irsStatus: {
    fluxx: {
      key: "irsStatus",
      values: ["active_all_sources", "active_bmf_only"],
      note: "Observed. Which IRS lists the organization appears on — standing, not class.",
    },
    temelio: {
      key: "irsRecipientStatus",
      values: [
        "PF",
        "POF",
        "EOF",
        "PC",
        "GOV",
        "SO_DP",
        "SO_I",
        "SO_II",
        "SO_III_FI",
        "SO_III_NFI",
        "TPS",
        "NC",
        "I",
      ],
      note: "The spec's `IRS990Status` enum — a 509(a) class. A different fact from Fluxx's.",
    },
  },
} as const satisfies Record<string, ValueSet>;

/** A projected score under one reading of open question 3. */
export interface ProjectedScore {
  /** Shared fields counted. */
  shared: number;
  pass: number;
  atRisk: number;
  fail: number;
}

const RANK: Record<Outcome, number> = { pass: 0, "at-risk": 1, fail: 2 };

/**
 * How many shared fields are expected to pass, before any round trip is run.
 *
 * Counting the address as one field, it takes the worst outcome among its
 * parts: an address that loses its second line has not survived the trip.
 */
export function projectedScore(rule: CountingRule, address: "one" | "five"): ProjectedScore {
  const outcomes: Outcome[] = [];
  let addressOutcome: Outcome | undefined;

  for (const field of SHARED_FIELDS) {
    const outcome = field.projected[rule].outcome;

    if (address === "one" && field.group === "address") {
      addressOutcome =
        addressOutcome && RANK[addressOutcome] >= RANK[outcome] ? addressOutcome : outcome;
    } else {
      outcomes.push(outcome);
    }
  }

  if (addressOutcome) {
    outcomes.push(addressOutcome);
  }

  return {
    shared: outcomes.length,
    pass: outcomes.filter((outcome) => outcome === "pass").length,
    atRisk: outcomes.filter((outcome) => outcome === "at-risk").length,
    fail: outcomes.filter((outcome) => outcome === "fail").length,
  };
}

/** Fluxx fields the adapter drops: provenance, financials and its own ids. */
function fluxxDropped(
  rows: readonly (readonly [string, string, string, string])[],
): FluxxOnlyEntry[] {
  return rows.map(([label, key, type, example]) => ({
    label,
    sharing: "fluxx-only",
    commonGrants: null,
    fluxx: { key, type, example },
  }));
}

/** Temelio profile fields with a CommonGrants home Fluxx has no counterpart for. */
function temelioMapped(
  rows: readonly (readonly [string, string, string, string])[],
): TemelioOnlyEntry[] {
  return rows.map(([label, key, commonGrants, example]) => ({
    label,
    sharing: "temelio-only",
    commonGrants,
    temelio: { key, type: key === "mailingAddress" ? "Address | null" : "string | null", example },
  }));
}

/** Temelio's funder-side bookkeeping, which the adapter drops. */
function temelioDropped(
  rows: readonly (readonly [string, string, string, string])[],
): TemelioOnlyEntry[] {
  return rows.map(([label, key, type, example]) => ({
    label,
    sharing: "temelio-only",
    commonGrants: null,
    temelio: { key, type, example },
  }));
}
