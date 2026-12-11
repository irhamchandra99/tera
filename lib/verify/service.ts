/**
 * Public verification (SPEC 6.1, scope of Tahap 7): compare the hashes stored for a report with
 * what the blockchain holds. Returns only allowed fields: no transactions, no personal data.
 * Unknown and malformed docIds give the same "not-found" answer.
 *
 * Business profile (TASKS langkah B3): only when the owner turned public_profile on, a short
 * profile (PUBLIC_PROFILE_KEYS) is added under `publicProfile`. NIB, the full address, and the
 * coordinates are never part of it. When public_profile is off the answer is exactly as before.
 */
import type { ChainGateway } from "@/lib/chain/gateway";
import { isValidDocId } from "@/lib/seal/doc-id";
import { dateLabel, periodLabel } from "@/lib/seal/rules";

/**
 * Business profile the owner chose to show publicly (businesses.public_profile = true).
 * The store fills it only for public profiles; hasLocation says that coordinates exist without
 * revealing them.
 */
export interface PublicBusinessProfile {
  businessName: string;
  businessType: string | null;
  city: string | null;
  province: string | null;
  description: string | null;
  phone: string | null;
  publicEmail: string | null;
  instagram: string | null;
  website: string | null;
  hasLocation: boolean;
}

/** Every key publicProfile may contain. Tests check responses against this list. */
export const PUBLIC_PROFILE_KEYS: readonly (keyof PublicBusinessProfile)[] = [
  "businessName",
  "businessType",
  "city",
  "province",
  "description",
  "phone",
  "publicEmail",
  "instagram",
  "website",
  "hasLocation",
];

/** The reports columns verification needs. business_id is deliberately absent. */
export interface VerifyRow {
  docId: string;
  kind: "monthly" | "annual";
  period: string;
  status: "pending" | "sealed";
  coveredUntil: string | null;
  dataHash: string | null;
  fileHash: string | null;
  txHash: string | null;
  sealMode: "contract" | "tx-data";
  sealedAt: string | null;
  /** Only when the business made its profile public; absent or null otherwise. */
  publicProfile?: PublicBusinessProfile | null;
}

export interface VerifyStore {
  findByDocId(docId: string): Promise<VerifyRow | null>;
}

export type PublicStatus = "match" | "mismatch" | "pending" | "not-found" | "unavailable";

export interface PublicVerification {
  status: PublicStatus;
  docId?: string;
  kind?: "monthly" | "annual";
  periodLabel?: string;
  coveredUntilLabel?: string | null;
  sealedAt?: string | null;
  dataHash?: string | null;
  fileHash?: string | null;
  txHash?: string | null;
  etherscanUrl?: string | null;
  contractAddress?: string | null;
  sealMode?: "contract" | "tx-data";
  /** What the blockchain holds; null when it holds nothing for this document. */
  onChain?: { dataHash: string; fileHash: string; sealedAt: string | null } | null;
  /** Owner-filled profile, present only when public_profile is on. Not sealed. */
  publicProfile?: PublicBusinessProfile;
}

/** Every key a public answer may contain. Tests check responses against this list. */
export const PUBLIC_KEYS: readonly (keyof PublicVerification)[] = [
  "status",
  "docId",
  "kind",
  "periodLabel",
  "coveredUntilLabel",
  "sealedAt",
  "dataHash",
  "fileHash",
  "txHash",
  "etherscanUrl",
  "contractAddress",
  "sealMode",
  "onChain",
  "publicProfile",
];

const BUSINESS_TYPES = new Set(["kuliner", "kriya", "fesyen", "jasa", "perdagangan", "lainnya"]);

function text(value: unknown, max: number): string | null {
  return typeof value === "string" && value.trim() !== "" && value.length <= max ? value : null;
}

function matching(value: unknown, pattern: RegExp): string | null {
  return typeof value === "string" && pattern.test(value) ? value : null;
}

/**
 * Rebuilds the public profile field by field (defence in depth on top of the store's column
 * list): unknown keys are dropped, and contacts must still match the database checks, so a
 * website is always https.
 */
