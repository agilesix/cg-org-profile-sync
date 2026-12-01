import { describe, expect, it } from "vitest";
import { FluxxApiError, FluxxHttpApi } from "./api.js";

const ORIGIN = "https://open.fluxx.example.com";
const EIN = "271067272";

/** A nonprofit as `/organizations/{ein}` answers it, carrying keys the adapter never maps. */
const NPO_RECORD = {
  id: "us_ein.271067272.HGMGW34JDJF8",
  ein: EIN,
  fluxxId: "fluxx:us.ein.271067272",
  name: "Code for America Labs",
  type: "us_npo",
  nonprofitClass: "501c3",
  nteeCode: "W20",
  isFunder: true,
  totalAssets: { amount: "71952421.00", currency: "USD" },
  location: {
    street: "2323 BROADWAY",
    city: "OAKLAND",
    state: "CA",
    postalCode: "94612",
    country: "US",
  },
  website: "https://www.codeforamerica.org",
  irsStatus: "active_all_sources",
  asOf: "2026-12-01T08:32:04.726Z",
  sources: [{ name: "irs_eo_bmf" }],
  description: "Build a government that works for everyone.",
  foundedYear: 2009,
  rulingYear: 2010,
  missionAsFiled: { text: "BUILD A GOVERNMENT THAT WORKS", taxYear: 2025 },
  fiscalYearEndMonth: 12,
  latestFinancial: { revenue: 1 },
  disclaimer: "Not legal advice.",
};

/** A private foundation: no nonprofitClass, missionAsFiled, foundedYear or description. */
const PF_RECORD = {
  id: "us_ein.987654321.PFPFPFPFPFPF",
  ein: "987654321",
  fluxxId: "fluxx:us.ein.987654321",
  name: "Example Family Foundation",
  type: "us_pf",
  location: {
    street: "1 MAIN ST",
    city: "BOSTON",
    state: "MA",
    postalCode: "02110",
    country: "US",
  },
  isFunder: true,
  asOf: "2026-12-01T08:32:04.726Z",
};

/** The wire envelope Fluxx wraps every record in. */
function envelope(data: unknown): unknown {
  return { status: 200, message: "Success", data };
}

/** A `fetch` stub that returns a canned `Response` and records the `Request`s it saw. */
function stubFetch(response: Response): { fetch: typeof globalThis.fetch; calls: Request[] } {
  const calls: Request[] = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    calls.push(new Request(input, init));
    return response;
  };

  return { fetch, calls };
}

