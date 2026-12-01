import { describe, expect, it } from "vitest";
import { OrganizationBaseSchema } from "@cg-link/org-sync/schemas";
import { SHARED_CUSTOM_FIELDS } from "@cg-link/org-sync/utils";
import { AGILE_SIX_EIN, FLUXX_ORG_ID, FLUXX_SEED } from "@cg-link/seed";
import { AGILE_SIX_FLUXX_RECORD } from "./fixture.js";
import {
  DROPPED_FIELDS,
  einFromOrgId,
  FLUXX_SYSTEM_REGISTRY,
  fluxxOrgId,
  MAPPED_FIELDS,
  toFluxxRecord,
  toOrganization,
} from "./mapping.js";
import { FluxxRecordSchema } from "./records.js";
import type { FluxxRecord } from "./records.js";

/** A record with only the keys Fluxx always sends, for hand-built cases that need a few more. */
const bareRecord: FluxxRecord = {
  id: "us_ein.123456789.TEST",
  ein: "123456789",
  name: "Test Org",
  type: "us_npo",
};

const customField = (name: string, value: string) => ({
  name,
  fieldType: "string" as const,
  value,
});

describe("toOrganization", () => {
  it("matches the CommonGrants-shape seed for the same vendor record", () => {
    const record = FluxxRecordSchema.parse(AGILE_SIX_FLUXX_RECORD);

    expect(toOrganization(record)).toEqual(FLUXX_SEED);
  });

  it("parses under the shared organization schema", () => {
    const record = FluxxRecordSchema.parse(AGILE_SIX_FLUXX_RECORD);
    const result = OrganizationBaseSchema.safeParse(toOrganization(record));

    expect(result.error?.issues ?? []).toEqual([]);
    expect(result.success).toBe(true);
  });

  it("sets the name, EIN, website, mission, founding year and primary address of a full record", () => {
    const org = toOrganization(FluxxRecordSchema.parse(AGILE_SIX_FLUXX_RECORD));

    expect(org.name).toBe("Agile Six Applications, Inc.");
    expect(org.identifiers?.["org:us:ein"]).toEqual({
      registry: { code: "org:us:ein", url: "https://commongrants.org/registries/org-us-ein" },
      id: AGILE_SIX_EIN,
    });
    expect(org.socials?.website).toBe("https://www.agile6.com");
    expect(org.mission).toBe(FluxxRecordSchema.parse(AGILE_SIX_FLUXX_RECORD).missionAsFiled?.text);
    expect(org.yearFounded).toBe("2015");
    expect(org.addresses?.primary).toEqual({
      street1: "600 B STREET",
      city: "SAN DIEGO",
      stateOrProvince: "CA",
      postalCode: "92101",
      country: "US",
    });
  });

  it("carries the record id as both the org id and the system identifier", () => {
    const org = toOrganization(FluxxRecordSchema.parse(AGILE_SIX_FLUXX_RECORD));

    expect(org.id).toBe(FLUXX_ORG_ID);
    expect(org.identifiers?.systemId).toEqual({
      registry: { code: FLUXX_SYSTEM_REGISTRY },
      id: FLUXX_ORG_ID,
    });
  });

  it("maps a record with only the required keys to just an id, a name and identifiers", () => {
    const id = fluxxOrgId("123456789");

    expect(toOrganization(bareRecord)).toEqual({
      id,
      name: "Test Org",
      identifiers: {
        systemId: { registry: { code: FLUXX_SYSTEM_REGISTRY }, id },
        "org:us:ein": {
          registry: { code: "org:us:ein", url: "https://commongrants.org/registries/org-us-ein" },
          id: "123456789",
        },
      },
    });
  });

  it("trims the name", () => {
    expect(toOrganization({ ...bareRecord, name: "  Test Org \n" }).name).toBe("Test Org");
  });

  it.each([
    ["absent", undefined],
    ["null", null],
    ["blank", "   "],
  ] as const)("leaves out socials when the website is %s", (_label, website) => {
    expect(toOrganization({ ...bareRecord, website }).socials).toBeUndefined();
  });

  it("falls back to the description when the mission as filed is absent", () => {
    const org = toOrganization({ ...bareRecord, description: "WE BUILD THINGS." });

    expect(org.mission).toBe("WE BUILD THINGS.");
  });

  it("prefers the mission as filed over the description", () => {
    const org = toOrganization({
      ...bareRecord,
      missionAsFiled: { text: "AS FILED." },
      description: "SOMETHING ELSE.",
    });

    expect(org.mission).toBe("AS FILED.");
  });

  it("leaves out the mission when there is neither a mission as filed nor a description", () => {
    expect(toOrganization(bareRecord).mission).toBeUndefined();
  });

  it("does not repeat a description that equals the mission as a custom field", () => {
    const org = toOrganization(FluxxRecordSchema.parse(AGILE_SIX_FLUXX_RECORD));

    expect(Object.keys(org.customFields ?? {})).not.toContain("description");
  });

  it.each([
    ["1800", 1800, "1800"],
    ["2015", 2015, "2015"],
    ["absent", undefined, undefined],
    ["zero", 0, undefined],
    ["two digits", 99, undefined],
    ["five digits", 12345, undefined],
    ["next year", new Date().getUTCFullYear() + 1, undefined],
  ] as const)("maps a founded year of %s to %s", (_label, foundedYear, expected) => {
    expect(toOrganization({ ...bareRecord, foundedYear }).yearFounded).toBe(expected);
  });

  it("never sets a street2 on the primary address", () => {
    const org = toOrganization(FluxxRecordSchema.parse(AGILE_SIX_FLUXX_RECORD));

    expect(org.addresses?.primary).not.toHaveProperty("street2");
  });

  it.each(["street", "city", "state", "postalCode", "country"] as const)(
    "leaves out the addresses when the location has no %s",
    (key) => {
      const location = {
        street: "600 B STREET",
        city: "SAN DIEGO",
        state: "CA",
        postalCode: "92101",
        country: "US",
      };

      expect(
        toOrganization({ ...bareRecord, location: { ...location, [key]: null } }).addresses,
      ).toBeUndefined();
      expect(
        toOrganization({ ...bareRecord, location: { ...location, [key]: " " } }).addresses,
      ).toBeUndefined();
    },
  );

  it("carries tax status, classification, IRS status and ruling year as shared custom fields", () => {
    const org = toOrganization(FluxxRecordSchema.parse(AGILE_SIX_FLUXX_RECORD));
    const { taxStatus, classification, irsStatus, rulingYear } = SHARED_CUSTOM_FIELDS;

    expect(org.customFields).toEqual({
      [taxStatus]: customField(taxStatus, "501(c)(3)"),
      [classification]: customField(classification, "W20"),
      [irsStatus]: customField(irsStatus, "active_all_sources"),
      [rulingYear]: customField(rulingYear, "2016"),
    });
  });

  it("carries a class it cannot map under taxStatus unchanged, and says so", () => {
    const status = toOrganization({ ...bareRecord, nonprofitClass: "501d" }).customFields?.[
      SHARED_CUSTOM_FIELDS.taxStatus
    ];

    expect(status?.value).toBe("501d");
    expect(status?.description).toEqual(expect.any(String));
  });

  it("omits the custom fields the record does not carry", () => {
    const org = toOrganization({ ...bareRecord, nteeCode: "W20" });

    expect(org.customFields).toEqual({
      [SHARED_CUSTOM_FIELDS.classification]: customField(
        SHARED_CUSTOM_FIELDS.classification,
        "W20",
      ),
    });
  });

  it("leaves out customFields when the record carries none of them", () => {
    expect(toOrganization(bareRecord)).not.toHaveProperty("customFields");
  });
});

