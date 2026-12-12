/**
 * Public verification page /v/[docId] (SPEC 6.1, 6.2), no login. Data is read on the server
 * (service role stays on the server); the page receives allowed fields only.
 */
import type { Metadata } from "next";
import { headers } from "next/headers";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicProfileCard } from "@/components/PublicProfileCard";
import { VerifyResult } from "@/components/VerifyResult";
import { T } from "@/lib/text";
import { getPublicVerification } from "@/lib/verify/server";
import { PdfCheckSection } from "./PdfCheckSection";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: T.verify.title, robots: { index: false, follow: false } };

export default async function VerifyPage({ params }: { params: Promise<{ docId: string }> }) {
  const { docId } = await params;
  const answer = await getPublicVerification(docId, await headers());
  // The PDF is compared with what the blockchain holds, not with the database copy.
  const expected = answer.status === "match" || answer.status === "mismatch" ? (answer.onChain?.fileHash ?? null) : null;
  const showPdf = answer.status === "match" || answer.status === "mismatch";
  // Present only when the owner made the profile public (TASKS langkah B3).
  const profile = answer.status !== "rate-limited" ? answer.publicProfile : undefined;

  return (
    <div className="public-page pat">
      <PublicHeader />
      <main className="verify-page" data-testid="verify-page">
        <h1>{T.verify.title}</h1>
        <VerifyResult answer={answer} />
        {showPdf && <PdfCheckSection expectedFileHash={expected} />}
        {profile && <PublicProfileCard profile={profile} />}
        <p className="honesty" data-testid="verify-honesty">
          {T.verify.honesty}
        </p>
      </main>
    </div>
  );
}
