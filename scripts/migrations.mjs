import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { PrismaClient } from "@prisma/client";

const prismaCli = createRequire(import.meta.url).resolve("prisma");
const schema = "prisma/schema.prisma";
export const baseline = "20261126000000_baseline";

export class MigrationError extends Error {}

export function migrationUrl({ DATABASE_URL, DIRECT_URL }) {
  if (!DIRECT_URL || !DATABASE_URL)
    throw new MigrationError("DATABASE_URL dan DIRECT_URL wajib diisi.");
  const parse = (value) => {
    const url = URL.parse(value);
    if (
      !url?.hostname ||
      !["postgres:", "postgresql:"].includes(url.protocol) ||
      url.pathname.length < 2
    )
      throw new MigrationError("Periksa URL PostgreSQL dan nama database.");
    return url;
  };
  const pooled = parse(DATABASE_URL);
  const direct = parse(DIRECT_URL);
  const pooler = /-pooler(?=[.]|$)/i;
  if (
    pooler.test(direct.hostname) ||
    direct.searchParams.get("pgbouncer") === "true"
  )
    throw new MigrationError("DIRECT_URL harus memakai endpoint langsung.");
  if (
    pooled.hostname.toLowerCase().endsWith(".neon.tech") &&
    !pooler.test(pooled.hostname)
  )
    throw new MigrationError("DATABASE_URL Neon harus memakai pooler.");
  if (
    pooled.hostname.toLowerCase().replace(pooler, "") !==
      direct.hostname.toLowerCase() ||
    pooled.pathname !== direct.pathname ||
    (pooled.searchParams.get("schema") || "public") !==
      (direct.searchParams.get("schema") || "public")
  )
    throw new MigrationError(
      "Endpoint, database, atau skema kedua URL berbeda.",
    );
  return DIRECT_URL;
}

export function localMigrations() {
  const names = readdirSync("prisma/migrations", { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .sort();
  if (names[0] !== baseline)
    throw new MigrationError("Urutan baseline lokal tidak sesuai.");
  return names.map((name) => {
    const sql = readFileSync(`prisma/migrations/${name}/migration.sql`, "utf8");
    // Windows and CI can check out the same migration with different line endings.
    const lf = sql.replaceAll("\r\n", "\n");
    const checksums = [sql, lf, lf.replaceAll("\n", "\r\n")].map((text) =>
      createHash("sha256").update(text).digest("hex"),
    );
    return { name, checksums };
  });
}

export function compareHistory(local, rows) {
  const active = rows.filter((row) => !row.rolled_back_at);
  const rolledBack = rows
    .filter((row) => row.rolled_back_at)
    .map((row) => row.migration_name);
  const issues = [];
  for (const [index, row] of active.entries()) {
    const name = row.migration_name;
    if (!row.finished_at) issues.push({ name, reason: "unfinished" });
    if (local[index]?.name !== name)
      issues.push({ name, reason: "unexpected-order-or-name" });
    else if (!local[index].checksums.includes(row.checksum))
      issues.push({ name, reason: "checksum" });
  }
  const applied = active
    .filter((row) => row.finished_at)
    .map((row) => row.migration_name);
  const pending = local
    .map((item) => item.name)
    .filter((name) => !applied.includes(name));
  return { applied, pending, rolledBack, issues };
}

export async function inspect(db, local) {
  const tables =
    await db.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = current_schema()`;
  const names = tables.map((table) => table.tablename);
  const rows = names.includes("_prisma_migrations")
    ? await db.$queryRaw`SELECT migration_name, checksum, finished_at, rolled_back_at
        FROM "_prisma_migrations" ORDER BY started_at, id`
    : [];
  const history = compareHistory(local, rows);
  const legacy =
    !history.applied.length &&
    names.some((name) => name !== "_prisma_migrations");
  console.log(JSON.stringify({ ...history, legacy }));
  if (history.issues.length)
    throw new MigrationError(
      "Riwayat migrasi bermasalah. Periksa issues sebelum melanjutkan.",
    );
  return { ...history, legacy, names };
}

export function migrate(command, ...args) {
  const result = spawnSync(
    process.execPath,
    [prismaCli, "migrate", command, ...args],
    {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  if (command === "diff" && result.status === 2) return false;
  if (result.status !== 0) {
    const code = result.stderr?.match(/\bP\d{4}\b/)?.[0];
    throw new MigrationError(
      "Prisma migrate " +
        command +
        " gagal" +
        (code ? " (" + code + ")" : "") +
        ".",
    );
  }
  return true;
}

export function matchSchema(target = schema) {
  const matches = migrate(
    "diff",
    "--from-schema-datasource",
    schema,
    "--to-schema-datamodel",
    target,
    "--exit-code",
  );
  if (!matches)
    throw new MigrationError(
      "Skema database berbeda dari " +
        target +
        ". Periksa perbedaan sebelum melanjutkan.",
    );
}

export async function withDatabase(operation) {
  let db;
  try {
    try {
      process.loadEnvFile();
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    const datasourceUrl = migrationUrl(process.env);
    const local = localMigrations();
    db = new PrismaClient({ datasourceUrl });
    const state = await inspect(db, local);
    await operation(db, local, state);
  } catch (error) {
    const reason =
      error instanceof MigrationError
        ? error.message
        : "Periksa koneksi database dan berkas migrasi lokal.";
    console.error(JSON.stringify({ status: "failed", reason }));
    process.exitCode = 1;
  } finally {
    await db?.$disconnect();
  }
}

export function requireHistory(state) {
  if (state.legacy)
    throw new MigrationError(
      "Database berisi tabel tanpa riwayat aktif. Ikuti prosedur baseline di README.md.",
    );
}

export function verifyComplete(state) {
  requireHistory(state);
  if (state.pending.length)
    throw new MigrationError("Masih ada migrasi tertunda.");
  matchSchema();
}
