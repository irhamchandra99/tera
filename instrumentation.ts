/**
 * Runs once when the Next.js server starts. Checks the seal configuration and logs what is
 * missing or invalid, by variable name only (never values). The seal routes refuse to run
 * with a friendly error until the configuration is fixed.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { checkSealEnv } = await import("./lib/seal/server");
  const problems = checkSealEnv(process.env);
  if (problems.length > 0) {
    console.error(`[tera] Konfigurasi segel belum benar; segel laporan dinonaktifkan sampai diperbaiki:\n- ${problems.join("\n- ")}`);
  }
}
