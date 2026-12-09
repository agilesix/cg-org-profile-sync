import { describe, expect, it } from "vitest";
import { OrganizationBaseSchema } from "@cg-link/org-sync/schemas";
import { SHARED_CUSTOM_FIELDS } from "@cg-link/org-sync/utils";
import { AGILE_SIX_EIN, CANDID_ORG_ID, CANDID_SEED, FLUXX_SEED } from "@cg-link/seed";
import { AGILE_SIX_CANDID_RECORD } from "./fixture.js";
import {
  CANDID_SYSTEM_REGISTRY,
  candidOrgId,
  DROPPED_FIELDS,
  einFromOrgId,
  MAPPED_FIELDS,
  toOrganization,
} from "./mapping.js";
import { CandidEnvelopeSchema, CandidSummarySchema } from "./records.js";

const fullSummary = () => CandidEnvelopeSchema.parse(AGILE_SIX_CANDID_RECORD).data.summary;

/** A summary with only the keys Candid always sends, plus whatever a case needs. */
const summaryWith = (extra: Record<string, unknown> = {}) =>
  CandidSummarySchema.parse({ ein: "12-3456789", organization_name: "Test Org", ...extra });

const nextYear = String(new Date().getUTCFullYear() + 1);

const fullAddress = {
  address_line_1: "1 Main St",
  city: "Austin",
  state: "TX",
  postal_code: "78701",
  country: "USA",
};

