// Shared helpers for database scripts. Never prints DATABASE_URL or any secret.
import { existsSync } from "node:fs";
import pg from "pg";

/** Loads .env.local into process.env when present (values already in the environment win). */
export function loadEnv() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
}

/** Returns a required environment variable or exits with a message that names only the variable. */
export function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Variabel ${name} belum diisi di .env.local.`);
    process.exit(1);
  }
  return value;
}

/**
 * TLS settings for DATABASE_URL.
 * - localhost: no TLS.
 * - DATABASE_SSL_CA set (path to the Supabase CA certificate): TLS with full verification.
 * - otherwise: TLS without certificate verification (the Supabase pooler uses its own CA).
 */
export async function sslConfig(connectionString) {
  const host = new URL(connectionString).hostname;
  if (host === "localhost" || host === "127.0.0.1") return false;
  const caPath = process.env.DATABASE_SSL_CA;
  if (caPath) {
    const { readFileSync } = await import("node:fs");
    return { ca: readFileSync(caPath, "utf8"), rejectUnauthorized: true };
  }
  return { rejectUnauthorized: false };
}

/** Connects with DATABASE_URL. */
export async function connect() {
  const connectionString = requireEnv("DATABASE_URL");
  const client = new pg.Client({ connectionString, ssl: await sslConfig(connectionString) });
  await client.connect();
  return client;
}

/** Removes any copy of the connection string from an error message before printing it. */
export function safeMessage(error) {
  let text = String(error?.message ?? error);
  const url = process.env.DATABASE_URL;
  if (url) text = text.split(url).join("<DATABASE_URL>");
  try {
    const password = url ? decodeURIComponent(new URL(url).password) : "";
    if (password) text = text.split(password).join("<password>");
  } catch {
    // ignore malformed URL
  }
  return text;
}
