/**
 * Business profile on the public verification page (TASKS langkah B3). Display only, usable in
 * server components. Shown only when the owner made the profile public; every value is rendered
 * as React text (never raw HTML). The map shows the city only: no coordinates exist here.
 */
import type { ReactNode } from "react";
import { T } from "@/lib/text";
import type { PublicBusinessProfile } from "@/lib/verify/service";

export interface PublicProfileCardProps {
  profile: PublicBusinessProfile;
}

function Row({ label, testId, children }: { label: string; testId: string; children: ReactNode }) {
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
    <svg width="40" height="48" viewBox="0 0 40 48" aria-hidden="true">
      <path d="M20 46C20 46 4 28 4 17a16 16 0 0 1 32 0c0 11-16 29-16 29z" fill="#e0892f" stroke="#7a3e12" strokeWidth="2" />
      <circle cx="20" cy="17" r="6" fill="#fff" />
    </svg>
  );
}

export function PublicProfileCard({ profile: p }: PublicProfileCardProps) {
  const area = [p.city, p.province].filter(Boolean).join(", ");
  return (
    <section className="public-profile" data-testid="public-profile" aria-labelledby="public-profile-title">
      <h2 id="public-profile-title">{T.verify.profileTitle}</h2>
      <p className="public-profile-note" data-testid="public-profile-note">
        {T.verify.profileNote}
      </p>
      <dl>
        <Row label={T.verify.profileName} testId="public-profile-name">
          {p.businessName}
        </Row>
        {p.businessType && (
          <Row label={T.verify.profileType} testId="public-profile-type">
            {T.profile.businessTypes[p.businessType] ?? p.businessType}
          </Row>
        )}
        {area && (
          <Row label={T.verify.profileArea} testId="public-profile-area">
            {area}
          </Row>
        )}
        {p.description && (
          <Row label={T.verify.profileDescription} testId="public-profile-description">
            <span className="description">{p.description}</span>
          </Row>
        )}
        {p.phone && (
          <Row label={T.verify.profilePhone} testId="public-profile-phone">
            {p.phone}
          </Row>
        )}
        {p.publicEmail && (
          <Row label={T.verify.profileEmail} testId="public-profile-email">
            {p.publicEmail}
          </Row>
        )}
        {p.instagram && (
          <Row label={T.verify.profileInstagram} testId="public-profile-instagram">
            <a href={`https://www.instagram.com/${encodeURIComponent(p.instagram)}/`} target="_blank" rel="noopener noreferrer nofollow">
              @{p.instagram}
            </a>
          </Row>
        )}
        {p.website && (
          <Row label={T.verify.profileWebsite} testId="public-profile-website">
            <a href={p.website} target="_blank" rel="noopener noreferrer nofollow ugc">
              {p.website}
            </a>
          </Row>
        )}
      </dl>
      {p.hasLocation && p.city && (
        <div className="city-map" data-testid="public-profile-map">
          <CityPin />
          <div>
            <p>
              <strong>{T.verify.profileMapTitle}:</strong> {area}
            </p>
            <p>
              <a href={cityMapUrl(p.city, p.province)} target="_blank" rel="noopener noreferrer" data-testid="public-profile-map-link">
                {T.verify.profileMapLink}
              </a>
            </p>
            <p className="hint">{T.verify.profileMapNote}</p>
          </div>
        </div>
      )}
    </section>
  );
}
