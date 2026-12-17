import { describe, expect, it } from "vitest";
import type { SourceResolution } from "../types.js";
import { directionOf, readOnlySourceIds, syncTargets } from "./direction.js";

function source(overrides: Partial<SourceResolution> & { id: string }): SourceResolution {
  return {
    label: overrides.id,
    orgId: "org-1",
    connection: "connected",
    capabilities: { read: true, write: true },
    unwritableFields: [],
    attribution: [],
    ...overrides,
  };
}

describe("directionOf", () => {
  it("is a push when the value came from the host", () => {
    expect(directionOf(["portal"], "portal")).toBe("push");
  });

  it("is a pull when the value came from another system", () => {
    expect(directionOf(["hub"], "portal")).toBe("pull");
  });

  it("is a push when there is no host", () => {
    // Standalone there is no page to pull anything into.
    expect(directionOf(["hub"], null)).toBe("push");
  });

  it("is a pull when every pick came from the same other system", () => {
    expect(directionOf(["hub", "hub"], "portal")).toBe("pull");
  });

  it("is a push when the picks came from more than one system", () => {
    // Two origins describe changes travelling in different directions. A push
    // is the honest single answer: the set goes outward to whatever is
    // selected, without a pull's narrowing applied to it.
    expect(directionOf(["portal", "hub"], "portal")).toBe("push");
    expect(directionOf(["hub", "temelio"], "portal")).toBe("push");
  });

  it("is a push when every pick came from a read-only system, even with a host", () => {
    // A read-only system can never be pulled into the host's page by a rule that
    // would then offer only the host; the set goes outward to every writable system.
    const readOnly = new Set(["fluxx"]);

    expect(directionOf(["fluxx"], "portal", readOnly)).toBe("push");
    expect(directionOf(["fluxx", "fluxx"], "portal", readOnly)).toBe("push");
  });

  it("is still a pull from a writable system when a read-only one is named", () => {
    // The exception is about where the picks came from, not about a read-only
    // system merely being present.
    expect(directionOf(["temelio"], "portal", new Set(["fluxx"]))).toBe("pull");
  });

  it("is a push when nothing is picked", () => {
    expect(directionOf([], "portal")).toBe("push");
  });
});