export function sanitizePublicProfile(p: PublicBusinessProfile | null | undefined): PublicBusinessProfile | null {
  if (!p) return null;
  const businessName = text(p.businessName, 200);
  if (!businessName) return null;
  return {
    businessName,
    businessType: typeof p.businessType === "string" && BUSINESS_TYPES.has(p.businessType) ? p.businessType : null,
    city: text(p.city, 100),
    province: text(p.province, 100),
    description: text(p.description, 500),
    phone: matching(p.phone, /^\+?[0-9]{8,15}$/),
    publicEmail: matching(p.publicEmail, /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/),
    instagram: matching(p.instagram, /^[A-Za-z0-9._]{1,30}$/),
    website: matching(p.website, /^https:\/\/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]{1,5})?([/?#][!-~]*)?$/),
    hasLocation: p.hasLocation === true,
  };
}

export const NOT_FOUND: PublicVerification = Object.freeze({ status: "not-found" });

function etherscan(txHash: string | null): string | null {
  return txHash && /^0x[0-9a-f]{64}$/i.test(txHash) ? `https://sepolia.etherscan.io/tx/${txHash}` : null;
}

function label(row: VerifyRow): string {
  return row.kind === "monthly" ? periodLabel(row.period) : `Tahun ${row.period}`;
}

function toIso(seconds: bigint | null): string | null {
  return seconds === null || seconds === 0n ? null : new Date(Number(seconds) * 1000).toISOString();
}

export interface PublicVerifierDeps {
  store: VerifyStore;
  chain: ChainGateway;
  now?: () => number;
  /** How long a chain read for a sealed document is reused (default 60 s). */
  cacheTtlMs?: number;
  onError?: (message: string) => void;
}

type ChainRead = { dataHash: string; fileHash: string; sealedAt: bigint | null } | null;

export class PublicVerifier {
  private readonly cache = new Map<string, { at: number; value: ChainRead }>();
  private readonly now: () => number;
  private readonly ttl: number;

  constructor(private readonly deps: PublicVerifierDeps) {
    this.now = deps.now ?? (() => Date.now());
    this.ttl = deps.cacheTtlMs ?? 60_000;
  }

  /** Reads the chain for a sealed row, with a short cache. Throws on RPC failure. */
  private async readChain(row: VerifyRow): Promise<ChainRead> {
    const key = `${row.sealMode}|${row.docId}|${row.txHash ?? ""}`;
    const hit = this.cache.get(key);
    if (hit && this.now() - hit.at < this.ttl) return hit.value;
    let value: ChainRead;
    if (row.sealMode === "contract") {
      // getSeal with doc_id from the database row, never from the URL (SPEC 6.1 step 1).
      const seal = await this.deps.chain.readContractSeal(row.docId);
      value = seal.sealedAt === 0n ? null : { dataHash: seal.dataHash, fileHash: seal.fileHash, sealedAt: seal.sealedAt };
    } else {
      const read = row.txHash ? await this.deps.chain.readTxDataSeal(row.txHash as `0x${string}`) : { status: "not-found" as const };
      value = read.status === "ok" ? { dataHash: read.dataHash, fileHash: read.fileHash, sealedAt: read.sealedAt } : null;
    }
    if (this.cache.size > 5_000) this.cache.clear();
    this.cache.set(key, { at: this.now(), value });
    return value;
  }

  async verify(docId: string): Promise<PublicVerification> {
    if (!isValidDocId(docId)) return NOT_FOUND;
    let row: VerifyRow | null;
    try {
      row = await this.deps.store.findByDocId(docId);
    } catch {
      this.deps.onError?.("verify: database read failed");
      return { status: "unavailable" };
    }
    if (!row) return NOT_FOUND;

    const profile = sanitizePublicProfile(row.publicProfile);
    const base: PublicVerification = {
      docId: row.docId,
      kind: row.kind,
      periodLabel: label(row),
      coveredUntilLabel: row.coveredUntil ? dateLabel(row.coveredUntil) : null,
      status: "pending",
      // Key added only for a public profile, so a private one leaves the answer unchanged.
      ...(profile ? { publicProfile: profile } : {}),
    };
    if (row.status !== "sealed") return base;

    const contractAddress = row.sealMode === "contract" ? (this.deps.chain.config.contractAddress ?? null) : null;
    const full: PublicVerification = {
      ...base,
      sealedAt: row.sealedAt,
      dataHash: row.dataHash,
      fileHash: row.fileHash,
      txHash: row.txHash,
      etherscanUrl: etherscan(row.txHash),
      contractAddress,
      sealMode: row.sealMode,
    };

    let onChain: ChainRead;
    try {
      onChain = await this.readChain(row);
    } catch {
      this.deps.onError?.("verify: chain read failed");
      return { ...full, status: "unavailable", onChain: undefined };
    }
    const match = onChain !== null && onChain.dataHash === row.dataHash && onChain.fileHash === row.fileHash;
    return {
      ...full,
      status: match ? "match" : "mismatch",
      onChain: onChain ? { dataHash: onChain.dataHash, fileHash: onChain.fileHash, sealedAt: toIso(onChain.sealedAt) } : null,
    };
  }
}
