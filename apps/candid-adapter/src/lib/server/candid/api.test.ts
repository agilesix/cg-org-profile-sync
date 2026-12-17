import { describe, expect, it } from "vitest";
import { CandidApiError, CandidHttpApi } from "./api.js";

const ORIGIN = "https://api.candid.example.com";
const KEY = "sk-test-SECRET-123";
const EIN = "271067272";

/** A summary as Premier v4 answers it, carrying keys the adapter never maps. */
const SUMMARY = {
  ein: "27-1067272",
  organization_name: "Code for America Labs",
  website_url: "codeforamerica.org",
  mission: "Build a government that works for everyone.",
  year_founded: "2009",
  logo_url: "https://cdn.candid.example.com/logo.png",
  organization_id: 7701234,
};

/** The wire envelope Premier v4 wraps every profile in. */
function envelope(summary: unknown): unknown {
  return {
    code: 200,
    message: "Request was processed successfully!",
    took: 12,
    errors: [],
    data: { summary, programs: {}, financials: {} },
  };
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
function failingFetch(error: Error): { fetch: typeof globalThis.fetch; calls: Request[] } {
  const calls: Request[] = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    calls.push(new Request(input, init));
    throw error;
  };

  return { fetch, calls };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** Candid's refusal body; `code` is a string on the wire but may be a number. */
function errorBody(status: number, message: string, code?: string | number): Response {
  return jsonResponse(status, { code: code ?? String(status), message });
}

/** Run `read` and hand back whatever it threw, failing if it resolved. */
async function readError(api: CandidHttpApi, ein: string = EIN): Promise<CandidApiError> {
  try {
    await api.read(ein);
  } catch (error) {
    expect(error).toBeInstanceOf(CandidApiError);
    return error as CandidApiError;
  }
  return expect.unreachable("api.read should have thrown");
}

/** Everything of an error a log line or a response could print. */
function everythingPrintable(error: CandidApiError): string[] {
  return [error.message, String(error.cause), JSON.stringify(error.cause) ?? ""];
}

describe("read", () => {
  it("sends a GET to /premier/v4/{hyphenated ein} with the Subscription-Key header and no key in the query, and resolves data.summary", async () => {
    const { fetch, calls } = stubFetch(jsonResponse(200, envelope(SUMMARY)));
    const api = new CandidHttpApi({ origin: ORIGIN, key: `  ${KEY}\n`, fetch });

    const summary = await api.read(EIN);

    expect(calls).toHaveLength(1);
    const request = calls[0];
    expect(request?.method).toBe("GET");
    expect(request?.url).toBe(`${ORIGIN}/premier/v4/27-1067272`);
    expect(request?.headers.get("subscription-key")).toBe(KEY);
    expect(new URL(request?.url ?? "").search).toBe("");
    expect(summary?.organization_name).toBe("Code for America Labs");
    expect(summary?.website_url).toBe("codeforamerica.org");
    expect(Object.keys(summary as Record<string, unknown>)).not.toContain("organization_id");
  });

  it.each(["27-1067272", "27106727", "not-an-ein"])(
    "resolves undefined for %s without asking Candid, since it is not nine digits",
    async (ein) => {
      const { fetch, calls } = stubFetch(jsonResponse(200, envelope(SUMMARY)));
      const api = new CandidHttpApi({ origin: ORIGIN, key: KEY, fetch });

      await expect(api.read(ein)).resolves.toBeUndefined();
      expect(calls).toHaveLength(0);
    },
  );

  it("hyphenates an EIN with a leading zero", async () => {
    const { fetch, calls } = stubFetch(
      jsonResponse(200, envelope({ ...SUMMARY, ein: "01-2345678" })),
    );
    const api = new CandidHttpApi({ origin: ORIGIN, key: KEY, fetch });

    const summary = await api.read("012345678");

    expect(calls[0]?.url).toBe(`${ORIGIN}/premier/v4/01-2345678`);
    expect(summary?.ein).toBe("01-2345678");
  });

  it("resolves undefined for a 404, the shape Candid answers an EIN it holds no profile for", async () => {
    const { fetch } = stubFetch(errorBody(404, "Organization not found"));
    const api = new CandidHttpApi({ origin: ORIGIN, key: KEY, fetch });

    const summary = await api.read(EIN);

    expect(summary).toBeUndefined();
  });

  it("resolves undefined when the summary's ein, hyphens stripped, differs from the one requested", async () => {
    const { fetch } = stubFetch(jsonResponse(200, envelope({ ...SUMMARY, ein: "99-9999999" })));
    const api = new CandidHttpApi({ origin: ORIGIN, key: KEY, fetch });

    const summary = await api.read(EIN);

    expect(summary).toBeUndefined();
  });

  it("throws a CandidApiError, not undefined, when a 200 has no data.summary", async () => {
    const { fetch } = stubFetch(jsonResponse(200, envelope(undefined)));
    const api = new CandidHttpApi({ origin: ORIGIN, key: KEY, fetch });

    const error = await readError(api);

    expect(error.status).toBe(200);
  });

  it.each([401, 403] as const)(
    "throws a CandidApiError naming the subscription key, not a missing organization, on a %s",
    async (status) => {
      const { fetch } = stubFetch(errorBody(status, "Organization not found"));
      const api = new CandidHttpApi({ origin: ORIGIN, key: KEY, fetch });

      const error = await readError(api);

      expect(error.status).toBe(status);
      expect(error.message).toMatch(/subscription key/i);
      expect(error.message).toMatch(/refused|rejected/i);
      expect(error.message).not.toMatch(/no organization|organization (was )?not found/i);
      expect(error.message).not.toContain("Organization not found");
    },
  );

  it("includes Candid's message on a 429", async () => {
    const { fetch } = stubFetch(errorBody(429, "Rate limit is exceeded. Try again later."));
    const api = new CandidHttpApi({ origin: ORIGIN, key: KEY, fetch });

    const error = await readError(api);

    expect(error.status).toBe(429);
    expect(error.message).toContain("Rate limit is exceeded. Try again later.");
  });

  it.each([
    ["500 with a string code", 500, "500"],
    ["503 with a numeric code", 503, 503],
  ] as const)("includes Candid's message on a %s", async (_label, status, code) => {
    const { fetch } = stubFetch(errorBody(status, "Upstream failure", code));
    const api = new CandidHttpApi({ origin: ORIGIN, key: KEY, fetch });

    const error = await readError(api);

    expect(error.status).toBe(status);
    expect(error.message).toContain("Upstream failure");
  });
});

describe("read failures never leak the subscription key", () => {
  const refusals = [
    ["401", () => errorBody(401, `Access denied due to invalid subscription key ${KEY}`)],
    ["403", () => errorBody(403, `Out of call volume quota for ${KEY}`)],
    ["429", () => errorBody(429, "Rate limit is exceeded. Try again later.")],
    ["500", () => errorBody(500, "Upstream failure")],
    ["a malformed 200", () => jsonResponse(200, envelope(undefined))],
    ["a 200 that is not JSON", () => new Response("<html>gateway</html>", { status: 200 })],
  ] as const;

  it.each(refusals)("on %s", async (_label, respond) => {
    const { fetch, calls } = stubFetch(respond());
    const api = new CandidHttpApi({ origin: ORIGIN, key: KEY, fetch });

    const error = await readError(api);

    expect(calls).toHaveLength(1);
    expect(error.status).toBeDefined();
    for (const printable of everythingPrintable(error)) {
      expect(printable).not.toContain(KEY);
    }
  });

  it("when fetch rejects with an error that echoes the request URL and headers", async () => {
    const leaky = new TypeError(
      `fetch failed: GET ${ORIGIN}/premier/v4/27-1067272?key=${KEY} headers {"Subscription-Key":"${KEY}"}`,
    );
    const { fetch, calls } = failingFetch(leaky);
    const api = new CandidHttpApi({ origin: ORIGIN, key: KEY, fetch });

    const error = await readError(api);

    expect(calls).toHaveLength(1);
    expect(error.status).toBeUndefined();
    expect(error.cause).not.toBe(leaky);
    for (const printable of everythingPrintable(error)) {
      expect(printable).not.toContain(KEY);
    }
  });
});