describe("syncTargets", () => {
  it("never offers the source the value came from", () => {
    // It already holds it — offering it would record a change that changes nothing.
    const sources = [source({ id: "portal" }), source({ id: "hub" })];

    expect(syncTargets(sources, ["portal"], null).map((s) => s.id)).toEqual(["hub"]);
  });

  it("omits a source that holds no matching record", () => {
    // Nothing there to patch.
    const sources = [source({ id: "portal" }), source({ id: "hub", orgId: null })];

    expect(syncTargets(sources, ["portal"], null).map((s) => s.id)).toEqual([]);
  });

  it("omits a source that failed", () => {
    // Its column is in an error state and its id may not even have resolved.
    const sources = [source({ id: "portal" }), source({ id: "hub", error: "unreachable" })];

    expect(syncTargets(sources, ["portal"], null).map((s) => s.id)).toEqual([]);
  });

  it("omits a source that declares write: false", () => {
    // The criterion's teeth: a read-only system must never be offered, rather
    // than offered and refused after the click.
    const sources = [
      source({ id: "portal" }),
      source({ id: "hub", capabilities: { read: true, write: false } }),
    ];

    expect(syncTargets(sources, ["portal"], null).map((s) => s.id)).toEqual([]);
  });

  it("offers every other writable source on a push", () => {
    const sources = [source({ id: "portal" }), source({ id: "hub" }), source({ id: "temelio" })];

    expect(syncTargets(sources, ["portal"], "portal").map((s) => s.id)).toEqual(["hub", "temelio"]);
  });

  it("offers only the host on a pull", () => {
    // A pull goes into the page you are on and nowhere else.
    const sources = [source({ id: "portal" }), source({ id: "hub" }), source({ id: "temelio" })];

    expect(syncTargets(sources, ["hub"], "portal").map((s) => s.id)).toEqual(["portal"]);
  });

  it("offers nothing on a pull when the host itself is not a usable target", () => {
    // Falling back to some other system would silently push data somewhere
    // nobody asked for.
    const erroredHost = [source({ id: "portal", error: "unreachable" }), source({ id: "hub" })];

    expect(syncTargets(erroredHost, ["hub"], "portal")).toEqual([]);

    const readOnlyHost = [
      source({ id: "portal", capabilities: { read: true, write: false } }),
      source({ id: "hub" }),
    ];

    expect(syncTargets(readOnlyHost, ["hub"], "portal")).toEqual([]);
  });

  it("treats an unknown host as no host", () => {
    // An unrecognised `?host=` must not be able to narrow or redirect where a
    // change goes — it behaves like standalone.
    const sources = [source({ id: "portal" }), source({ id: "hub" }), source({ id: "temelio" })];

    expect(syncTargets(sources, ["portal"], "nonexistent").map((s) => s.id)).toEqual([
      "hub",
      "temelio",
    ]);
  });

  it("still offers a source that only some of the picks came from", () => {
    // It holds one of the two values and not the other, so there is something
    // left to tell it. Only a source that already holds every pick drops out.
    const sources = [source({ id: "portal" }), source({ id: "hub" })];

    expect(syncTargets(sources, ["portal", "hub"], null).map((s) => s.id)).toEqual([
      "portal",
      "hub",
    ]);
  });

  it("offers every writable source when picks come from two systems on a host page", () => {
    // Mixed origins read as a push, so the pull's "only the host" rule does
    // not apply and the third system is still a target.
    const sources = [source({ id: "portal" }), source({ id: "hub" }), source({ id: "temelio" })];

    expect(syncTargets(sources, ["hub", "temelio"], "portal").map((s) => s.id)).toEqual([
      "portal",
      "hub",
      "temelio",
    ]);
  });

  it("offers nothing to send before anything is picked", () => {
    // Every source is still a candidate, but the panel has nothing to send —
    // the guard that matters is that an empty pick list does not rule out
    // every source through a vacuous `every`.
    const sources = [source({ id: "portal" }), source({ id: "hub" })];

    expect(syncTargets(sources, [], null).map((s) => s.id)).toEqual(["portal", "hub"]);
  });
  it("offers the host and every other writable system when every pick came from a read-only one", () => {
    // Nothing can go back to a read-only system, so its values are leaving
    // rather than arriving — and narrowing them to the host would stop them
    // reaching the one system the person linked it to fill in.
    const sources = [
      source({ id: "portal" }),
      source({ id: "fluxx", capabilities: { read: true, write: false } }),
      source({ id: "temelio" }),
    ];

    expect(syncTargets(sources, ["fluxx"], "portal").map((s) => s.id)).toEqual([
      "portal",
      "temelio",
    ]);
  });

  it("still offers the other writable systems from a read-only one when the host cannot take it", () => {
    // A pull would offer nowhere here. This is a push, so the host dropping out
    // costs only the host.
    const sources = [
      source({ id: "portal", error: "unreachable" }),
      source({ id: "fluxx", capabilities: { read: true, write: false } }),
      source({ id: "temelio" }),
    ];

    expect(syncTargets(sources, ["fluxx"], "portal").map((s) => s.id)).toEqual(["temelio"]);
  });
});

describe("readOnlySourceIds", () => {
  it("names exactly the sources that declare write: false", () => {
    const sources = [
      source({ id: "portal" }),
      source({ id: "fluxx", capabilities: { read: true, write: false } }),
    ];

    expect([...readOnlySourceIds(sources)]).toEqual(["fluxx"]);
  });
});

describe("read-only sources on a host page", () => {
  const readOnly = { read: true, write: false };

  it("offers the host and Temelio, never Candid, when only Candid values are picked", () => {
    const sources = [
      source({ id: "portal" }),
      source({ id: "fluxx", capabilities: readOnly }),
      source({ id: "candid", capabilities: readOnly }),
      source({ id: "temelio" }),
    ];

    expect(directionOf(["candid"], "portal", readOnlySourceIds(sources))).toBe("push");
    expect(syncTargets(sources, ["candid"], "portal").map((s) => s.id)).toEqual([
      "portal",
      "temelio",
    ]);
  });

  it("is a push to the writable systems when Fluxx and Candid disagree with each other", () => {
    // Both are read-only and neither is ever a target.
    const sources = [
      source({ id: "portal" }),
      source({ id: "fluxx", capabilities: readOnly }),
      source({ id: "candid", capabilities: readOnly }),
      source({ id: "temelio" }),
    ];

    expect(directionOf(["fluxx", "candid"], "portal", readOnlySourceIds(sources))).toBe("push");
    expect(syncTargets(sources, ["fluxx", "candid"], "portal").map((s) => s.id)).toEqual([
      "portal",
      "temelio",
    ]);
  });
});