describe("toFluxxRecord", () => {
  const bareOrg = {
    id: "00000000-0000-4000-8000-000123456789",
    name: "Test Org",
    identifiers: {
      "org:us:ein": {
        registry: { code: "org:us:ein", url: "https://commongrants.org/registries/org-us-ein" },
        id: "123456789",
      },
    },
  };

  it("produces a record that parses under the Fluxx record schema", () => {
    const result = FluxxRecordSchema.safeParse(toFluxxRecord(FLUXX_SEED));

    expect(result.error?.issues ?? []).toEqual([]);
    expect(result.success).toBe(true);
  });

  it("round-trips the seed back to itself through toOrganization", () => {
    expect(toOrganization(toFluxxRecord(FLUXX_SEED))).toEqual(FLUXX_SEED);
  });

  it("derives the ids, type and EIN from the organization's EIN", () => {
    const record = toFluxxRecord(FLUXX_SEED);

    expect(record.ein).toBe(AGILE_SIX_EIN);
    expect(record.id).toBe(`us_ein.${AGILE_SIX_EIN}`);
    expect(record.fluxxId).toBe(`fluxx:us.ein.${AGILE_SIX_EIN}`);
    expect(record.type).toBe("us_npo");
  });

  it("turns the founding year and ruling year into numbers", () => {
    const record = toFluxxRecord(FLUXX_SEED);

    expect(record.foundedYear).toBe(2015);
    expect(record.rulingYear).toBe(2016);
  });

  it("files the mission as filed with no tax year and repeats it as the description", () => {
    const record = toFluxxRecord({ ...bareOrg, mission: "WE BUILD THINGS." });

    expect(record.missionAsFiled).toEqual({ text: "WE BUILD THINGS.", taxYear: null });
    expect(record.description).toBe("WE BUILD THINGS.");
  });

  it("joins street1 and street2 into the one street line Fluxx has", () => {
    const record = toFluxxRecord({
      ...bareOrg,
      addresses: {
        primary: {
          street1: "600 B STREET",
          street2: "SUITE 100",
          city: "SAN DIEGO",
          stateOrProvince: "CA",
          postalCode: "92101-1234",
          country: "US",
        },
      },
    });

    expect(record.location).toEqual({
      street: "600 B STREET, SUITE 100",
      city: "SAN DIEGO",
      state: "CA",
      postalCode: "92101-1234",
      country: "US",
    });
  });

  it("sends null for every field the organization lacks", () => {
    const record = toFluxxRecord(bareOrg);

    expect(record.website).toBeNull();
    expect(record.location).toBeNull();
    expect(record.missionAsFiled).toBeNull();
    expect(record.foundedYear).toBeNull();
    expect(record.nonprofitClass).toBeNull();
  });

  it("writes the canonical 501(c)(3) tax status as 501c3", () => {
    const record = toFluxxRecord({
      ...bareOrg,
      customFields: {
        [SHARED_CUSTOM_FIELDS.taxStatus]: customField(SHARED_CUSTOM_FIELDS.taxStatus, "501(c)(3)"),
      },
    });

    expect(record.nonprofitClass).toBe("501c3");
  });
});

