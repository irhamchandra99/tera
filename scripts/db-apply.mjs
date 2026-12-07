// Applies supabase/migrations/*.sql in name order, once each.
// Usage: npm run db:apply            (apply pending migrations)
//        npm run db:apply -- --status (list applied and pending, change nothing)
// Applied migrations are recorded in tera_internal.migrations with a SHA-256 checksum.
// A migration that changed after it was applied stops the run: write a new migration instead.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { connect, loadEnv, safeMessage } from "./db-env.mjs";

const DIR = "supabase/migrations";
const LOCK_KEY = 74_657_261; // advisory lock id, "tera"

loadEnv();
const statusOnly = process.argv.includes("--status");

const files = readdirSync(DIR)
  .filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f))
  .sort();

let client;
try {
  client = await connect();
  await client.query("select pg_advisory_lock($1)", [LOCK_KEY]);
  await client.query(`
    create schema if not exists tera_internal;
    revoke all on schema tera_internal from public;
    create table if not exists tera_internal.migrations (
      name text primary key,
      checksum text not null,
      applied_at timestamptz not null default now()
    );
  `);
  const { rows } = await client.query("select name, checksum from tera_internal.migrations");
  const applied = new Map(rows.map((r) => [r.name, r.checksum]));

  let count = 0;
  for (const name of files) {
    const sql = readFileSync(join(DIR, name), "utf8");
    const checksum = createHash("sha256").update(sql).digest("hex");
    const previous = applied.get(name);
    if (previous) {
      if (previous !== checksum) {
        throw new Error(
          `Migrasi ${name} sudah diterapkan tetapi isinya berubah. Jangan ubah migrasi lama; buat migrasi baru.`,
        );
      }
      if (statusOnly) console.log(`sudah   ${name}`);
      continue;
    }
    if (statusOnly) {
      console.log(`belum   ${name}`);
      continue;
    }
    await client.query("begin");
    try {
      await client.query(sql);
      await client.query("insert into tera_internal.migrations (name, checksum) values ($1, $2)", [name, checksum]);
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw new Error(`Migrasi ${name} gagal: ${safeMessage(error)}`);
    }
    console.log(`diterapkan  ${name}`);
    count++;
  }
  if (!statusOnly) console.log(count === 0 ? "Tidak ada migrasi baru." : `${count} migrasi diterapkan.`);
} catch (error) {
  console.error(safeMessage(error));
  process.exitCode = 1;
} finally {
  if (client) {
    await client.query("select pg_advisory_unlock($1)", [LOCK_KEY]).catch(() => {});
    await client.end().catch(() => {});
  }
}
