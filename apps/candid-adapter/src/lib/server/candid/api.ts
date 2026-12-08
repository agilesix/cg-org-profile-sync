/**
 * Candid's Premier API, as this adapter calls it.
 *
 * One operation: read an organization's profile by EIN. Nothing writes to
 * Candid and nothing searches it — the widget already knows the EIN it is
 * matching on. Everything Candid-specific — the URL, the key header, the
 * envelope, the error shapes — stops here, so the store above it deals only in
 * records.
 *
 * The subscription key is the one secret this adapter holds, and it is easy to
 * leak by accident: Candid echoes request details in some refusals, and a
 * transport error can carry the whole request. So no error built here passes a
 * vendor message or an underlying error through without the key taken out.
 */

import { z } from "zod";
import { employerTaxId } from "@cg-link/org-sync/utils";
import { CandidEnvelopeSchema, CandidErrorSchema, type CandidSummary } from "./records.js";

/** Anything that went wrong talking to Candid. */
export class CandidApiError extends Error {
  /** The status Candid answered with; `undefined` if it never answered. */
  readonly status: number | undefined;

  constructor(message: string, options: { status?: number; cause?: unknown } = {}) {
    super(message, { cause: options.cause });
    this.name = "CandidApiError";
    this.status = options.status;
  }
}

/**
 * What the adapter needs from Candid.
 *
 * An interface rather than the class alone so the offline fixture can stand in
 * for it exactly — which is what lets `pnpm e2e` and a fresh checkout run with
 * no key and no network.
 */
export interface CandidApi {
  /**
   * The profile Candid holds under this EIN, or `undefined` when it holds none.
   * The EIN is nine digits with no hyphen, as every other system stores it.
   */
  read(ein: string): Promise<CandidSummary | undefined>;
}

export interface CandidHttpApiOptions {
  /** Candid's API origin, such as `https://api.candid.org`. */
  origin: string;

  /** The Premier API `Subscription-Key`. Surrounding whitespace from `.env` is ignored. */
  key: string;

  /** Injectable so tests exercise the real request rather than the global. */
  fetch?: typeof globalThis.fetch;
}

/**
 * Just enough of a profile to tell whether it is the one asked for.
 *
 * Checked before the full parse. Candid documents a 404 for an EIN it does not
 * hold, but Fluxx taught us not to trust a 200 on its word, and a profile for
 * another organization is "no record" whatever shape it is in.
 */
const IdentitySchema = z.object({
  data: z.object({ summary: z.object({ ein: z.string() }) }),
});

/** Said for a 401 or 403 whatever Candid's own message is, so the cause is never misread. */
const KEY_REFUSED =
  "Candid refused the subscription key (missing, invalid, expired or out of quota). " +
  "Check CANDID_SUBSCRIPTION_KEY, or use CANDID_MODE=fixture.";

export class CandidHttpApi implements CandidApi {
  readonly #origin: string;
  readonly #key: string;
  readonly #fetch: typeof globalThis.fetch;

  constructor(options: CandidHttpApiOptions) {
    this.#origin = options.origin.replace(/\/+$/, "");
    this.#key = options.key.trim();
    this.#fetch = options.fetch ?? globalThis.fetch;
  }

  async read(ein: string): Promise<CandidSummary | undefined> {
    // Nothing Candid could hold, so nothing to spend a request on. Exactly
    // nine digits: every caller has already normalized, and a hyphen here
    // would build `/premier/v4/27--1067272`.
    if (!/^[0-9]{9}$/.test(ein)) {
      return undefined;
    }

    const response = await this.#send(`/premier/v4/${hyphenated(ein)}`);

    // Not an error: Candid holds no profile for that EIN, which is a fact
    // about the organization rather than about Candid being reachable.
    if (response.status === 404) {
      return undefined;
    }

    if (!response.ok) {
      throw await this.#refusal(response);
    }

    const body = await this.#body(response);
    const identity = IdentitySchema.safeParse(body);

    if (identity.success && employerTaxId(identity.data.data.summary.ein) !== ein) {
      return undefined;
    }

    const parsed = CandidEnvelopeSchema.safeParse(body);

    // No `cause`: the parse error quotes the body, and the body is Candid's.
    if (!parsed.success) {
      throw new CandidApiError(`Candid did not return a profile for ${ein}.`, {
        status: response.status,
      });
    }

    return parsed.data.data.summary;
  }

  /** Send a GET with the key in its header — never the query string, which ends up in logs. */
  async #send(path: string): Promise<Response> {
    try {
      const response = await this.#fetch(`${this.#origin}${path}`, {
        method: "GET",
        headers: { accept: "application/json", "Subscription-Key": this.#key },
      });

      if (!(response instanceof Response)) {
        throw new TypeError("The transport did not resolve a Response.");
      }

      return response;
    } catch (cause) {
      // The underlying error may quote the request, headers included, so it is
      // replaced by a redacted copy of its message rather than passed on.
      const detail = cause instanceof Error ? this.#redact(cause.message) : undefined;

      throw new CandidApiError(`Could not reach Candid at ${this.#origin}.`, {
        cause: detail === undefined ? undefined : new Error(detail),
      });
    }
  }

  /** A response body as JSON, or `undefined` when there is none to read. */
  async #body(response: Response): Promise<unknown> {
    try {
      return await response.json();
    } catch {
      return undefined;
    }
  }

  /** Turn a refusal into an error worth reading, with the key never in it. */
  async #refusal(response: Response): Promise<CandidApiError> {
    if (response.status === 401 || response.status === 403) {
      return new CandidApiError(KEY_REFUSED, { status: response.status });
    }

    const parsed = CandidErrorSchema.safeParse(await this.#body(response));
    const said = parsed.success ? parsed.data.message : undefined;
    const message = said
      ? `Candid answered ${response.status}: ${this.#redact(said)}`
      : `Candid answered ${response.status}.`;

    return new CandidApiError(message, { status: response.status });
  }

  /** The text with every occurrence of the key replaced. */
  #redact(text: string): string {
    return this.#key ? text.split(this.#key).join("[redacted]") : text;
  }
}

/** Nine digits as Candid's paths spell them: `271067272` becomes `27-1067272`. */
function hyphenated(ein: string): string {
  return `${ein.slice(0, 2)}-${ein.slice(2)}`;
}
