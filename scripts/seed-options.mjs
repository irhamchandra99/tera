// Pure helpers for scripts/seed-demo.mjs: option parsing and demo credentials from the
// environment. No network, no files. Error messages name variables only, never their values.

/**
 * Account modes: "reuse" (default), "new-account" (random credentials, written to .env.local),
 * "from-env" (new account with DEMO_EMAIL / DEMO_PASSWORD, .env.local is never written).
 */
export function parseSeedOptions(argv) {
  const args = new Set(argv);
  const reset = args.has("--reset");
  const newAccount = args.has("--new-account");
  const fromEnv = args.has("--from-env");
  if (newAccount && fromEnv) {
    throw new Error("Pilih salah satu: --new-account (kredensial acak) atau --from-env (kredensial dari .env.local).");
  }
  if (reset && (newAccount || fromEnv)) {
    throw new Error(`${newAccount ? "--new-account" : "--from-env"} dan --reset tidak bisa dipakai bersamaan: akun baru selalu kosong.`);
  }
  return { mode: newAccount ? "new-account" : fromEnv ? "from-env" : "reuse", dryRun: args.has("--dry-run"), reset };
}

/** Reads DEMO_EMAIL and DEMO_PASSWORD; throws when either one is empty. */
export function demoCredentials(env) {
  const email = (env.DEMO_EMAIL ?? "").trim();
  const password = env.DEMO_PASSWORD ?? "";
  const missing = [];
  if (!email) missing.push("DEMO_EMAIL");
  if (!password.trim()) missing.push("DEMO_PASSWORD");
  if (missing.length > 0) throw new Error(`--from-env: ${missing.join(" dan ")} belum diisi di .env.local.`);
  return { email, password };
}
