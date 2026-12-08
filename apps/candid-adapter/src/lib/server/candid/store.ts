/**
 * Candid behind the `OrgStore` interface the shared route handlers expect.
 *
 * Read-only. Candid's Premier API takes no writes, so `write` refuses rather
 * than pretending — and refuses without a request.
 *
 * Cached. Every live read spends a call from a free trial key (10 a minute,
 * 500 in all), and one widget flow reads the same EIN three or four times, so
 * a read is kept for `cacheSeconds` — an absence as well as a profile, so a
 * typo in the allowlist does not cost a call on every page load. A failure is
 * never kept: the next read should find out whether Candid is back.
 */

import type { Organization } from "@cg-link/org-sync/schemas";
import { StoreError, type OrgStore } from "@cg-link/org-sync/server";
import { CandidApiError, type CandidApi } from "./api.js";
import { einFromOrgId, toOrganization } from "./mapping.js";
import type { CandidSummary } from "./records.js";

/** How long a read is kept when nothing says otherwise. */
export const DEFAULT_CACHE_SECONDS = 600;

/**
 * A configured cache lifetime, such as `CANDID_CACHE_SECONDS`, in seconds.
 *
 * Whole seconds only. Anything else — blank, negative, a fraction, `1e3` —
 * falls back to the default rather than to no cache, since every uncached
 * live read spends one of the trial key's calls.
 */
export function cacheSecondsFrom(value: string | undefined): number {
  const digits = value?.trim();

  return digits && /^[0-9]+$/.test(digits) ? Number(digits) : DEFAULT_CACHE_SECONDS;
}

export interface CandidOrgStoreOptions {
  api: CandidApi;

  /**
   * The EINs this store serves, and the only ones it will ask Candid about.
   *
   * Named rather than discovered: every comparison costs one request per EIN
   * against a call quota, so the store's universe is configuration, not a
   * query.
   */
  allowlist: readonly string[];

  /** Where to report an organization that is configured but not there. */
  onProblem?: (problem: string) => void;

  /** How long a read is kept, in seconds. `0` keeps nothing. Default 600. */
  cacheSeconds?: number;

  /** The clock, in milliseconds. Injectable so tests can move time. */
  now?: () => number;
}

/** One kept read: a profile, or the fact that Candid holds none. */
interface Kept {
  summary: CandidSummary | undefined;
  expiresAt: number;
}

export class CandidOrgStore implements OrgStore {
  readonly #api: CandidApi;
  readonly #allowlist: readonly string[];
  readonly #allowed: ReadonlySet<string>;
  readonly #onProblem: (problem: string) => void;
  readonly #ttl: number;
  readonly #now: () => number;
  readonly #kept = new Map<string, Kept>();

  /** Reads Candid has been asked for and not yet answered, so a second asker waits on the first. */
  readonly #pending = new Map<string, Promise<CandidSummary | undefined>>();

  constructor(options: CandidOrgStoreOptions) {
    this.#api = options.api;
    this.#allowlist = [...options.allowlist];
    this.#allowed = new Set(options.allowlist);
    this.#onProblem = options.onProblem ?? ((problem) => console.warn(problem));
    this.#ttl = (options.cacheSeconds ?? DEFAULT_CACHE_SECONDS) * 1000;
    this.#now = options.now ?? Date.now;
  }

  /**
   * Every allowlisted organization, in the order they were configured.
   *
   * An EIN Candid holds no profile for is skipped and named, because that is a
   * misconfiguration somebody can fix — but a Candid that refuses the key, is
   * down or is rate limiting throws, so the route answers an error. An outage
   * must never reach the widget as an empty list: "we hold no record of you"
   * is a claim about the person's data, not about whether Candid answered.
   */
  async list(): Promise<Organization[]> {
    const orgs: Organization[] = [];

    for (const ein of this.#allowlist) {
      const summary = await this.#read(ein);

      if (!summary) {
        this.#onProblem(`Candid holds no profile under EIN ${ein}, so it is not being served.`);
        continue;
      }

      orgs.push(toOrganization(summary));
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

    const summary = await this.#read(ein);

    return summary ? toOrganization(summary) : undefined;
  }

  /** Always refused: Candid takes no writes. */
  async write(org: Organization): Promise<Organization | undefined> {
    throw new StoreError(`Candid is read-only, so ${org.id} was not written.`, { status: 405 });
  }

  /**
   * Read one profile, from the cache when it is fresh or from a read already
   * in flight, reporting a vendor failure in the shared vocabulary.
   *
   * Every read goes through here so no path can let a `CandidApiError` escape
   * as itself: outside this directory nothing knows what Candid is. Each
   * caller maps the summary afresh, so nothing it changes reaches the cache.
   */
  async #read(ein: string): Promise<CandidSummary | undefined> {
    const now = this.#now();
    const kept = this.#kept.get(ein);

    if (kept && now < kept.expiresAt) {
      return kept.summary;
    }

    // The widget reads one EIN from several requests at once. Without this,
    // each of them would miss the cache and spend its own call.
    const pending = this.#pending.get(ein);

    if (pending) {
      return pending;
    }

    const read = this.#ask(ein, now);

    this.#pending.set(ein, read);

    try {
      return await read;
    } finally {
      this.#pending.delete(ein);
    }
  }

  /** Ask Candid, keep the answer, and translate a vendor failure. */
  async #ask(ein: string, now: number): Promise<CandidSummary | undefined> {
    try {
      const summary = await this.#api.read(ein);

      if (this.#ttl > 0) {
        this.#kept.set(ein, { summary, expiresAt: now + this.#ttl });
      }

      return summary;
    } catch (cause) {
      // The status and the sentence survive, so a refused key reads as one.
      // Anything else is a bug in this adapter and surfaces as itself.
      if (cause instanceof CandidApiError) {
        throw new StoreError(cause.message, { status: cause.status, cause });
      }

      throw cause;
    }
  }
}
