/**
 * Every shared field, taken Fluxx → CommonGrants → Temelio → CommonGrants →
 * Fluxx and the reverse, and compared to where it started.
 *
 * Both adapters' real mappings do the translating. The Temelio legs write
 * through `TemelioOrgStore` over `FakeTemelioApi`, so the record measured is
 * the one Temelio's own merge would leave, not one assembled here. Each write
 * lands on a fresh, empty grantee: writing back onto the record a value came
 * from would leave anything unchanged at CommonGrants' precision untouched,
 * and a founding date that loses its month and day would then look as though
 * it had survived.
 *
 * The cases are the two fixtures plus edge values from the inventory. A field
 * is judged on its worst case, since "deterministic for every documented
 * value" is what the metric claims.
 */

import { toFluxxRecord, toOrganization as fromFluxx } from "@cg-link/fluxx-adapter/fluxx/mapping";
import { AGILE_SIX_FLUXX_RECORD } from "@cg-link/fluxx-adapter/fluxx/fixture";
import { FluxxRecordSchema, type FluxxRecord } from "@cg-link/fluxx-adapter/fluxx/records";
import { taxStatusFromFluxx } from "@cg-link/fluxx-adapter/fluxx/values";
import { AGILE_SIX_TEMELIO_RECORD, FakeTemelioApi } from "@cg-link/temelio-adapter/temelio/fixture";
import { TemelioRecordSchema, type TemelioRecord } from "@cg-link/temelio-adapter/temelio/records";
import { TemelioOrgStore } from "@cg-link/temelio-adapter/temelio/store";
import { taxStatusFromTemelio } from "@cg-link/temelio-adapter/temelio/values";
import type { Organization } from "@cg-link/org-sync/schemas";
import { SHARED_FIELDS, type CountingRule } from "./inventory.js";
import { DIRECTIONS, type Direction, type FieldResult, type Verdict } from "./score.js";

/** How to read one shared field off each vendor's record, raw and canonical. */
export interface Probe {
  label: string;
  fluxx: (record: FluxxRecord) => unknown;
  temelio: (record: TemelioRecord) => unknown;

  /** The field at the precision both systems share. Defaults to the raw value. */
  canonical?: {
    fluxx: (record: FluxxRecord) => unknown;
    temelio: (record: TemelioRecord) => unknown;
  };

  /** A field Temelio refuses to store, judged on its translation alone. */
  readOnlyOnTemelio?: (org: Organization) => unknown;
}

/** One probe per entry in `SHARED_FIELDS`, under the same label. */
export const PROBES: readonly Probe[] = [
  {
    label: "Legal name",
    fluxx: (record) => record.name,
    temelio: (record) => record.legalName,
    readOnlyOnTemelio: (org) => org.name,
  },
  { label: "EIN", fluxx: (record) => record.ein, temelio: (record) => record.ein },
  { label: "Website", fluxx: (record) => record.website, temelio: (record) => record.website },
  {
    label: "Mission",
    fluxx: (record) => record.missionAsFiled?.text,
    temelio: (record) => record.mission,
  },
  {
    label: "Year founded",
    fluxx: (record) => record.foundedYear,
    temelio: (record) => record.foundingDate,
    canonical: {
      fluxx: (record) => (record.foundedYear == null ? null : String(record.foundedYear)),
      temelio: (record) => record.foundingDate?.slice(0, 4),
    },
  },
  {
    label: "Street",
    fluxx: (record) => record.location?.street,
    temelio: (record) => record.headquarters?.address1,
    canonical: {
      fluxx: (record) => record.location?.street,
      temelio: (record) =>
        [record.headquarters?.address1, record.headquarters?.address2]
          .filter((line) => line?.trim())
          .join(", "),
    },
  },
  {
    label: "City",
    fluxx: (record) => record.location?.city,
    temelio: (record) => record.headquarters?.city,
  },
  {
    label: "State",
    fluxx: (record) => record.location?.state,
    temelio: (record) => record.headquarters?.state,
  },
  {
    label: "Postal code",
    fluxx: (record) => record.location?.postalCode,
    temelio: (record) => record.headquarters?.zipcode,
  },
  {
    label: "Country",
    fluxx: (record) => record.location?.country,
    temelio: (record) => record.headquarters?.country,
  },
  {
    label: "Tax status",
    fluxx: (record) => record.nonprofitClass,
    temelio: (record) => record.legalStatus,
    canonical: {
      fluxx: (record) =>
        record.nonprofitClass ? taxStatusFromFluxx(record.nonprofitClass).value : null,
      temelio: (record) =>
        record.legalStatus ? taxStatusFromTemelio(record.legalStatus).value : null,
    },
  },
];

