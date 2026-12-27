import { describe, expect, it } from "vitest";
import {
  compareHistory,
  migrationUrl,
  requireHistory,
  verifyComplete,
} from "../../scripts/migrations.mjs";

const DATABASE_URL = "postgresql://ep-demo-pooler.region.aws.neon.tech/studio";
const DIRECT_URL = "postgresql://ep-demo.region.aws.neon.tech/studio";

describe("Neon migration connection", () => {
  it("selects the direct connection", () => {
    expect(migrationUrl({ DATABASE_URL, DIRECT_URL })).toBe(DIRECT_URL);
  });
  it.each([
    undefined,
    "invalid",
    DATABASE_URL,
    DIRECT_URL + "?pgbouncer=true",
    DIRECT_URL.replace("demo", "other"),
    DIRECT_URL + "_other",
    DIRECT_URL + "?schema=other",
  ])("rejects missing, pooled or mismatched direct URL %#", (url) => {
    expect(() => migrationUrl({ DATABASE_URL, DIRECT_URL: url })).toThrow();
  });
  it("requires the Neon pooler for application traffic", () => {
    expect(() =>
      migrationUrl({ DATABASE_URL: DIRECT_URL, DIRECT_URL }),
    ).toThrow(/pooler/);
  });
});

describe("migration history", () => {
  const local = ["first", "second", "third"].map((name) => ({
    name,
    checksums: [name],
  }));
  const applied = (name) => ({
    migration_name: name,
    checksum: name,
    finished_at: new Date(),
  });
  const first = applied("first");
  it("lists every pending migration and blocks incomplete verification", () => {
    const state = compareHistory(local, [first]);
    expect(state.pending).toEqual(["second", "third"]);
    expect(() => verifyComplete(state)).toThrow(/tertunda/);
  });
  it("reports a rollback separately from its successful retry", () => {
    const rollback = {
      ...first,
      finished_at: null,
      rolled_back_at: new Date(),
    };
    expect(
      compareHistory(local, [
        rollback,
        first,
        applied("second"),
        applied("third"),
      ]),
    ).toEqual({
      applied: ["first", "second", "third"],
      pending: [],
      rolledBack: ["first"],
      issues: [],
    });
  });
  it.each([
    [[{ ...first, finished_at: null }], "unfinished"],
    [[{ ...first, checksum: "modified" }], "checksum"],
    [[applied("second")], "unexpected-order-or-name"],
    [[first, first], "unexpected-order-or-name"],
    [[first, applied("unknown")], "unexpected-order-or-name"],
  ])("reports inconsistent migration history %#", (rows, reason) => {
    expect(compareHistory(local, rows).issues).toContainEqual(
      expect.objectContaining({ reason }),
    );
  });
  it("requires a separate baseline decision for existing tables", () => {
    expect(() => requireHistory({ legacy: true })).toThrow(/baseline/);
  });
});
