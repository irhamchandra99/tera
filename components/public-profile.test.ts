/**
 * Public verification page with the business profile toggle off and on (TASKS langkah B3).
 * Server-side render of the same components the page uses, fed by the real PublicVerifier
 * (store and chain replaced), so the whole path from store row to HTML is covered.
 */
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ChainGateway } from "@/lib/chain/gateway";
import { T } from "@/lib/text";
import { PublicVerifier, type PublicBusinessProfile, type PublicVerification, type VerifyRow } from "@/lib/verify/service";
import { PublicProfileCard } from "./PublicProfileCard";
import { VerifyResult } from "./VerifyResult";

const H = (c: string) => c.repeat(64);

const row: VerifyRow = {
  docId: "TERA-PUBPROF1",
  kind: "monthly",
  period: "2026-01",
  status: "sealed",
  coveredUntil: null,
  dataHash: H("a"),
  fileHash: H("b"),
  txHash: `0x${"1".repeat(64)}`,
  sealMode: "contract",
  sealedAt: "2026-02-01T03:00:00.000Z",
};

const fullProfile = {
  businessName: "Kedai <b>Senja</b>",
  businessType: "kriya",
  city: "Yogyakarta",
  province: "DI Yogyakarta",
  description: 'Kopi & kriya <img src=x onerror="alert(1)">\nBaris dua',
  phone: "+620000000000",
  publicEmail: "kedai@example.com",
  instagram: "kedai.senja",
  website: "https://example.com/kedai",
  hasLocation: true,
  // Never public, even if a store returned them by mistake:
  nib: "0000000000123",
  address: "Jl. Rahasia No. 9",
  latitude: -7.7956,
  longitude: 110.3695,
} as unknown as PublicBusinessProfile;

const chain = {
  config: { contractAddress: "0xc29B65A9d5a1a75b5Fe8bB01e23Eb85242b2B92C" },
  readContractSeal: async () => ({ dataHash: H("a"), fileHash: H("b"), sealedAt: 1_767_225_600n }),
} as unknown as ChainGateway;

async function answerFor(publicProfile: PublicBusinessProfile | null | undefined): Promise<PublicVerification> {
  const verifier = new PublicVerifier({ store: { findByDocId: async () => ({ ...row, publicProfile }) }, chain });
  return verifier.verify(row.docId);
}

/** What app/v/[docId]/page.tsx renders for an answer (result, then profile when present). */
function page(answer: PublicVerification): string {
  return renderToStaticMarkup(
    createElement(
      Fragment,
      null,
      createElement(VerifyResult, { answer }),
      answer.publicProfile ? createElement(PublicProfileCard, { profile: answer.publicProfile }) : null,
    ),
  ).replace(/<!-- -->/g, "");
}

const SECRETS = ["0000000000123", "Jl. Rahasia", "-7.7956", "110.3695", "-7.795", "110.369"];

describe("halaman verifikasi publik dan profil usaha", () => {
  it("toggle mati (null atau tidak ada): tidak ada bagian profil, nama usaha, atau kontak", async () => {
    for (const p of [null, undefined]) {
      const a = await answerFor(p);
      expect(a).not.toHaveProperty("publicProfile");
      const html = page(a);
      expect(html).not.toContain("public-profile");
      expect(html).not.toContain(T.verify.profileTitle);
      for (const s of ["Senja", "kedai@example.com", "+620000000000", "Yogyakarta", ...SECRETS]) expect(html).not.toContain(s);
    }
  });

  it("toggle hidup: profil tampil dengan label tidak ikut disegel; NIB, alamat, dan koordinat tidak tampil", async () => {
    const a = await answerFor(fullProfile);
    const html = page(a);
    expect(html).toContain('data-testid="public-profile"');
    expect(html).toContain(T.verify.profileNote);
    expect(html).toContain("Diisi oleh pemilik usaha, tidak ikut disegel");
    expect(html).toContain("Kriya");
    expect(html).toContain("Yogyakarta, DI Yogyakarta");
    expect(html).toContain("kedai@example.com");
    expect(html).toContain('href="https://www.instagram.com/kedai.senja/"');
    expect(html).toContain('href="https://example.com/kedai"');
    // City-level map only: an OpenStreetMap search link by name, no coordinates anywhere.
    expect(html).toContain('data-testid="public-profile-map"');
    expect(html).toContain("https://www.openstreetmap.org/search?query=Yogyakarta%2C%20DI%20Yogyakarta%2C%20Indonesia");
    for (const s of [...SECRETS, "NIB", "mlat", "mlon", "#map="]) expect(html).not.toContain(s);
  });

  it("teks profil dirender sebagai teks, bukan HTML mentah", async () => {
    const html = page(await answerFor(fullProfile));
    expect(html).not.toContain("<b>Senja</b>");
    expect(html).toContain("Kedai &lt;b&gt;Senja&lt;/b&gt;");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=");
  });

  it("situs non-https, kontak tidak sah, dan jenis tidak dikenal dibuang", async () => {
    const a = await answerFor({
      ...fullProfile,
      website: "javascript:alert(1)",
      instagram: "a b",
      phone: "12ab",
      publicEmail: "bukan email",
      businessType: "rahasia",
      hasLocation: false,
    });
    expect(a.publicProfile).toMatchObject({ website: null, instagram: null, phone: null, publicEmail: null, businessType: null, hasLocation: false });
    const html = page(a);
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain('data-testid="public-profile-map"');
  });

  it("profil tanpa nama usaha dianggap tidak ada", async () => {
    const a = await answerFor({ ...fullProfile, businessName: "  " });
    expect(a).not.toHaveProperty("publicProfile");
  });
});