/** A record to start a round trip from, named for the report. */
interface Case<T> {
  name: string;
  record: T;
}

const FLUXX_FIXTURE = FluxxRecordSchema.parse(AGILE_SIX_FLUXX_RECORD);
const TEMELIO_FIXTURE = TemelioRecordSchema.parse(AGILE_SIX_TEMELIO_RECORD);

/** Fluxx-origin records: the fixture, and the edge values seen on live records. */
export const FLUXX_CASES: readonly Case<FluxxRecord>[] = [
  { name: "Fluxx fixture", record: FLUXX_FIXTURE },
  {
    name: "Fluxx 501(c)(4), nine-digit ZIP, suite on the street line",
    record: {
      ...FLUXX_FIXTURE,
      nonprofitClass: "501c4",
      location: {
        street: "134 WEST 37TH STREET - 11 FL",
        city: "WASHINGTON",
        state: "DC",
        postalCode: "200622000",
        country: "US",
      },
    },
  },
];

/** Temelio-origin records: the fixture, and the edge values its free text allows. */
export const TEMELIO_CASES: readonly Case<TemelioRecord>[] = [
  { name: "Temelio fixture", record: TEMELIO_FIXTURE },
  {
    name: "Temelio founding date mid-year, documented tax status, ZIP+4",
    record: {
      ...TEMELIO_FIXTURE,
      foundingDate: "2015-03-14",
      legalStatus: "501(c)3",
      headquarters: { ...TEMELIO_FIXTURE.headquarters, zipcode: "92101-1234" },
    },
  },
];

/** The id of the empty grantee each Temelio leg writes into. */
const BLANK_ID = "00000000-0000-4000-8000-00000000b1a7";

/** Take every shared field both ways and judge it under both rules. */
export async function roundTrip(): Promise<FieldResult[]> {
  const observations: Observation[] = [];

  for (const { name, record } of FLUXX_CASES) {
    const org = fromFluxx(record);
    const { stored } = await writeToTemelio(org);
    const back = toFluxxRecord(stored);

    for (const probe of PROBES) {
      observations.push({
        label: probe.label,
        direction: "fluxx-temelio-fluxx",
        verdicts: judge(probe, name, org, {
          strict: [probe.fluxx(record), probe.fluxx(back)],
          canonical: [
            (probe.canonical?.fluxx ?? probe.fluxx)(record),
            (probe.canonical?.fluxx ?? probe.fluxx)(back),
          ],
          original: blank(probe.fluxx(record)),
        }),
      });
    }
  }

  for (const { name, record } of TEMELIO_CASES) {
    const org = await readFromTemelio(record);
    const viaFluxx = fromFluxx(toFluxxRecord(org));
    const { raw } = await writeToTemelio(viaFluxx);

    for (const probe of PROBES) {
      observations.push({
        label: probe.label,
        direction: "temelio-fluxx-temelio",
        verdicts: judge(probe, name, viaFluxx, {
          strict: [probe.temelio(record), probe.temelio(raw)],
          canonical: [
            (probe.canonical?.temelio ?? probe.temelio)(record),
            (probe.canonical?.temelio ?? probe.temelio)(raw),
          ],
          original: blank(probe.temelio(record)),
        }),
      });
    }
  }

  return SHARED_FIELDS.map((field) => ({
    label: field.label,
    ...(field.group ? { group: field.group } : {}),
    verdicts: Object.fromEntries(
      DIRECTIONS.map((direction) => [
        direction,
        worst(observations.filter((o) => o.label === field.label && o.direction === direction)),
      ]),
    ) as FieldResult["verdicts"],
  }));
}

