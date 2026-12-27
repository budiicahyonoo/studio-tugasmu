import { verifyComplete, withDatabase } from "./migrations.mjs";

await withDatabase(async (_db, _local, state) => {
  verifyComplete(state);
  console.log(JSON.stringify({ status: "current" }));
});
