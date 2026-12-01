import { AGILE_SIX_EIN, FLUXX_ORG_ID, FLUXX_SEED } from "@cg-link/seed";
import { describe, expect, it } from "vitest";
import { listOrgs, readOrg, scopedStore, StoreError } from "@cg-link/org-sync/server";
import { type FluxxApi, FluxxApiError } from "./api.js";
import { FakeFluxxApi } from "./fixture.js";
import { fluxxOrgId } from "./mapping.js";
import type { FluxxRecord } from "./records.js";
import { FluxxOrgStore } from "./store.js";

/** Wraps a `FluxxApi` to record the EINs it was asked about. */
function trackCalls(inner: FluxxApi): { api: FluxxApi; calls: string[] } {
  const calls: string[] = [];
  const api: FluxxApi = {
    read: async (ein) => {
      calls.push(ein);
      return inner.read(ein);
    },
  };

  return { api, calls };
}

/** An api that fails every read the way Fluxx does when it is down or rate limiting. */
function failingApi(error: Error): FluxxApi {
  return {
    read: async (): Promise<FluxxRecord | undefined> => {
      throw error;
    },
  };
}

describe("FluxxOrgStore", () => {
  describe("list", () => {
    it("returns the mapped organization for each allowlisted EIN", async () => {
      const store = new FluxxOrgStore({ api: new FakeFluxxApi(), allowlist: [AGILE_SIX_EIN] });

      expect(await store.list()).toEqual([FLUXX_SEED]);
    });

    it("returns an empty list, without asking Fluxx, when the allowlist is empty", async () => {
      const { api, calls } = trackCalls(new FakeFluxxApi());
      const store = new FluxxOrgStore({ api, allowlist: [] });

      expect(await store.list()).toEqual([]);
      expect(calls).toEqual([]);
    });

    it("skips an allowlisted EIN Fluxx holds no record for, and names it through onProblem", async () => {
      const missing = "987654321";
      const problems: string[] = [];
      const store = new FluxxOrgStore({
        api: new FakeFluxxApi(),
        allowlist: [AGILE_SIX_EIN, missing],
        onProblem: (problem) => problems.push(problem),
      });

      const result = await store.list();

      expect(result).toEqual([FLUXX_SEED]);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain(missing);
    });

    it.each([
      ["rate limited", 429],
      ["unavailable", 503],
    ] as const)(
      "rejects as a StoreError carrying the status when Fluxx is %s",
      async (_, status) => {
        const error = new FluxxApiError(`Fluxx answered ${status}.`, { status });
        const store = new FluxxOrgStore({ api: failingApi(error), allowlist: [AGILE_SIX_EIN] });

        await expect(store.list()).rejects.toBeInstanceOf(StoreError);
        await expect(store.list()).rejects.toMatchObject({ status, message: error.message });
      },
    );

    it("rethrows an error that is not a FluxxApiError as itself", async () => {
      const error = new TypeError("a bug, not an outage");
      const store = new FluxxOrgStore({ api: failingApi(error), allowlist: [AGILE_SIX_EIN] });

      await expect(store.list()).rejects.toBe(error);
    });
  });

  describe("read", () => {
    it("maps an allowlisted id to the organization Fluxx describes", async () => {
      const store = new FluxxOrgStore({ api: new FakeFluxxApi(), allowlist: [AGILE_SIX_EIN] });

      expect(await store.read(FLUXX_ORG_ID)).toEqual(FLUXX_SEED);
    });

    it("resolves undefined for an id fluxxOrgId did not build, without asking Fluxx", async () => {
      const { api, calls } = trackCalls(new FakeFluxxApi());
      const store = new FluxxOrgStore({ api, allowlist: [AGILE_SIX_EIN] });

      const result = await store.read("0b6f4e0c-3f1d-4c55-9d0a-8a1f5e6b7c90");

      expect(result).toBeUndefined();
      expect(calls).toEqual([]);
    });

    it("resolves undefined for an EIN outside the allowlist, without asking Fluxx", async () => {
      const { api, calls } = trackCalls(new FakeFluxxApi());
      const store = new FluxxOrgStore({ api, allowlist: [AGILE_SIX_EIN] });

      const result = await store.read(fluxxOrgId("987654321"));

      expect(result).toBeUndefined();
      expect(calls).toEqual([]);
    });

    it("resolves undefined for an allowlisted EIN Fluxx holds no record for", async () => {
      const missing = "987654321";
      const store = new FluxxOrgStore({ api: new FakeFluxxApi(), allowlist: [missing] });

      expect(await store.read(fluxxOrgId(missing))).toBeUndefined();
    });

    it.each([
      ["rate limited", 429],
      ["unavailable", 503],
    ] as const)(
      "rejects as a StoreError carrying the status when Fluxx is %s",
      async (_, status) => {
        const error = new FluxxApiError(`Fluxx answered ${status}.`, { status });
        const store = new FluxxOrgStore({ api: failingApi(error), allowlist: [AGILE_SIX_EIN] });

        await expect(store.read(FLUXX_ORG_ID)).rejects.toBeInstanceOf(StoreError);
        await expect(store.read(FLUXX_ORG_ID)).rejects.toMatchObject({
          status,
          message: error.message,
        });
      },
    );

    it("rethrows an error that is not a FluxxApiError as itself", async () => {
      const error = new TypeError("a bug, not an outage");
      const store = new FluxxOrgStore({ api: failingApi(error), allowlist: [AGILE_SIX_EIN] });

      await expect(store.read(FLUXX_ORG_ID)).rejects.toBe(error);
    });
  });

  describe("write", () => {
    it("refuses with a 405 StoreError and sends nothing to Fluxx", async () => {
      const { api, calls } = trackCalls(new FakeFluxxApi());
      const store = new FluxxOrgStore({ api, allowlist: [AGILE_SIX_EIN] });

      await expect(store.write(FLUXX_SEED)).rejects.toBeInstanceOf(StoreError);
      await expect(store.write(FLUXX_SEED)).rejects.toMatchObject({ status: 405 });
      expect(calls).toEqual([]);
    });
  });

  describe("scoped to a principal", () => {
    it("serves nothing when the principal's grant does not cover the org", async () => {
      const store = new FluxxOrgStore({ api: new FakeFluxxApi(), allowlist: [AGILE_SIX_EIN] });
      const scoped = scopedStore(store, { sub: "someone", orgs: [] });

      expect(await scoped.list()).toEqual([]);
      expect(await scoped.read(FLUXX_ORG_ID)).toBeUndefined();
    });

    it("serves the org when the principal's grant names it", async () => {
      const store = new FluxxOrgStore({ api: new FakeFluxxApi(), allowlist: [AGILE_SIX_EIN] });
      const scoped = scopedStore(store, { sub: "someone", orgs: [FLUXX_ORG_ID] });

      expect(await scoped.list()).toEqual([FLUXX_SEED]);
      expect(await scoped.read(FLUXX_ORG_ID)).toEqual(FLUXX_SEED);
    });
  });

  describe("through the shared route handlers", () => {
    it("finds the mapped org by its EIN", async () => {
      const store = new FluxxOrgStore({ api: new FakeFluxxApi(), allowlist: [AGILE_SIX_EIN] });
      const url = new URL(`http://x/common-grants/orgs?registry=org:us:ein&id=${AGILE_SIX_EIN}`);

      const response = await listOrgs(url, { store, source: "fluxx" });
      const body = (await response.json()) as { items: unknown[] };

      expect(response.status).toBe(200);
      expect(body.items).toEqual([JSON.parse(JSON.stringify(FLUXX_SEED))]);
    });

    it("reads the mapped org by id", async () => {
      const store = new FluxxOrgStore({ api: new FakeFluxxApi(), allowlist: [AGILE_SIX_EIN] });

      const response = await readOrg(FLUXX_ORG_ID, { store, source: "fluxx" });
      const body = (await response.json()) as { data: unknown };

      expect(response.status).toBe(200);
      expect(body.data).toEqual(JSON.parse(JSON.stringify(FLUXX_SEED)));
    });

    it("answers an error status rather than an empty list when Fluxx rate limits", async () => {
      const error = new FluxxApiError("Fluxx is rate limiting this adapter.", { status: 429 });
      const store = new FluxxOrgStore({ api: failingApi(error), allowlist: [AGILE_SIX_EIN] });
      const url = new URL("http://x/common-grants/orgs");

      const response = await listOrgs(url, { store, source: "fluxx" });

      expect(response.status).toBe(502);
      expect(((await response.json()) as { message: string }).message).toBe(error.message);
    });
  });
});
