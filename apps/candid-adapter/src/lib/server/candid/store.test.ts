import { AGILE_SIX_EIN, CANDID_ORG_ID, CANDID_SEED } from "@cg-link/seed";
import { describe, expect, it } from "vitest";
import { listOrgs, readOrg, scopedStore, StoreError } from "@cg-link/org-sync/server";
import { type CandidApi, CandidApiError, CandidHttpApi } from "./api.js";
import { FakeCandidApi } from "./fixture.js";
import { candidOrgId } from "./mapping.js";
import type { CandidSummary } from "./records.js";
import { CandidOrgStore, cacheSecondsFrom, DEFAULT_CACHE_SECONDS } from "./store.js";

/** Wraps a `CandidApi` to record the EINs it was asked about. */
function trackCalls(inner: CandidApi): { api: CandidApi; calls: string[] } {
  const calls: string[] = [];
  const api: CandidApi = {
    read: async (ein) => {
      calls.push(ein);
      return inner.read(ein);
    },
  };

  return { api, calls };
}

/** An api that fails every read the way Candid does when it refuses or is down. */
function failingApi(error: Error): CandidApi {
  return {
    read: async (): Promise<CandidSummary | undefined> => {
      throw error;
    },
  };
}

const START = 1_000_000;

describe("CandidOrgStore", () => {
  describe("list", () => {
    it("returns the mapped organization for each allowlisted EIN", async () => {
      const store = new CandidOrgStore({ api: new FakeCandidApi(), allowlist: [AGILE_SIX_EIN] });

      expect(await store.list()).toEqual([CANDID_SEED]);
    });

    it("returns an empty list, without asking Candid, when the allowlist is empty", async () => {
      const { api, calls } = trackCalls(new FakeCandidApi());
      const store = new CandidOrgStore({ api, allowlist: [] });

      expect(await store.list()).toEqual([]);
      expect(calls).toEqual([]);
    });

    it("skips an allowlisted EIN Candid holds no record for, and names it through onProblem", async () => {
      const missing = "987654321";
      const problems: string[] = [];
      const store = new CandidOrgStore({
        api: new FakeCandidApi(),
        allowlist: [AGILE_SIX_EIN, missing],
        onProblem: (problem) => problems.push(problem),
      });

      const result = await store.list();

      expect(result).toEqual([CANDID_SEED]);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain(missing);
    });

    it.each([401, 403, 429, 503] as const)(
      "rejects as a StoreError carrying the status when Candid answers %i",
      async (status) => {
        const error = new CandidApiError(`Candid answered ${status}.`, { status });
        const store = new CandidOrgStore({ api: failingApi(error), allowlist: [AGILE_SIX_EIN] });

        await expect(store.list()).rejects.toBeInstanceOf(StoreError);
        await expect(store.list()).rejects.toMatchObject({ status, message: error.message });
      },
    );

    it("rethrows an error that is not a CandidApiError as itself", async () => {
      const error = new TypeError("a bug, not an outage");
      const store = new CandidOrgStore({ api: failingApi(error), allowlist: [AGILE_SIX_EIN] });

      await expect(store.list()).rejects.toBe(error);
    });
  });

  describe("read", () => {
    it("maps an allowlisted id to the organization Candid describes", async () => {
      const store = new CandidOrgStore({ api: new FakeCandidApi(), allowlist: [AGILE_SIX_EIN] });

      expect(await store.read(CANDID_ORG_ID)).toEqual(CANDID_SEED);
    });

    it("resolves undefined for an id candidOrgId did not build, without asking Candid", async () => {
      const { api, calls } = trackCalls(new FakeCandidApi());
      const store = new CandidOrgStore({ api, allowlist: [AGILE_SIX_EIN] });

      const result = await store.read("0b6f4e0c-3f1d-4c55-9d0a-8a1f5e6b7c90");

      expect(result).toBeUndefined();
      expect(calls).toEqual([]);
    });

    it("resolves undefined for an EIN outside the allowlist, without asking Candid", async () => {
      const { api, calls } = trackCalls(new FakeCandidApi());
      const store = new CandidOrgStore({ api, allowlist: [AGILE_SIX_EIN] });

      const result = await store.read(candidOrgId("987654321"));

      expect(result).toBeUndefined();
      expect(calls).toEqual([]);
    });

    it("resolves undefined for an allowlisted EIN Candid holds no record for", async () => {
      const missing = "987654321";
      const store = new CandidOrgStore({ api: new FakeCandidApi(), allowlist: [missing] });

      expect(await store.read(candidOrgId(missing))).toBeUndefined();
    });

    it.each([401, 403, 429, 503] as const)(
      "rejects as a StoreError carrying the status when Candid answers %i",
      async (status) => {
        const error = new CandidApiError(`Candid answered ${status}.`, { status });
        const store = new CandidOrgStore({ api: failingApi(error), allowlist: [AGILE_SIX_EIN] });

        await expect(store.read(CANDID_ORG_ID)).rejects.toBeInstanceOf(StoreError);
        await expect(store.read(CANDID_ORG_ID)).rejects.toMatchObject({
          status,
          message: error.message,
        });
      },
    );

    it("rethrows an error that is not a CandidApiError as itself", async () => {
      const error = new TypeError("a bug, not an outage");
      const store = new CandidOrgStore({ api: failingApi(error), allowlist: [AGILE_SIX_EIN] });

      await expect(store.read(CANDID_ORG_ID)).rejects.toBe(error);
    });
  });

  describe("write", () => {
    it("refuses with a 405 StoreError and sends nothing to Candid", async () => {
      const { api, calls } = trackCalls(new FakeCandidApi());
      const store = new CandidOrgStore({ api, allowlist: [AGILE_SIX_EIN] });

      await expect(store.write(CANDID_SEED)).rejects.toBeInstanceOf(StoreError);
      await expect(store.write(CANDID_SEED)).rejects.toMatchObject({ status: 405 });
      expect(calls).toEqual([]);
    });
  });

  describe("caching", () => {
    it("calls Candid once for two reads of the same EIN within the TTL", async () => {
      const { api, calls } = trackCalls(new FakeCandidApi());
      let now = START;
      const store = new CandidOrgStore({
        api,
        allowlist: [AGILE_SIX_EIN],
        cacheSeconds: 600,
        now: () => now,
      });

      await store.read(CANDID_ORG_ID);
      now = START + 599_999;
      await store.read(CANDID_ORG_ID);

      expect(calls).toEqual([AGILE_SIX_EIN]);
    });

    it("calls Candid again once the TTL has passed", async () => {
      const { api, calls } = trackCalls(new FakeCandidApi());
      let now = START;
      const store = new CandidOrgStore({
        api,
        allowlist: [AGILE_SIX_EIN],
        cacheSeconds: 600,
        now: () => now,
      });

      await store.read(CANDID_ORG_ID);
      now = START + 600_000;
      await store.read(CANDID_ORG_ID);

      expect(calls).toEqual([AGILE_SIX_EIN, AGILE_SIX_EIN]);
    });

    it("keeps a read for 600 seconds when no cacheSeconds is given", async () => {
      const { api, calls } = trackCalls(new FakeCandidApi());
      let now = START;
      const store = new CandidOrgStore({ api, allowlist: [AGILE_SIX_EIN], now: () => now });

      await store.read(CANDID_ORG_ID);
      now = START + 599_999;
      await store.read(CANDID_ORG_ID);
      now = START + 600_000;
      await store.read(CANDID_ORG_ID);

      expect(calls).toHaveLength(2);
    });

    it("calls Candid on every read when cacheSeconds is 0", async () => {
      const { api, calls } = trackCalls(new FakeCandidApi());
      const store = new CandidOrgStore({
        api,
        allowlist: [AGILE_SIX_EIN],
        cacheSeconds: 0,
        now: () => START,
      });

      await store.read(CANDID_ORG_ID);
      await store.read(CANDID_ORG_ID);

      expect(calls).toHaveLength(2);
    });

    it("caches an EIN Candid holds nothing for as no record", async () => {
      const missing = "987654321";
      const { api, calls } = trackCalls(new FakeCandidApi());
      const store = new CandidOrgStore({ api, allowlist: [missing], now: () => START });

      expect(await store.read(candidOrgId(missing))).toBeUndefined();
      expect(await store.read(candidOrgId(missing))).toBeUndefined();
      expect(calls).toEqual([missing]);
    });

    it("serves a read from what list just fetched", async () => {
      const { api, calls } = trackCalls(new FakeCandidApi());
      const store = new CandidOrgStore({ api, allowlist: [AGILE_SIX_EIN], now: () => START });

      await store.list();
      await store.read(CANDID_ORG_ID);

      expect(calls).toEqual([AGILE_SIX_EIN]);
    });

    it("hands out copies, so changing a returned org does not change the next read", async () => {
      const store = new CandidOrgStore({
        api: new FakeCandidApi(),
        allowlist: [AGILE_SIX_EIN],
        now: () => START,
      });

      const first = await store.read(CANDID_ORG_ID);

      if (first) first.name = "Changed";
      if (first?.addresses) first.addresses.primary.city = "Changed";

      expect(await store.read(CANDID_ORG_ID)).toEqual(CANDID_SEED);
    });

    it("does not cache a failure", async () => {
      const calls: string[] = [];
      const api: CandidApi = {
        read: async (ein) => {
          calls.push(ein);
          throw new CandidApiError("Candid answered 503.", { status: 503 });
        },
      };
      const store = new CandidOrgStore({ api, allowlist: [AGILE_SIX_EIN], now: () => START });

      await expect(store.read(CANDID_ORG_ID)).rejects.toBeInstanceOf(StoreError);
      await expect(store.read(CANDID_ORG_ID)).rejects.toBeInstanceOf(StoreError);

      expect(calls).toHaveLength(2);
    });
  });

  describe("concurrent reads", () => {
    it("share one Candid request when they miss the cache together", async () => {
      const { api, calls } = trackCalls(new FakeCandidApi());
      const store = new CandidOrgStore({ api, allowlist: [AGILE_SIX_EIN], now: () => START });

      const [first, second] = await Promise.all([
        store.read(CANDID_ORG_ID),
        store.read(CANDID_ORG_ID),
      ]);

      expect(calls).toHaveLength(1);
      expect(first).toEqual(CANDID_SEED);
      expect(second).toEqual(CANDID_SEED);
    });

    it("share a failure, and the next read asks again", async () => {
      const calls: string[] = [];
      const api: CandidApi = {
        read: async (ein) => {
          calls.push(ein);
          throw new CandidApiError("Candid answered 503.", { status: 503 });
        },
      };
      const store = new CandidOrgStore({ api, allowlist: [AGILE_SIX_EIN], now: () => START });

      const results = await Promise.allSettled([
        store.read(CANDID_ORG_ID),
        store.read(CANDID_ORG_ID),
      ]);

      expect(results.map((result) => result.status)).toEqual(["rejected", "rejected"]);
      expect(calls).toHaveLength(1);

      await expect(store.read(CANDID_ORG_ID)).rejects.toBeInstanceOf(StoreError);
      expect(calls).toHaveLength(2);
    });
  });

  describe("scoped to a principal", () => {
    it("serves nothing when the principal's grant does not cover the org", async () => {
      const store = new CandidOrgStore({ api: new FakeCandidApi(), allowlist: [AGILE_SIX_EIN] });
      const scoped = scopedStore(store, { sub: "someone", orgs: [] });

      expect(await scoped.list()).toEqual([]);
      expect(await scoped.read(CANDID_ORG_ID)).toBeUndefined();
    });

    it("serves the org when the principal's grant names it", async () => {
      const store = new CandidOrgStore({ api: new FakeCandidApi(), allowlist: [AGILE_SIX_EIN] });
      const scoped = scopedStore(store, { sub: "someone", orgs: [CANDID_ORG_ID] });

      expect(await scoped.list()).toEqual([CANDID_SEED]);
      expect(await scoped.read(CANDID_ORG_ID)).toEqual(CANDID_SEED);
    });
  });

  describe("through the shared route handlers", () => {
    it("finds the mapped org by its EIN", async () => {
      const store = new CandidOrgStore({ api: new FakeCandidApi(), allowlist: [AGILE_SIX_EIN] });
      const url = new URL(`http://x/common-grants/orgs?registry=org:us:ein&id=${AGILE_SIX_EIN}`);

      const response = await listOrgs(url, { store, source: "candid" });
      const body = (await response.json()) as { items: unknown[] };

      expect(response.status).toBe(200);
      expect(body.items).toEqual([JSON.parse(JSON.stringify(CANDID_SEED))]);
    });

    it("reads the mapped org by id", async () => {
      const store = new CandidOrgStore({ api: new FakeCandidApi(), allowlist: [AGILE_SIX_EIN] });

      const response = await readOrg(CANDID_ORG_ID, { store, source: "candid" });
      const body = (await response.json()) as { data: unknown };

      expect(response.status).toBe(200);
      expect(body.data).toEqual(JSON.parse(JSON.stringify(CANDID_SEED)));
    });

    it("answers an error status naming the subscription key when Candid answers 401", async () => {
      const api = new CandidHttpApi({
        origin: "https://candid.example",
        key: "secret",
        fetch: async () => new Response("{}", { status: 401 }),
      });
      const store = new CandidOrgStore({ api, allowlist: [AGILE_SIX_EIN] });
      const url = new URL("http://x/common-grants/orgs");

      const response = await listOrgs(url, { store, source: "candid" });

      expect(response.status).toBe(502);
      expect(((await response.json()) as { message: string }).message).toContain(
        "subscription key",
      );
    });
  });
});

describe("cacheSecondsFrom", () => {
  it.each([
    ["600", 600],
    ["0", 0],
    ["30", 30],
    [" 45 ", 45],
  ] as const)("reads %j as %d seconds", (value, seconds) => {
    expect(cacheSecondsFrom(value)).toBe(seconds);
  });

  it.each([undefined, "", "  ", "abc", "-5", "Infinity", "1e3", "0x10", "12.5"] as const)(
    "falls back to the default for %j",
    (value) => {
      expect(cacheSecondsFrom(value)).toBe(DEFAULT_CACHE_SECONDS);
    },
  );

  it("defaults to ten minutes", () => {
    expect(DEFAULT_CACHE_SECONDS).toBe(600);
  });
});
