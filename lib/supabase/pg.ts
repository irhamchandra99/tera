/**
 * Server-side Postgres pool on DATABASE_URL (server only, CLAUDE.md rule 6).
 * Used where supabase-js cannot help: multi-statement transactions and advisory locks
 * for the seal flow (SPEC 3.5, 5). Never prints the connection string.
 *
 * Serverless setup (Vercel):
 * - DATABASE_URL should point at the Supabase pooler in transaction mode (port 6543).
 *   Only transaction-level advisory locks (pg_advisory_xact_lock) are used, so a lock never
 *   outlives its transaction and never sticks to a pooled server connection. No session
 *   state (SET, session locks, named prepared statements) is relied on.
 * - The pool is small (max 5) and short-lived: one seal holds at most three connections at
 *   once (period lock, send lock, one query), idle connections close after 5 s, and the pool
 *   lets the process exit when idle. Waiting for a connection fails after 10 s instead of
 *   hanging.
 * - TLS: DATABASE_SSL_CA set means full verification (rejectUnauthorized). It may hold either
 *   the PEM text of the Supabase CA certificate (Vercel: paste it as the variable's value)
 *   or a file path (local development). Without it, TLS is used without verifying the
 *   certificate.
 */
import { readFileSync } from "node:fs";
import pg from "pg";

let pool: pg.Pool | null = null;

/**
 * CA certificate from DATABASE_SSL_CA: PEM text (literal "\n" escapes allowed, for
 * single-line environment values) or a path to a PEM file. Empty means not set.
 */
export function resolveSslCa(value: string | undefined): string | null {
  const raw = (value ?? "").trim();
  if (raw === "") return null;
  if (raw.includes("-----BEGIN CERTIFICATE-----")) return raw.replace(/\\n/g, "\n");
  return readFileSync(raw, "utf8");
}

export function sslFor(connectionString: string, caValue: string | undefined): pg.ClientConfig["ssl"] {
  const host = new URL(connectionString).hostname;
  if (host === "localhost" || host === "127.0.0.1") return false;
  const ca = resolveSslCa(caValue);
  return ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false };
}

export function getPool(): pg.Pool {
  if (pool) return pool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL belum diisi.");
  pool = new pg.Pool({
    connectionString,
    ssl: sslFor(connectionString, process.env.DATABASE_SSL_CA),
    max: 5,
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
    query_timeout: 30_000,
    allowExitOnIdle: true,
  });
  // An idle connection dropped by the server must not crash the process.
  pool.on("error", () => {});
  return pool;
}

/** Closes the pool (scripts and tests). */
export async function closePool(): Promise<void> {
  const p = pool;
  pool = null;
  if (p) await p.end();
}

/**
 * Runs fn while holding a transaction-level advisory lock on `key`. The lock is taken with
 * pg_advisory_xact_lock inside BEGIN ... COMMIT on its own connection, so it works through
 * the Supabase pooler in transaction mode and is released when that transaction ends.
 * fn runs on other connections; its own writes commit independently.
 */
export async function withAdvisoryLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  let broken = false;
  const onError = () => {
    broken = true;
  };
  client.on("error", onError);
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [key]);
    let result: T;
    try {
      result = await fn();
    } catch (error) {
      await client.query("rollback").catch(() => {
        broken = true;
      });
      throw error;
    }
    // If the lock connection died meanwhile, the lock is already gone; fn's result stands.
    await client.query("commit").catch(() => {
      broken = true;
    });
    return result;
  } finally {
    client.off("error", onError);
    client.release(broken);
  }
}