describe("toOrganization", () => {
  it("matches the CommonGrants-shape seed for the same vendor record", () => {
    expect(toOrganization(fullSummary())).toEqual(CANDID_SEED);
  });

  it("parses under the shared organization schema", () => {
    const result = OrganizationBaseSchema.safeParse(toOrganization(fullSummary()));

    expect(result.error?.issues ?? []).toEqual([]);
    expect(result.success).toBe(true);
  });

  it("sets the name, EIN, website, mission, founding year, address, email and phone of a full record", () => {
    const org = toOrganization(fullSummary());

    expect(org.name).toBe("Agile Six Applications, Inc.");
    expect(org.identifiers?.["org:us:ein"]?.id).toBe(AGILE_SIX_EIN);
    expect(org.socials?.website).toBe("https://www.agile6.com");
    expect(org.mission).toBe(CANDID_SEED.mission);
    expect(org.yearFounded).toBe("2015");
    expect(org.addresses?.primary).toEqual(CANDID_SEED.addresses?.primary);
    expect(org.emails?.primary).toBe("info@agile6.com");
    expect(org.phones?.primary.number).toBe("619-555-0100");
  });

  it("carries the derived id as both the org id and the system identifier", () => {
    const org = toOrganization(fullSummary());

    expect(org.id).toBe(CANDID_ORG_ID);
    expect(org.identifiers?.systemId).toEqual({
      registry: { code: CANDID_SYSTEM_REGISTRY },
      id: CANDID_ORG_ID,
    });
  });

  it("writes a hyphenated EIN as nine digits", () => {
    const org = toOrganization(summaryWith({ ein: "98-7654321" }));

    expect(org.identifiers?.["org:us:ein"]?.id).toBe("987654321");
  });

  it("carries tax status, classification and ruling year under the shared custom-field keys", () => {
    const fields = toOrganization(fullSummary()).customFields ?? {};

    expect(fields[SHARED_CUSTOM_FIELDS.taxStatus]?.value).toBe("501(c)(3)");
    expect(fields[SHARED_CUSTOM_FIELDS.classification]?.value).toBe("W20");
    expect(fields[SHARED_CUSTOM_FIELDS.rulingYear]?.value).toBe("2016");
  });

  it("holds the same tax status Fluxx's mapping produces for the same organization", () => {
    const fields = toOrganization(fullSummary()).customFields ?? {};
    const fluxxFields = FLUXX_SEED.customFields ?? {};

    expect(fields[SHARED_CUSTOM_FIELDS.taxStatus]?.value).toBe(
      fluxxFields[SHARED_CUSTOM_FIELDS.taxStatus]?.value,
    );
    expect(Object.keys(fields).every((key) => key in fluxxFields)).toBe(true);
    expect(Object.keys(fields)).not.toContain(SHARED_CUSTOM_FIELDS.irsStatus);
  });

  it("carries an unknown subsection as stored with a description flag", () => {
    const status = toOrganization(summaryWith({ subsection_code: "92" })).customFields?.[
      SHARED_CUSTOM_FIELDS.taxStatus
    ];

    expect(status?.value).toBe("92");
    expect(status?.description).toEqual(expect.any(String));
  });

  it("omits the custom fields the record does not carry", () => {
    expect(toOrganization(summaryWith()).customFields).toBeUndefined();
  });

  it.each([
    ["1800", "1800", "1800"],
    ["absent", undefined, undefined],
    ["zero", "0", undefined],
    ["leading zero", "0999", undefined],
    ["five digits", "20090", undefined],
    ["next year", nextYear, undefined],
  ] as const)("maps a founded year of %s to %s", (_label, year, expected) => {
    expect(toOrganization(summaryWith({ year_founded: year })).yearFounded).toBe(expected);
  });

  it.each([
    ["1800", "1800", "1800"],
    ["absent", undefined, undefined],
    ["zero", "0", undefined],
    ["leading zero", "0999", undefined],
    ["five digits", "20090", undefined],
    ["next year", nextYear, undefined],
  ] as const)("maps a ruling year of %s to %s", (_label, year, expected) => {
    const org = toOrganization(summaryWith({ ruling_year: year }));

    expect(org.customFields?.[SHARED_CUSTOM_FIELDS.rulingYear]?.value).toBe(expected);
  });

  it.each([
    ["blank", "  ", undefined],
    ["absent", undefined, undefined],
    ["scheme-less", "codeforamerica.org", "https://codeforamerica.org"],
    ["http", "http://x.org", "http://x.org"],
    ["https", "https://x.org", "https://x.org"],
    ["not a url", "not a url", undefined],
    ["bare scheme", "https://", undefined],
    ["two sites", "www.x.org, www.y.org", undefined],
  ] as const)("maps a %s website to %s", (_label, website, expected) => {
    expect(toOrganization(summaryWith({ website_url: website })).socials?.website).toBe(expected);
  });

  it("keeps a mission with line breaks", () => {
    const mission = "First line.\nSecond line.\r\nThird.";

    expect(toOrganization(summaryWith({ mission })).mission).toBe(mission);
  });

  describe("address", () => {
    it("picks the Main Address among several", () => {
      const org = toOrganization(
        summaryWith({
          addresses: [
            { ...fullAddress, address_line_1: "9 Other Rd", address_type: "Mailing Address" },
            { ...fullAddress, address_type: "Main Address" },
          ],
        }),
      );

      expect(org.addresses?.primary.street1).toBe("1 Main St");
    });

    it("falls back to the first entry when none is a Main Address", () => {
      const org = toOrganization(
        summaryWith({
          addresses: [
            { ...fullAddress, address_line_1: "7 First Ave", address_type: "Mailing Address" },
            { ...fullAddress, address_type: "Other" },
          ],
        }),
      );

      expect(org.addresses?.primary.street1).toBe("7 First Ave");
    });

    it("falls back to the flat fields when the listed address is incomplete", () => {
      const org = toOrganization(
        summaryWith({
          addresses: [{ address_line_1: null, city: "Nowhere", address_type: "Main Address" }],
          address_line_1: "5 Flat St",
          city: "Reno",
          state: "NV",
          zip: "89501",
        }),
      );

      expect(org.addresses?.primary.street1).toBe("5 Flat St");
    });

    it("falls back to the flat fields when there is no addresses list", () => {
      const org = toOrganization(
        summaryWith({
          address_line_1: "5 Flat St",
          address_line_2: "Floor 2",
          city: "Reno",
          state: "NV",
          zip: "89501",
        }),
      );

      expect(org.addresses?.primary).toEqual({
        street1: "5 Flat St",
        street2: "Floor 2",
        city: "Reno",
        stateOrProvince: "NV",
        postalCode: "89501",
        country: "US",
      });
    });

    it("maps address_line_2 to street2", () => {
      const org = toOrganization(
        summaryWith({ addresses: [{ ...fullAddress, address_line_2: "Suite 9" }] }),
      );

      expect(org.addresses?.primary.street2).toBe("Suite 9");
    });

    it.each(["USA", "United States"] as const)("maps the country %s to US", (country) => {
      const org = toOrganization(summaryWith({ addresses: [{ ...fullAddress, country }] }));

      expect(org.addresses?.primary.country).toBe("US");
    });

    it("leaves out the address when it is missing a city", () => {
      const org = toOrganization(summaryWith({ addresses: [{ ...fullAddress, city: undefined }] }));

      expect(org.addresses).toBeUndefined();
    });
  });

  describe("phone", () => {
    it("prefers the Preferred entry", () => {
      const org = toOrganization(
        summaryWith({
          telephone_numbers: [
            { telephone_number: "111-111-1111", telephone_type: "Office" },
            { telephone_number: "222-222-2222", telephone_type: "Preferred" },
          ],
        }),
      );

      expect(org.phones?.primary.number).toBe("222-222-2222");
    });

    it("otherwise takes the first non-Fax entry", () => {
      const org = toOrganization(
        summaryWith({
          telephone_numbers: [
            { telephone_number: "333-333-3333", telephone_type: "Fax" },
            { telephone_number: "444-444-4444", telephone_type: "Office" },
          ],
        }),
      );

      expect(org.phones?.primary.number).toBe("444-444-4444");
    });

    it("leaves out phones when the only number is a Fax", () => {
      const org = toOrganization(
        summaryWith({
          telephone_numbers: [{ telephone_number: "333-333-3333", telephone_type: "Fax" }],
        }),
      );

      expect(org.phones).toBeUndefined();
    });

    it("never reads contact_phone", () => {
      expect(toOrganization(summaryWith({ contact_phone: "555-555-5555" })).phones).toBeUndefined();
    });
  });

  describe("email", () => {
    it("maps contact_email to the primary email", () => {
      expect(toOrganization(summaryWith({ contact_email: "a@b.org" })).emails?.primary).toBe(
        "a@b.org",
      );
    });

    it.each(["", "  ", "n/a"] as const)("leaves out emails for %j", (contactEmail) => {
      expect(toOrganization(summaryWith({ contact_email: contactEmail })).emails).toBeUndefined();
    });
  });

  describe("NTEE classification", () => {
    const classification = (extra: Record<string, unknown>) =>
      toOrganization(summaryWith(extra)).customFields?.[SHARED_CUSTOM_FIELDS.classification]?.value;

    it("takes the first entry of ntee_codes", () => {
      expect(
        classification({
          ntee_codes: [{ ntee_code: "B25" }, { ntee_code: "C30" }],
          ntee_code: "Z99 - Other",
        }),
      ).toBe("B25");
    });

    it("falls back to the code before the dash in ntee_code when ntee_codes is empty", () => {
      expect(classification({ ntee_codes: [], ntee_code: "T50 - Philanthropy" })).toBe("T50");
    });

    it.each(["T50-Philanthropy", "T50 – Philanthropy", "T50"] as const)(
      "reads the code from ntee_code %j whatever separates it from the description",
      (nteeCode) => {
        expect(classification({ ntee_code: nteeCode })).toBe("T50");
      },
    );

    it("falls back to ntee_code when ntee_codes is absent", () => {
      expect(classification({ ntee_code: "T50 - Philanthropy" })).toBe("T50");
    });
  });
});

