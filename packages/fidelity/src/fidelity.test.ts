import { toOrganization as fromFluxx } from "@cg-link/fluxx-adapter/fluxx/mapping";
import { beforeAll, describe, expect, it } from "vitest";
import { SHARED_FIELDS } from "./inventory.js";
import { renderReport } from "./report.js";
import {
  blank,
  FLUXX_CASES,
  PROBES,
  roundTrip,
  TEMELIO_CASES,
  writeToTemelio,
} from "./round-trip.js";
import { DIRECTIONS, GATE, meetsGate, score, type FieldResult } from "./score.js";

let results: FieldResult[];

beforeAll(async () => {
  results = await roundTrip();
});

describe("round-trip fidelity between Fluxx and Temelio", () => {
  it("takes every shared field both ways and judges it under both rules", () => {
    expect(results.map((result) => result.label)).toEqual(
      SHARED_FIELDS.map((field) => field.label),
    );

    for (const result of results) {
      for (const direction of DIRECTIONS) {
        expect(result.verdicts[direction].strict.outcome).toBeDefined();
        expect(result.verdicts[direction].canonical.outcome).toBeDefined();
      }
    }
  });

  it.each(PROBES.map((probe) => [probe.label, probe] as const))(
    "starts %s from a held value in at least one case each way",
    (_label, probe) => {
      // A field blank on both sides of every case would pass without having
      // been carried anywhere.
      expect(FLUXX_CASES.some(({ record }) => blank(probe.fluxx(record)) !== null)).toBe(true);
      expect(TEMELIO_CASES.some(({ record }) => blank(probe.temelio(record)) !== null)).toBe(true);
    },
  );

  it("counts as not writable only a field Temelio really declines to store", async () => {
    const [first] = FLUXX_CASES;
    const { raw } = await writeToTemelio(fromFluxx(first!.record));

    for (const probe of PROBES.filter((candidate) => candidate.readOnlyOnTemelio)) {
      expect(blank(probe.temelio(raw)), probe.label).toBeNull();
    }
  });

  // The gate is the epic's bar, not the regression tripwire: with eleven
  // fields one regression still clears 90%. A field that stops round-tripping
  // fails the projection check below and changes the committed report — so a
  // diff to docs/field-mapping.md after `pnpm fidelity:report` needs reading.
  it(`passes at least ${GATE.threshold}% of shared fields under the gating reading`, () => {
    const { passing, shared, percent } = score(results, GATE.rule, GATE.address);

    expect(meetsGate(results), `${passing} of ${shared} passed (${percent}%)`).toBe(true);
  });

  it.each(SHARED_FIELDS.map((field) => [field.label, field] as const))(
    "measures %s the way the inventory projected it",
    (label, field) => {
      const result = results.find((candidate) => candidate.label === label);

      for (const rule of ["strict", "canonical"] as const) {
        const measured = DIRECTIONS.every(
          (direction) => result?.verdicts[direction][rule].outcome !== "lossy",
        );
        const projected = field.projected[rule].outcome;

        if (projected !== "at-risk") {
          expect(measured, `${label} under ${rule}`).toBe(projected === "pass");
        }
      }
    },
  );

  it("keeps docs/field-mapping.md in step with what the suite measured", async () => {
    await expect(renderReport(results)).toMatchFileSnapshot("../../../docs/field-mapping.md");
  });
});
