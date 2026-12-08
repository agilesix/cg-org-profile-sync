import { AGILE_SIX_EIN, CANDID_SEED } from "@cg-link/seed";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AGILE_SIX_CANDID_RECORD, FakeCandidApi } from "./fixture.js";
import { CandidEnvelopeSchema, CandidSummarySchema } from "./records.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AGILE_SIX_CANDID_RECORD", () => {
  it("is a whole Premier v4 response body with the hyphenated Agile Six EIN", () => {
    const result = CandidEnvelopeSchema.safeParse(AGILE_SIX_CANDID_RECORD);

    expect(result.error?.issues ?? []).toEqual([]);
    expect(result.success).toBe(true);
    expect(result.data?.data.summary.ein).toBe("12-3456789");
  });

  it("carries sibling sections beside the summary", () => {
    const data = (AGILE_SIX_CANDID_RECORD as { data?: Record<string, unknown> }).data ?? {};

    expect(Object.keys(data)).toEqual(
      expect.arrayContaining(["summary", "programs", "financials"]),
    );
  });

  it("carries keys the schema strips, so parsing is a real parse", () => {
    const raw = AGILE_SIX_CANDID_RECORD as { data?: Record<string, unknown> };
    const parsed = CandidEnvelopeSchema.parse(AGILE_SIX_CANDID_RECORD);

    expect(Object.keys(raw.data ?? {})).not.toEqual(Object.keys(parsed.data));
    expect(raw.data?.summary).not.toEqual(parsed.data.summary);
  });
});

describe("FakeCandidApi", () => {
  it("serves the Agile Six summary with no network", async () => {
    const fetchSpy = vi.fn(() => {
      throw new Error("network is off");
    });
    vi.stubGlobal("fetch", fetchSpy);

    const summary = await new FakeCandidApi().read(AGILE_SIX_EIN);

    expect(summary).toEqual(CandidEnvelopeSchema.parse(AGILE_SIX_CANDID_RECORD).data.summary);
    expect(CandidSummarySchema.safeParse(summary).success).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("describes the same organization as CANDID_SEED", async () => {
    const summary = await new FakeCandidApi().read(AGILE_SIX_EIN);

    expect({
      organization_name: summary?.organization_name,
      mission: summary?.mission,
      contact_email: summary?.contact_email,
      subsection_code: summary?.subsection_code,
    }).toEqual({
      organization_name: CANDID_SEED.name,
      mission: CANDID_SEED.mission,
      contact_email: CANDID_SEED.emails?.primary,
      subsection_code: "03",
    });
  });

  it("lists a Preferred phone and a Main Address in the USA", async () => {
    const summary = await new FakeCandidApi().read(AGILE_SIX_EIN);
    const phone = summary?.telephone_numbers?.find((t) => t.telephone_type === "Preferred");
    const address = summary?.addresses?.find((a) => a.address_type === "Main Address");

    expect(phone?.telephone_number).toBe(CANDID_SEED.phones?.primary.number);
    expect(address?.country).toBe("USA");
  });

  it("answers undefined for an EIN it does not hold", async () => {
    expect(await new FakeCandidApi().read("987654321")).toBeUndefined();
  });

  it("returns a copy, so a caller cannot change what the next read sees", async () => {
    const api = new FakeCandidApi();
    const first = await api.read(AGILE_SIX_EIN);
    if (first) first.organization_name = "CHANGED";
    const second = await api.read(AGILE_SIX_EIN);

    expect(second).toBeDefined();
    expect(second?.organization_name).not.toBe("CHANGED");
    expect(second).not.toBe(first);
  });
});