interface Observation {
  label: string;
  direction: Direction;
  verdicts: Record<CountingRule, Verdict>;
}

/**
 * One field in one case, under both rules.
 *
 * A field Temelio refuses to store is judged on whether its value reached
 * CommonGrants unchanged — the last point before the refusal — since the
 * round trip itself can only ever bring back what the blank grantee held.
 */
function judge(
  probe: Probe,
  name: string,
  translated: Organization,
  values: { strict: [unknown, unknown]; canonical: [unknown, unknown]; original: unknown },
): Record<CountingRule, Verdict> {
  const verdict = ([before, after]: [unknown, unknown]): Verdict => {
    if (same(before, after)) {
      return { outcome: "pass" };
    }

    if (probe.readOnlyOnTemelio && same(values.original, probe.readOnlyOnTemelio(translated))) {
      return {
        outcome: "not-writable",
        reason: `${name}: translates unchanged, but Temelio does not store it`,
      };
    }

    return {
      outcome: "lossy",
      reason: `${name}: ${show(before)} came back ${show(after)}`,
    };
  };

  return { strict: verdict(values.strict), canonical: verdict(values.canonical) };
}

/**
 * The worst verdict across cases, per rule: lossy, then not-writable, then
 * pass — with the reason from every case that reached it, not just the first.
 */
function worst(observations: readonly Observation[]): Record<CountingRule, Verdict> {
  const rank = { pass: 0, "not-writable": 1, lossy: 2 } as const;
  const pick = (rule: CountingRule): Verdict => {
    const verdicts = observations.map((observation) => observation.verdicts[rule]);
    const outcome = verdicts.reduce<Verdict["outcome"]>(
      (a, b) => (rank[b.outcome] > rank[a] ? b.outcome : a),
      "pass",
    );
    const reasons = verdicts
      .filter((verdict) => verdict.outcome === outcome && verdict.reason)
      .map((verdict) => verdict.reason);

    return reasons.length > 0 ? { outcome, reason: reasons.join("; ") } : { outcome };
  };

  return { strict: pick("strict"), canonical: pick("canonical") };
}

/** Write a profile into a fresh, empty Temelio grantee, and read back what Temelio kept. */
export async function writeToTemelio(
  org: Organization,
): Promise<{ stored: Organization; raw: TemelioRecord }> {
  const api = new FakeTemelioApi([TemelioRecordSchema.parse({ nonprofitId: BLANK_ID })]);
  const store = new TemelioOrgStore({ api, allowlist: [BLANK_ID] });
  const stored = await store.write({ ...org, id: BLANK_ID });
  const raw = api.records.get(BLANK_ID);

  if (!stored || !raw) {
    throw new Error("The blank Temelio grantee refused the write");
  }

  return { stored, raw };
}

/** Read a Temelio record the way the adapter does. */
async function readFromTemelio(record: TemelioRecord): Promise<Organization> {
  const store = new TemelioOrgStore({
    api: new FakeTemelioApi([record]),
    allowlist: [record.nonprofitId],
  });
  const org = await store.read(record.nonprofitId);

  if (!org) {
    throw new Error(`Temelio held no record for ${record.nonprofitId}`);
  }

  return org;
}

/** Absent, `null` and `""` are one value: nothing held. */
export function blank(value: unknown): unknown {
  return value === undefined || value === "" ? null : value;
}

function same(a: unknown, b: unknown): boolean {
  return blank(a) === blank(b);
}

function show(value: unknown): string {
  return blank(value) === null ? "nothing" : `\`${String(value)}\``;
}
