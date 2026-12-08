import { describe, expect, it } from "vitest";
import { OrganizationBaseSchema } from "@cg-link/org-sync/schemas";
import { AGILE_SIX_EIN, FLUXX_SEED, PORTAL_SEED, TEMELIO_SEED } from "./agile-six.js";

const seeds = [
  ["GrantPortal", PORTAL_SEED],
  ["Temelio", TEMELIO_SEED],
  ["Fluxx", FLUXX_SEED],
] as const;

describe("seed profiles", () => {
  it.each(seeds)("%s is a valid organization", (_system, seed) => {
    const result = OrganizationBaseSchema.safeParse(seed);

    expect(result.error?.issues ?? []).toEqual([]);
    expect(result.success).toBe(true);
  });

  it.each(seeds)("%s carries the EIN the widget matches on", (_system, seed) => {
    expect(seed.identifiers?.["org:us:ein"]?.id).toBe(AGILE_SIX_EIN);
  });

  it("gives each system its own record id, as separate systems would", () => {
    expect(new Set(seeds.map(([, seed]) => seed.id)).size).toBe(seeds.length);
  });

  it("agrees on the fields that identify the organization", () => {
    expect(TEMELIO_SEED.name).toBe(PORTAL_SEED.name);
    expect(FLUXX_SEED.name).toBe(PORTAL_SEED.name);
  });

  it("disagrees on the fields the comparison is meant to surface", () => {
    expect(TEMELIO_SEED.addresses?.primary.street2).toBe("Suite 210");
    expect(PORTAL_SEED.addresses?.primary.street2).toBe("Suite 300");
    expect(TEMELIO_SEED.socials?.website).toBeTruthy();
    expect(TEMELIO_SEED.socials?.website).not.toBe(PORTAL_SEED.socials?.website);
  });

  it("leaves Temelio without the LinkedIn and GitHub links GrantPortal holds", () => {
    expect(PORTAL_SEED.socials?.linkedin).toBeTruthy();
    expect(TEMELIO_SEED.socials?.linkedin).toBeUndefined();
    expect(TEMELIO_SEED.socials?.otherSocials).toBeUndefined();
  });

  it("gives Fluxx a website no other system holds, and no suite", () => {
    const others = [PORTAL_SEED, TEMELIO_SEED].map((seed) => seed.socials?.website);

    expect(FLUXX_SEED.socials?.website).toBeTruthy();
    expect(others).not.toContain(FLUXX_SEED.socials?.website);
    expect(FLUXX_SEED.addresses?.primary.street2).toBeUndefined();
  });
});
