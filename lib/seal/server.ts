/**
 * Runtime wiring for the seal routes (SPEC 5, 5.3, 7). Server only.
 * Builds the seal service once per server instance from the environment.
 */
import { z } from "zod";
import { ChainConfigError, checkChainEnv, loadChainEnv } from "@/lib/chain/config";
import { describeError } from "@/lib/chain/errors";
import { ChainGateway } from "@/lib/chain/gateway";
import { withAdvisoryLock } from "@/lib/supabase/pg";
import { getRequestUser, serviceClient } from "@/lib/supabase/server";
import { MESSAGES, SealError } from "./errors";
import { SupabaseReportFiles } from "./files-supabase";
import { PERIOD_REGEX, YEAR_REGEX } from "./rules";
import { SealService, type SealOutcome } from "./service";
import { SealSettingsError, loadSealSettings, type SealSettings } from "./settings";
import { PgSealStore } from "./store-pg";

/** Platform-wide lock held from nonce read until the node returns the tx hash (SPEC 3.5). */
const SEND_LOCK_KEY = "tera:seal:send";

export interface SealRuntime {
  service: SealService;
  store: PgSealStore;
  chain: ChainGateway;
  settings: SealSettings;
}

let runtime: SealRuntime | null = null;

/** Secret values that must never reach a log line. */
function envSecrets(): string[] {
  const key = process.env.PLATFORM_PRIVATE_KEY ?? "";
  return [
    key,
    key.replace(/^0x/i, ""),
    process.env.SEPOLIA_RPC_URL ?? "",
    process.env.DATABASE_URL ?? "",
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    process.env.LLM_API_KEY ?? "",
  ].filter((s) => s.length >= 8);
}

/** Problems in the seal environment, by variable name only. Safe to log at startup. */
export function checkSealEnv(env: Record<string, string | undefined>): string[] {
  const problems = [...checkChainEnv(env)];
  try {
    loadSealSettings(env);
  } catch (error) {
    if (error instanceof SealSettingsError) problems.push(...error.problems);
  }
  for (const name of ["DATABASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) {
    if (!env[name]) problems.push(`${name} belum diisi.`);
  }
  return problems;
}

/**
 * Builds the production seal service from the environment: Postgres store, Supabase
 * Storage, and the Sepolia gateway with the advisory send lock. Used by the routes and by
 * `npm run seal:live`, so both take exactly the same path. Throws on bad configuration.
 */
export function buildSealRuntime(env: Record<string, string | undefined>): SealRuntime {
  const settings = loadSealSettings(env);
  const loaded = loadChainEnv(env);
  const chain = new ChainGateway(loaded, { sendLock: (fn) => withAdvisoryLock(SEND_LOCK_KEY, fn) });
  const store = new PgSealStore();
  const files = new SupabaseReportFiles(serviceClient());
  return { service: new SealService({ store, files, chain, settings }), store, chain, settings };
}

function getRuntime(): SealRuntime {
  if (runtime) return runtime;
  try {
    runtime = buildSealRuntime(process.env);
    return runtime;
  } catch (error) {
    const listed = checkSealEnv(process.env);
    const problems =
      listed.length > 0
        ? listed
        : error instanceof ChainConfigError || error instanceof SealSettingsError
          ? error.problems
          : [describeError(error, envSecrets())];
    console.error(`[tera:seal] Konfigurasi segel belum benar: ${problems.join(" ")}`);
    throw new SealError("CONFIG_ERROR", MESSAGES.config);
  }
}

const bodySchema = z.object({ resend: z.boolean().optional() }).strict();

async function readBody(request: Request): Promise<z.infer<typeof bodySchema>> {
  const text = await request.text();
  if (text.trim() === "") return {};
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new SealError("INVALID_INPUT", "Isi permintaan harus JSON.");
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) throw new SealError("INVALID_INPUT", "Isi permintaan tidak dikenali.");
  return parsed.data;
}

function errorResponse(error: SealError): Response {
  return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status });
}

function outcomeResponse(outcome: SealOutcome): Response {
  if (outcome.status === "sealed") return Response.json({ status: "sealed", report: outcome.report }, { status: 200 });
  return Response.json(
    { status: "pending", report: outcome.report, canResend: outcome.canResend, message: outcome.message },
    { status: 202 },
  );
}

export type SealTarget = { kind: "monthly"; period: string } | { kind: "annual"; year: string };

/** POST /api/reports/[period]/seal and POST /api/reports/annual/[year]/seal. */
export async function handleSealRequest(request: Request, target: SealTarget): Promise<Response> {
  try {
    const user = await getRequestUser(request).catch(() => null);
    if (!user) throw new SealError("UNAUTHORIZED", "Sesi berakhir. Silakan masuk lagi.");

    if (target.kind === "monthly" && !PERIOD_REGEX.test(target.period)) {
      throw new SealError("INVALID_PERIOD", "Format periode harus YYYY-MM, misalnya 2026-11.");
    }
    if (target.kind === "annual" && !YEAR_REGEX.test(target.year)) {
      throw new SealError("INVALID_PERIOD", "Format tahun harus YYYY, misalnya 2026.");
    }
    const body = await readBody(request);

    const { service, store } = getRuntime();
    // Ownership: the business is always the caller's own; nothing from the request picks it.
    const business = await store.findBusinessByOwner(user.id);
    if (!business) throw new SealError("BUSINESS_NOT_FOUND", "Data usaha belum dibuat untuk akun ini.");

    const outcome =
      target.kind === "monthly"
        ? await service.sealMonthly(business, user.id, target.period, { resend: body.resend })
        : await service.sealAnnual(business, user.id, target.year, { resend: body.resend });
    return outcomeResponse(outcome);
  } catch (error) {
    if (error instanceof SealError) return errorResponse(error);
    // Unknown errors: one redacted line in the server log, a friendly message to the user.
    console.error(`[tera:seal] galat tak terduga: ${describeError(error, envSecrets())}`);
    return errorResponse(new SealError("INTERNAL", "Terjadi kesalahan saat menyegel. Silakan coba lagi."));
  }
}
