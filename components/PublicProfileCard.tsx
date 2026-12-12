/**
 * Business profile on the public verification page (TASKS langkah B3). Display only, usable in
 * server components. Shown only when the owner made the profile public; every value is rendered
 * as React text (never raw HTML). The map link shows the city only: no coordinates exist here.
 */
import type { ReactNode } from "react";
import { T } from "@/lib/text";
import type { PublicBusinessProfile } from "@/lib/verify/service";

export interface PublicProfileCardProps {
  profile: PublicBusinessProfile;
}

function ContactRow({ label, testId, children }: { label: string; testId: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd data-testid={testId}>{children}</dd>
    </div>
  );
}

/** OpenStreetMap search for the city (no coordinates). */
function cityMapUrl(city: string, province: string | null): string {
  return `https://www.openstreetmap.org/search?query=${encodeURIComponent([city, province, "Indonesia"].filter(Boolean).join(", "))}`;
}

function CityPin() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 21s7-7.5 7-12a7 7 0 10-14 0c0 4.5 7 12 7 12z" />
      <circle cx="12" cy="9" r="2.5" />
    </svg>
  );
}

export function PublicProfileCard({ profile: p }: PublicProfileCardProps) {
  const area = [p.city, p.province].filter(Boolean).join(", ");
  const hasContact = Boolean(p.phone || p.publicEmail || p.instagram || p.website);
  return (
    <section className="public-profile" data-testid="public-profile" aria-label={T.verify.profileTitle}>
      <div className="public-profile-main">
        <div className="public-profile-head">
          <h2 data-testid="public-profile-name">{p.businessName}</h2>
          {p.businessType && (
            <span className="badge badge-green" data-testid="public-profile-type">
              {T.profile.businessTypes[p.businessType] ?? p.businessType}
            </span>
          )}
        </div>
        {area && (
          <p className="public-profile-area">
            <CityPin />
            <span>
              <span data-testid="public-profile-area">{area}</span>
              {p.hasLocation && p.city && (
                <span data-testid="public-profile-map">
                  {" · "}
                  <a href={cityMapUrl(p.city, p.province)} target="_blank" rel="noopener noreferrer" data-testid="public-profile-map-link">
                    {T.verify.profileMapLink}
                    <span aria-hidden="true"> ↗</span>
                  </a>
                  <span className="note">{T.verify.profileMapNote}</span>
                </span>
              )}
            </span>
          </p>
        )}
        {p.description && (
          <p className="description" data-testid="public-profile-description">
            {p.description}
          </p>
        )}
        <p className="public-profile-note" data-testid="public-profile-note">
          {T.verify.profileNote}
        </p>
      </div>
      {hasContact && (
        <div className="public-profile-contact">
          <h3>{T.verify.profileContact}</h3>
          <dl>
            {p.phone && (
              <ContactRow label={T.verify.profilePhone} testId="public-profile-phone">
                {p.phone}
              </ContactRow>
            )}
            {p.publicEmail && (
              <ContactRow label={T.verify.profileEmail} testId="public-profile-email">
                {p.publicEmail}
              </ContactRow>
            )}
            {p.instagram && (
              <ContactRow label={T.verify.profileInstagram} testId="public-profile-instagram">
                <a href={`https://www.instagram.com/${encodeURIComponent(p.instagram)}/`} target="_blank" rel="noopener noreferrer nofollow">
                  @{p.instagram}
                </a>
              </ContactRow>
            )}
            {p.website && (
              <ContactRow label={T.verify.profileWebsite} testId="public-profile-website">
                <a href={p.website} target="_blank" rel="noopener noreferrer nofollow ugc">
                  {p.website.replace(/^https:\/\//, "").replace(/\/$/, "")}
                </a>
              </ContactRow>
            )}
          </dl>
        </div>
      )}
    </section>
  );
}