describe("candidOrgId and einFromOrgId", () => {
  it("derives the seeded id from the EIN", () => {
    expect(candidOrgId("123456789")).toBe("00000000-0000-4000-8001-000123456789");
    expect(candidOrgId(AGILE_SIX_EIN)).toBe(CANDID_ORG_ID);
  });

  it("round-trips the EIN", () => {
    expect(einFromOrgId(candidOrgId("987654321"))).toBe("987654321");
  });

  it.each([FLUXX_SEED.id, "not-a-uuid"] as const)("returns undefined for %s", (id) => {
    expect(einFromOrgId(id)).toBeUndefined();
  });
});

describe("MAPPED_FIELDS and DROPPED_FIELDS", () => {
  it("classify every key the fixture carries, without overlap", () => {
    const data = (AGILE_SIX_CANDID_RECORD as { data: Record<string, unknown> }).data;
    const { summary, ...siblings } = data;
    const fixtureKeys = new Set([
      ...Object.keys(summary as Record<string, unknown>),
      ...Object.keys(siblings),
    ]);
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
        "organization_name",
        "ein",
        "website_url",
        "mission",
        "year_founded",
        "ruling_year",
        "addresses",
        "telephone_numbers",
        "contact_email",
        "ntee_codes",
        "ntee_code",
        "subsection_code",
      ]),
    );
    expect(DROPPED_FIELDS).toEqual(
      expect.arrayContaining([
        "govt_registered_name",
        "contact_name",
        "contact_title",
        "contact_phone",
        "subsection_description",
        "logo_url",
        "programs",
        "financials",
        "operations",
      ]),
    );
  });
});

describe("CANDID_SYSTEM_REGISTRY", () => {
  it("names Candid as a system", () => {
    expect(CANDID_SYSTEM_REGISTRY).toBe("org:candid:system");
  });
});