/** A `fetch` stub that rejects, simulating a network failure rather than a response. */
function failingFetch(error: Error): { fetch: typeof globalThis.fetch } {
  const fetch: typeof globalThis.fetch = async () => {
    throw error;
  };

  return { fetch };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** Fluxx's refusal envelope. */
function errorEnvelope(status: number, message: string): Response {
  return jsonResponse(status, { status, message, errors: [] });
}

describe("read", () => {
  it("sends a GET to /organizations/{ein} with no Authorization header, and resolves the parsed record", async () => {
    const { fetch, calls } = stubFetch(jsonResponse(200, envelope(NPO_RECORD)));
    const api = new FluxxHttpApi({ origin: ORIGIN, fetch });

    const record = await api.read(EIN);

    expect(calls).toHaveLength(1);
    const request = calls[0];
    expect(request?.method).toBe("GET");
    expect(request?.url).toBe(`${ORIGIN}/organizations/${EIN}`);
    expect(request?.headers.get("authorization")).toBeNull();
    expect(record?.website).toBe("https://www.codeforamerica.org");
    expect(record?.location?.street).toBe("2323 BROADWAY");
  });

  it("tolerates a trailing slash on the origin", async () => {
    const { fetch, calls } = stubFetch(jsonResponse(200, envelope(NPO_RECORD)));
    const api = new FluxxHttpApi({ origin: `${ORIGIN}/`, fetch });

    await api.read(EIN);

    expect(calls[0]?.url).toBe(`${ORIGIN}/organizations/${EIN}`);
  });

  it("unwraps the envelope and strips keys the adapter does not map", async () => {
    const { fetch } = stubFetch(jsonResponse(200, envelope(NPO_RECORD)));
    const api = new FluxxHttpApi({ origin: ORIGIN, fetch });

    const record = await api.read(EIN);

    expect(record?.name).toBe("Code for America Labs");
    const keys = Object.keys(record as Record<string, unknown>);
    expect(keys).not.toContain("data");
    expect(keys).not.toContain("latestFinancial");
    expect(keys).not.toContain("totalAssets");
    expect(keys).not.toContain("sources");
    expect(keys).not.toContain("disclaimer");
  });

  it("keeps an EIN with a leading zero as a string end to end", async () => {
    const { fetch, calls } = stubFetch(
      jsonResponse(200, envelope({ ...NPO_RECORD, ein: "012345678" })),
    );
    const api = new FluxxHttpApi({ origin: ORIGIN, fetch });

    const record = await api.read("012345678");

    expect(calls[0]?.url).toBe(`${ORIGIN}/organizations/012345678`);
    expect(record?.ein).toBe("012345678");
  });

  it("resolves undefined for a 404, the shape Fluxx answers an EIN it has no record of", async () => {
    const { fetch } = stubFetch(errorEnvelope(404, "No organization for EIN 260544589"));
    const api = new FluxxHttpApi({ origin: ORIGIN, fetch });

    const record = await api.read("260544589");

    expect(record).toBeUndefined();
  });

  it("resolves undefined when the record's ein differs from the one requested", async () => {
    const { fetch } = stubFetch(jsonResponse(200, envelope({ ...NPO_RECORD, ein: "999999999" })));
    const api = new FluxxHttpApi({ origin: ORIGIN, fetch });

    const record = await api.read(EIN);

    expect(record).toBeUndefined();
  });

  it("resolves undefined when the record is not a nonprofit type", async () => {
    const accountingFirm = {
      id: "us_ein.123456789.ACCTACCTACCT",
      ein: "123456789",
      fluxxId: "fluxx:us.ein.123456789",
      name: "Example Accounting LLP",
      type: "us_accounting_firm",
      location: { street: "1 MAIN ST", city: "BOSTON", state: "MA" },
      description: "An accounting firm.",
      isFunder: false,
      asOf: "2026-12-01T08:32:04.726Z",
      disclaimer: "Not legal advice.",
      sources: [],
    };
    const { fetch } = stubFetch(jsonResponse(200, envelope(accountingFirm)));
    const api = new FluxxHttpApi({ origin: ORIGIN, fetch });

    const record = await api.read("123456789");

    expect(record).toBeUndefined();
  });

  it("resolves a private foundation record, which is a nonprofit too", async () => {
    const { fetch } = stubFetch(jsonResponse(200, envelope(PF_RECORD)));
    const api = new FluxxHttpApi({ origin: ORIGIN, fetch });

    const record = await api.read("987654321");

    expect(record?.type).toBe("us_pf");
    expect(record?.name).toBe("Example Family Foundation");
  });

  it("accepts a record that lacks the optional keys", async () => {
    const { fetch } = stubFetch(jsonResponse(200, envelope(PF_RECORD)));
    const api = new FluxxHttpApi({ origin: ORIGIN, fetch });

    const record = await api.read("987654321");

    expect(record?.website).toBeUndefined();
    expect(record?.nonprofitClass).toBeUndefined();
    expect(record?.missionAsFiled).toBeUndefined();
    expect(record?.foundedYear).toBeUndefined();
  });

  it("throws a FluxxApiError carrying the status on a 429", async () => {
    const { fetch } = stubFetch(errorEnvelope(429, "Too many requests"));
    const api = new FluxxHttpApi({ origin: ORIGIN, fetch });

    try {
      await api.read(EIN);
      expect.unreachable("api.read should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(FluxxApiError);
      expect((error as FluxxApiError).status).toBe(429);
    }
  });

  it("says how long to wait when a 429 carries Retry-After", async () => {
    const { fetch } = stubFetch(
      new Response(JSON.stringify({ status: 429, message: "Too many requests" }), {
        status: 429,
        headers: { "content-type": "application/json", "retry-after": "34" },
      }),
    );
    const api = new FluxxHttpApi({ origin: ORIGIN, fetch });

    await expect(api.read(EIN)).rejects.toThrow(/34 seconds/);
  });

  const serverErrors = [
    ["500", 500],
    ["503", 503],
  ] as const;

  it.each(serverErrors)(
    "throws a FluxxApiError carrying the status on a %s",
    async (_label, status) => {
      const { fetch } = stubFetch(errorEnvelope(status, "Upstream failure"));
      const api = new FluxxHttpApi({ origin: ORIGIN, fetch });

      try {
        await api.read(EIN);
        expect.unreachable("api.read should have thrown");
      } catch (error) {
        expect(error).toBeInstanceOf(FluxxApiError);
        expect((error as FluxxApiError).status).toBe(status);
      }
    },
  );

  it("throws a FluxxApiError with an undefined status when the transport itself rejects", async () => {
    const { fetch } = failingFetch(new TypeError("fetch failed"));
    const api = new FluxxHttpApi({ origin: ORIGIN, fetch });

    try {
      await api.read(EIN);
      expect.unreachable("api.read should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(FluxxApiError);
      expect((error as FluxxApiError).status).toBeUndefined();
    }
  });

  it("throws a FluxxApiError carrying the status when a 200 body is not JSON at all", async () => {
    const { fetch } = stubFetch(new Response("<html>gateway</html>", { status: 200 }));
    const api = new FluxxHttpApi({ origin: ORIGIN, fetch });

    try {
      await api.read(EIN);
      expect.unreachable("api.read should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(FluxxApiError);
      expect((error as FluxxApiError).status).toBe(200);
    }
  });

  it("throws a FluxxApiError when a 200 body is not a record the schema accepts", async () => {
    const withoutEin: Record<string, unknown> = { ...NPO_RECORD };
    delete withoutEin["ein"];

    const { fetch } = stubFetch(jsonResponse(200, envelope(withoutEin)));
    const api = new FluxxHttpApi({ origin: ORIGIN, fetch });

    await expect(api.read(EIN)).rejects.toBeInstanceOf(FluxxApiError);
  });
});