describe("fluxxOrgId and einFromOrgId", () => {
  it("derives the seed's id from the Agile Six EIN", () => {
    expect(fluxxOrgId(AGILE_SIX_EIN)).toBe(FLUXX_ORG_ID);
    expect(fluxxOrgId("123456789")).toBe("00000000-0000-4000-8000-000123456789");
  });

  it("returns the same id for the same EIN", () => {
    expect(fluxxOrgId("271067272")).toBe(fluxxOrgId("271067272"));
  });

  it.each(["123456789", "271067272", "012345678", "000000001"] as const)(
    "reads the EIN %s back out of its own id",
    (ein) => {
      expect(einFromOrgId(fluxxOrgId(ein))).toBe(ein);
    },
  );

  it.each([
    ["a Temelio-style id", "412fd95e-f4aa-41c0-96da-5822254f280a"],
    ["garbage", "not-an-id"],
    ["an empty string", ""],
  ] as const)("reads no EIN out of %s", (_label, id) => {
    expect(einFromOrgId(id)).toBeUndefined();
  });
});

describe("MAPPED_FIELDS and DROPPED_FIELDS", () => {
  it("classify every key the fixture carries, without overlap", () => {
    const fixtureKeys = new Set(Object.keys(AGILE_SIX_FLUXX_RECORD));
    const mapped = new Set(MAPPED_FIELDS);
    const dropped = new Set(DROPPED_FIELDS);
    const overlap = [...mapped].filter((key) => dropped.has(key));

    expect(mapped.size).toBeGreaterThan(0);
    expect(dropped.size).toBeGreaterThan(0);
    expect(overlap).toEqual([]);
    expect(new Set([...mapped, ...dropped])).toEqual(fixtureKeys);
  });

  it("name the keys the mapping reads and the ones it ignores", () => {
    expect(MAPPED_FIELDS).toEqual(
      expect.arrayContaining([
        "ein",
        "name",
        "website",
        "location",
        "missionAsFiled",
        "description",
        "foundedYear",
        "rulingYear",
        "nonprofitClass",
        "nteeCode",
        "irsStatus",
      ]),
    );
    expect(DROPPED_FIELDS).toEqual(
      expect.arrayContaining([
        "latestFinancial",
        "totalAssets",
        "sources",
        "asOf",
        "disclaimer",
        "fluxxId",
        "id",
      ]),
    );
  });
});
