/** Waiting view for /v/[docId] while the server reads the seal (shown during navigation from the landing page). */
import { PublicHeader } from "@/components/PublicHeader";
import { T } from "@/lib/text";

export default function VerifyLoading() {
  return (
    <div className="public-page pat">
      <PublicHeader />
      <main className="verify-page" aria-busy="true" data-testid="verify-loading">
        <h1>{T.verify.title}</h1>
        <p className="verify-loading" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          {T.verify.loading}
        </p>
      </main>
    </div>
  );
}
