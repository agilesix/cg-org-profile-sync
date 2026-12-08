/**
 * Fluxx behind the `OrgStore` interface the shared route handlers expect.
 *
 * Read-only. Fluxx republishes public registers, so `write` refuses rather
 * than pretending — and refuses without a request, since there is nothing on
 * Fluxx's side that could accept one.
 */

import type { Organization } from "@cg-link/org-sync/schemas";
import { StoreError, type OrgStore } from "@cg-link/org-sync/server";
import { FluxxApiError, type FluxxApi } from "./api.js";
import { einFromOrgId, toOrganization } from "./mapping.js";
import type { FluxxRecord } from "./records.js";

export interface FluxxOrgStoreOptions {
  api: FluxxApi;

  /**
   * The EINs this store serves, and the only ones it will ask Fluxx about.
   *
   * Named rather than discovered: Fluxx holds every registered nonprofit, and
   * every comparison costs one request per EIN under a rate limit, so the
   * store's universe is configuration, not a query.
   */
  allowlist: readonly string[];

  /** Where to report an organization that is configured but not there. */
  onProblem?: (problem: string) => void;
}

export class FluxxOrgStore implements OrgStore {
  readonly #api: FluxxApi;
  readonly #allowlist: readonly string[];
  readonly #allowed: ReadonlySet<string>;
  readonly #onProblem: (problem: string) => void;

  constructor(options: FluxxOrgStoreOptions) {
    this.#api = options.api;
    this.#allowlist = [...options.allowlist];
    this.#allowed = new Set(options.allowlist);
    this.#onProblem = options.onProblem ?? ((problem) => console.warn(problem));
  }

  /**
   * Every allowlisted organization, in the order they were configured.
   *
   * One read each. An EIN Fluxx holds no nonprofit for is skipped and named,
   * because that is a misconfiguration somebody can fix — but a Fluxx that is
   * down or rate limiting throws, so the route answers an error. An outage
   * must never reach the widget as an empty list: "we hold no record of you"
   * is a claim about the person's data, not about whether Fluxx answered.
   */
  async list(): Promise<Organization[]> {
    const orgs: Organization[] = [];

    for (const ein of this.#allowlist) {
      const record = await this.#read(ein);

      if (!record) {
        this.#onProblem(`Fluxx holds no nonprofit under EIN ${ein}, so it is not being served.`);
        continue;
      }

      orgs.push(toOrganization(record));
    }

    return orgs;
  }

  /**
   * One organization, or nothing.
   *
   * The id carries its EIN, so an id this store did not build, or one outside
   * the allowlist, answers `undefined` without a request — the same answer
   * `scopedStore` gives for an org outside a caller's grant.
   */
  async read(orgId: string): Promise<Organization | undefined> {
    const ein = einFromOrgId(orgId);

    if (!ein || !this.#allowed.has(ein)) {
      return undefined;
    }

    const record = await this.#read(ein);

    return record ? toOrganization(record) : undefined;
  }

  /** Always refused: Fluxx takes no writes. */
  async write(org: Organization): Promise<Organization | undefined> {
    throw new StoreError(`Fluxx Open Exchange is read-only, so ${org.id} was not written.`, {
      status: 405,
    });
  }

  /**
   * Read one record, reporting a vendor failure in the shared vocabulary.
   *
   * Every read goes through here so no path can let a `FluxxApiError` escape
   * as itself: outside this directory nothing knows what Fluxx is.
   */
  async #read(ein: string): Promise<FluxxRecord | undefined> {
    try {
      return await this.#api.read(ein);
    } catch (cause) {
      // The status and the sentence survive, so a rate limit reads as one.
      // Anything else is a bug in this adapter and surfaces as itself.
      if (cause instanceof FluxxApiError) {
        throw new StoreError(cause.message, { status: cause.status, cause });
      }

      throw cause;
    }
  }
}
