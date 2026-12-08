import { describe, expect, it } from "vitest";
import { OrganizationBaseSchema } from "@cg-link/org-sync/schemas";
import { EIN_REGISTRY } from "@cg-link/org-sync/utils";
import { PORTAL_SEED, TEMELIO_SEED } from "./agile-six.js";
import { PORTAL_OTHER_SEEDS, PORTAL_SEEDS, TEMELIO_SEEDS } from "./other-orgs.js";

const systemSeeds = [
  ["GrantPortal", PORTAL_SEEDS],
  ["Temelio", TEMELIO_SEEDS],
] as const;

const einOf = (seed: (typeof PORTAL_SEEDS)[number]) => seed.identifiers?.[EIN_REGISTRY]?.id;

describe("PORTAL_SEEDS and TEMELIO_SEEDS", () => {
  it("seeds GrantPortal with three organizations", () => {
    expect(PORTAL_SEEDS).toHaveLength(3);
  });

  it("seeds Temelio with Agile Six alone", () => {
    expect(TEMELIO_SEEDS).toEqual([TEMELIO_SEED]);
  });

  it("puts the Agile Six seed first on GrantPortal", () => {
    expect(PORTAL_SEEDS[0]).toEqual(PORTAL_SEED);
  });

  it("follows Agile Six with the invented organizations on GrantPortal", () => {
    expect(PORTAL_SEEDS.slice(1)).toEqual(PORTAL_OTHER_SEEDS);
  });

  it.each(systemSeeds)("every %s seed is a valid organization", (_system, seeds) => {
    for (const seed of seeds) {
      const result = OrganizationBaseSchema.safeParse(seed);

      expect(result.error?.issues ?? []).toEqual([]);
      expect(result.success).toBe(true);
    }
  });

  it.each(systemSeeds)("%s assigns each of its orgs a distinct id", (_system, seeds) => {
    const ids = seeds.map((seed) => seed.id);

    expect(new Set(ids).size).toBe(seeds.length);
  });

  it.each(systemSeeds)("%s assigns each of its orgs a distinct EIN", (_system, seeds) => {
    const eins = seeds.map(einOf);

    expect(new Set(eins).size).toBe(seeds.length);
  });

  it("shares no org id between the two systems", () => {
    const temelioIds = new Set(TEMELIO_SEEDS.map((seed) => seed.id));

    for (const seed of PORTAL_SEEDS) {
      expect(temelioIds.has(seed.id)).toBe(false);
    }
  });

  it("holds every Temelio EIN on GrantPortal too", () => {
    // The weaker claim than "the same set", and the one that actually has to
    // hold: Temelio may know fewer organizations, but it must not know one
    // GrantPortal has never heard of, or the widget could be locked to an
    // organization the first system cannot show.
    const portalEins = new Set(PORTAL_SEEDS.map(einOf));

    for (const seed of TEMELIO_SEEDS) {
      expect(portalEins).toContain(einOf(seed));
    }
  });

  it("holds no copy of the invented organizations on Temelio", () => {
    // The beat the organization step's "no organization with that EIN" exists
    // for, and the reason a browser spec can reach it at all.
    const temelioEins = new Set(TEMELIO_SEEDS.map(einOf));
    const onlyOnPortal = PORTAL_SEEDS.filter((seed) => !temelioEins.has(einOf(seed)));

    expect(onlyOnPortal).toEqual(PORTAL_OTHER_SEEDS);
    expect(onlyOnPortal.length).toBeGreaterThan(0);
  });

  it("gives the invented organizations no socials, so no URL nobody owns reaches the screen", () => {
    for (const seed of PORTAL_OTHER_SEEDS) {
      expect(seed.socials).toBeUndefined();
    }
  });
});
