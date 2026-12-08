/**
 * Fluxx Open Exchange's API, as this adapter calls it.
 *
 * One operation: read an organization by EIN. Fluxx is a public register, so
 * there is nothing to write and nothing to search for — the widget already
 * knows the EIN it is matching on. Everything Fluxx-specific — the URL, the
 * envelope, the error shapes — stops here, so the store above it deals only
 * in records.
 *
 * No credential. The routes are public and keyless, which is also why the
 * 429 matters: a rate limit is the only thing between this adapter and
 * Fluxx, and hitting it is an outage to report, not an empty answer.
 */

import { z } from "zod";
import {
  FluxxEnvelopeSchema,
  FluxxErrorSchema,
  NONPROFIT_TYPES,
  type FluxxRecord,
} from "./records.js";

/** Anything that went wrong talking to Fluxx. */
export class FluxxApiError extends Error {
  /** The status Fluxx answered with; `undefined` if it never answered. */
  readonly status: number | undefined;

  constructor(message: string, options: { status?: number; cause?: unknown } = {}) {
    super(message, { cause: options.cause });
    this.name = "FluxxApiError";
    this.status = options.status;
  }
}

/**
 * What the adapter needs from Fluxx.
 *
 * An interface rather than the class alone so the offline fixture can stand in
 * for it exactly — which is what lets `pnpm e2e` and a fresh checkout run with
 * no network at all.
 */
export interface FluxxApi {
  /**
   * The nonprofit Fluxx holds under this EIN, or `undefined` when it holds
   * none. The EIN is nine digits with no hyphen, as Fluxx stores it.
   */
  read(ein: string): Promise<FluxxRecord | undefined>;
}

export interface FluxxHttpApiOptions {
  /** Fluxx's API origin, such as `https://open.fluxx.io`. */
  origin: string;

  /** Injectable so tests exercise the real request rather than the global. */
  fetch?: typeof globalThis.fetch;
}

/**
 * Just enough of a record to tell whether it is the one asked for.
 *
 * Checked before the full parse, because a record for the wrong organization
 * is "no record" whatever shape it is in — a company Fluxx indexes may lack
 * fields a nonprofit carries, and failing it as malformed would report an
 * outage where the truth is an absence.
 */
const IdentitySchema = z.object({
  data: z.object({ ein: z.unknown(), type: z.unknown() }),
});

export class FluxxHttpApi implements FluxxApi {
  readonly #origin: string;
  readonly #fetch: typeof globalThis.fetch;

  constructor(options: FluxxHttpApiOptions) {
    this.#origin = options.origin.replace(/\/+$/, "");
    this.#fetch = options.fetch ?? globalThis.fetch;
  }

  async read(ein: string): Promise<FluxxRecord | undefined> {
    const response = await this.#send(`/organizations/${encodeURIComponent(ein)}`);

    // Not an error: Fluxx has no record of that EIN, which is a fact about
    // the organization rather than about Fluxx being reachable.
    if (response.status === 404) {
      return undefined;
    }

    if (!response.ok) {
      throw await this.#refusal(response);
    }

    const body = await this.#body(response);

    // Fluxx does not reliably 404. Some EINs it holds nothing for answer 200
    // with an unrelated record — a different EIN, or the right EIN on a
    // company rather than a nonprofit. A 200 is only trusted once the record
    // says it is the one asked for.
    const identity = IdentitySchema.safeParse(body);

    if (
      identity.success &&
      (identity.data.data.ein !== ein ||
        typeof identity.data.data.type !== "string" ||
        !NONPROFIT_TYPES.has(identity.data.data.type))
    ) {
      return undefined;
    }

    const parsed = FluxxEnvelopeSchema.safeParse(body);

    if (!parsed.success) {
      throw new FluxxApiError(`Fluxx did not return an organization for ${ein}.`, {
        status: response.status,
        cause: parsed.error,
      });
    }

    return parsed.data.data;
  }

  /** Send a GET, or fail as a `FluxxApiError`. */
  async #send(path: string): Promise<Response> {
    try {
      const response = await this.#fetch(`${this.#origin}${path}`, {
        method: "GET",
        headers: { accept: "application/json" },
      });

      if (!(response instanceof Response)) {
        throw new TypeError("The transport did not resolve a Response.");
      }

      return response;
    } catch (cause) {
      throw new FluxxApiError(`Could not reach Fluxx at ${this.#origin}.`, { cause });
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

  /** Turn a refusal into an error worth reading, naming a rate limit as one. */
  async #refusal(response: Response): Promise<FluxxApiError> {
    if (response.status === 429) {
      return new FluxxApiError(rateLimited(response.headers.get("retry-after")), { status: 429 });
    }

    const parsed = FluxxErrorSchema.safeParse(await this.#body(response));
    const message =
      (parsed.success ? parsed.data.message : undefined) ?? `Fluxx answered ${response.status}.`;

    return new FluxxApiError(message, { status: response.status });
  }
}

/**
 * The sentence for a rate limit, with the wait when Fluxx gives one.
 *
 * The limit is per client address, and every person using the widget reaches
 * Fluxx through this one adapter, so they share it — which is why the wait is
 * worth saying rather than leaving someone to retry blind.
 */
function rateLimited(retryAfter: string | null): string {
  const seconds = Number(retryAfter);

  return Number.isInteger(seconds) && seconds > 0
    ? `Fluxx is rate limiting this adapter; try again in ${seconds} seconds.`
    : "Fluxx is rate limiting this adapter; try again shortly.";
}
