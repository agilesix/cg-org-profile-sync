import { AGILE_SIX_EIN, FLUXX_SEED } from "@cg-link/seed";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AGILE_SIX_FLUXX_RECORD, FakeFluxxApi } from "./fixture.js";
import { FluxxRecordSchema, NONPROFIT_TYPES } from "./records.js";

/** The top-level keys of a real Code for America record, captured 2026-12-01. */
const REAL_RECORD_KEYS = [
  "id",
  "ein",
  "fluxxId",
  "name",
  "type",
  "nonprofitClass",
  "nteeCode",
  "isFunder",
  "totalAssets",
  "location",
  "website",
  "irsStatus",
  "exchangeUrl",
  "source",
  "sourceLabel",
  "jurisdiction",
  "sourceUrl",
  "asOf",
  "sources",
  "description",
  "foundedYear",
  "rulingYear",
  "missionAsFiled",
  "fiscalYearEndMonth",
  "irsStatusDescription",
  "lastSeenInPub78",
  "lastSeenInBmf",
  "latestFinancial",
  "disclaimer",
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AGILE_SIX_FLUXX_RECORD", () => {
  it("carries every key a real Fluxx record does", () => {
    expect(Object.keys(AGILE_SIX_FLUXX_RECORD).sort()).toEqual([...REAL_RECORD_KEYS].sort());
  });

  it("parses as a nonprofit with the Agile Six EIN", () => {
    const result = FluxxRecordSchema.safeParse(AGILE_SIX_FLUXX_RECORD);

    expect(result.error?.issues ?? []).toEqual([]);
    expect(result.success).toBe(true);
    expect(NONPROFIT_TYPES.has(result.data?.type ?? "")).toBe(true);
    expect(result.data?.ein).toBe(AGILE_SIX_EIN);
  });

  it("is upper-cased where IRS data is, which is everywhere but the name", () => {
    const record = FluxxRecordSchema.parse(AGILE_SIX_FLUXX_RECORD);
    const upper = [record.location?.street, record.location?.city, record.missionAsFiled?.text];

    expect(upper).toEqual(upper.map((value) => value?.toUpperCase()));
    expect(upper.every((value) => typeof value === "string" && value.length > 0)).toBe(true);
  });

  it("describes the same organization as FLUXX_SEED", () => {
    const record = FluxxRecordSchema.parse(AGILE_SIX_FLUXX_RECORD);

    expect({
      name: record.name,
      mission: record.missionAsFiled?.text,
      website: record.website,
      foundedYear: record.foundedYear,
    }).toEqual({
      name: FLUXX_SEED.name,
      mission: FLUXX_SEED.mission?.toUpperCase(),
      website: FLUXX_SEED.socials?.website,
      foundedYear: Number(FLUXX_SEED.yearFounded),
    });
  });
});

describe("FakeFluxxApi", () => {
  it("serves the Agile Six record with no network", async () => {
    const fetchSpy = vi.fn(() => {
      throw new Error("network is off");
    });
    vi.stubGlobal("fetch", fetchSpy);

    const record = await new FakeFluxxApi().read(AGILE_SIX_EIN);

    expect(record).toEqual(FluxxRecordSchema.parse(AGILE_SIX_FLUXX_RECORD));
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("answers undefined for an EIN it does not hold", async () => {
    expect(await new FakeFluxxApi().read("987654321")).toBeUndefined();
  });

  it("returns a copy, so a caller cannot change what the next read sees", async () => {
    const api = new FakeFluxxApi();
    const first = await api.read(AGILE_SIX_EIN);
    if (first) first.name = "CHANGED";

    expect((await api.read(AGILE_SIX_EIN))?.name).not.toBe("CHANGED");
  });
});
