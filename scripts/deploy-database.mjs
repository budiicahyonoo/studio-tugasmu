import {
  baseline,
  inspect,
  matchSchema,
  migrate,
  MigrationError,
  requireHistory,
  verifyComplete,
  withDatabase,
} from "./migrations.mjs";

const protectedTables = [
  "Pesanan",
  "Pembayaran",
  "Portfolio",
  "Ulasan",
  "Admin",
  "Fakultas",
  "Layanan",
  "Tarif",
  "Paket",
  "Benefit",
  "RiwayatHarga",
  "Pengaturan",
];

async function counts(db, names) {
  const result = {};
  for (const table of protectedTables) {
    if (!names.includes(table)) continue;
    const [row] = await db.$queryRawUnsafe(
      `SELECT COUNT(*)::text AS total FROM "${table}"`,
    );
    result[table] = row.total;
  }
  return result;
}

await withDatabase(async (db, local, state) => {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--baseline") {
    if (!state.legacy || state.rolledBack.length)
      throw new MigrationError(
        "Baseline hanya untuk skema lama tanpa riwayat migrasi.",
      );
    matchSchema("prisma/baseline.prisma");
    migrate("resolve", "--applied", baseline);
    const recorded = await inspect(db, local);
    if (recorded.applied.length !== 1 || recorded.applied[0] !== baseline)
      throw new MigrationError("Pencatatan baseline belum terkonfirmasi.");
    console.log(JSON.stringify({ status: "baselined", baseline }));
    return;
  }
  if (args.length) throw new MigrationError("Argumen migrasi tidak dikenal.");
  requireHistory(state);
  const before = await counts(db, state.names);
  console.log(JSON.stringify({ countsBefore: before }));
  migrate("deploy");
  const current = await inspect(db, local);
  const after = await counts(db, current.names);
  const preservedRows = Object.keys(before).every(
    (name) => before[name] === after[name],
  );
  console.log(JSON.stringify({ countsAfter: after, preservedRows }));
  if (!preservedRows)
    throw new MigrationError(
      "Jumlah baris berubah. Rekonsiliasi data sebelum membuka aplikasi.",
    );
  verifyComplete(current);
  console.log(JSON.stringify({ status: "current" }));
});
