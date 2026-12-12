"use client";
/**
 * /profile (TASKS langkah B3): business profile form, map, completeness, public toggle.
 * Login is enforced by the (app) layout; the business id comes from the database (useApp).
 * Leaflet's stylesheet is imported here; its script is loaded in the browser only
 * (lib/client/use-leaflet-map.ts).
 */
import "leaflet/dist/leaflet.css";
import { Notice } from "@/components/Notice";
import { ProfileForm } from "@/components/ProfileForm";
import { useApp } from "@/lib/client/app-context";
import { useLeafletMap } from "@/lib/client/use-leaflet-map";
import { useProfile } from "@/lib/client/use-profile";
import { T } from "@/lib/text";

export default function ProfilePage() {
  const { business, reloadBusiness } = useApp();
  const profile = useProfile(business.id, reloadBusiness);
  const map = useLeafletMap(profile.status === "ready", profile.point, profile.setLocation);

  if (profile.status === "error") {
    return (
      <section className="profile-page" data-testid="profile-page">
        <h1>{T.profile.title}</h1>
        <Notice kind="error" message={profile.loadError} testId="profile-load-error" />
        <button type="button" onClick={profile.reload}>
          {T.common.retry}
        </button>
      </section>
    );
  }
  if (profile.status === "loading") {
    return (
      <section className="profile-page" data-testid="profile-page">
        <h1>{T.profile.title}</h1>
        <p className="loading-card" data-testid="profile-loading">
          {T.common.loading}
        </p>
      </section>
    );
  }
  return (
    <section className="profile-page" data-testid="profile-page">
      <ProfileForm
        values={profile.values}
        errors={profile.errors}
        saving={profile.saving}
        error={profile.error}
        saved={profile.saved}
        completeness={profile.completeness}
        mapContainerRef={map.containerRef}
        map={{
          status: map.status,
          tilesFailed: map.tilesFailed,
          locating: profile.locating,
          geoMessage: profile.geoMessage,
          onLocateMe: profile.locateMe,
          onClear: profile.clearLocation,
        }}
        onChange={profile.change}
        onPublicChange={profile.setPublic}
        onSubmit={profile.submit}
      />
    </section>
  );
}
