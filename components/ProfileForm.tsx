/**
 * Business profile form with map and completeness meter (TASKS langkah B3). Display only:
 * values, errors, map state, and actions come from props (lib/client/use-profile.ts and
 * use-leaflet-map.ts). The map container is a ref filled by the Leaflet hook.
 */
import type { FormEvent, RefObject } from "react";
import { T } from "@/lib/text";
import { BUSINESS_TYPES, type CompletenessItem, type ProfileErrors, type ProfileField, type ProfileValues } from "@/lib/client/profile-form";
import { Notice } from "./Notice";

export interface ProfileMapProps {
  status: "loading" | "ready" | "failed";
  tilesFailed: boolean;
  locating: boolean;
  geoMessage: string | null;
  onLocateMe: () => void;
  onClear: () => void;
}

export interface ProfileFormProps {
  values: ProfileValues;
  errors: ProfileErrors;
  saving: boolean;
  error: string | null;
  saved: boolean;
  completeness: { percent: number; missing: CompletenessItem[] };
  map: ProfileMapProps;
  /** Element Leaflet draws into (kept apart from `map`: refs are not read during render). */
  mapContainerRef: RefObject<HTMLDivElement | null>;
  onChange: (field: ProfileField, value: string) => void;
  onPublicChange: (on: boolean) => void;
  onSubmit: (event: FormEvent) => void;
}

function FieldError({ message, testId }: { message?: string; testId: string }) {
  if (!message) return null;
  return (
    <span className="field-error" data-testid={testId}>
      {message}
    </span>
  );
}

function TextField(p: {
  field: ProfileField;
  label: string;
  value: string;
  error?: string;
  onChange: ProfileFormProps["onChange"];
  help?: string;
  type?: "text" | "email" | "url" | "tel";
  inputMode?: "text" | "numeric" | "tel" | "email" | "url";
  maxLength?: number;
  autoComplete?: string;
}) {
  return (
    <label>
      {p.label}
      <input
        type={p.type ?? "text"}
        inputMode={p.inputMode}
        maxLength={p.maxLength}
        autoComplete={p.autoComplete ?? "off"}
        value={p.value}
        onChange={(e) => p.onChange(p.field, e.target.value)}
        data-testid={`profile-${p.field}`}
      />
      {p.help && <small className="hint">{p.help}</small>}
      <FieldError message={p.error} testId={`error-profile-${p.field}`} />
    </label>
  );
}

export function ProfileCompleteness({ percent, missing }: ProfileFormProps["completeness"]) {
  return (
    <section className="profile-completeness" data-testid="profile-completeness" data-percent={percent}>
      <p>
        <strong>{T.profile.completeness(percent)}</strong>
      </p>
      <progress max={100} value={percent} aria-label={T.profile.completeness(percent)} />
      {missing.length === 0 ? (
        <p className="hint">{T.profile.completenessDone}</p>
      ) : (
        <p className="hint" data-testid="profile-completeness-missing">
          {T.profile.completenessMissing} {missing.map((m) => T.profile.completenessItems[m]).join(", ")}
        </p>
      )}
    </section>
  );
}

function ProfileMap({
  map,
  containerRef,
  values,
  error,
}: {
  map: ProfileMapProps;
  containerRef: RefObject<HTMLDivElement | null>;
  values: ProfileValues;
  error?: string;
}) {
  const hasPoint = values.latitude !== "" && values.longitude !== "";
  return (
    <div className="profile-map-block" data-testid="profile-map-block" data-map-status={map.status}>
      <p>
        <strong>{T.profile.coordinates}</strong>
      </p>
      <small className="hint">{T.profile.coordinatesHelp}</small>
      {map.status === "failed" ? (
        <Notice kind="info" message={T.profile.mapFailed} testId="profile-map-failed" />
      ) : (
        <>
          {map.status === "loading" && <p className="hint">{T.profile.mapLoading}</p>}
          {/* Leaflet owns everything inside this element; React renders no children in it. */}
          <div className="profile-map" ref={containerRef} role="region" aria-label={T.profile.mapLabel} data-testid="profile-map" />
        </>
      )}
      {map.tilesFailed && <Notice kind="info" message={T.profile.mapTilesFailed} testId="profile-map-tiles-failed" />}
      <p data-testid="profile-coordinates">
        {hasPoint ? T.profile.coordinatesValue(values.latitude, values.longitude) : T.profile.coordinatesNone}
      </p>
      <div className="profile-map-actions">
        <button type="button" onClick={map.onLocateMe} disabled={map.locating} data-testid="profile-locate">
          {map.locating ? T.profile.locating : T.profile.useMyLocation}
        </button>
        {hasPoint && (
          <button type="button" onClick={map.onClear} data-testid="profile-clear-location">
            {T.profile.clearLocation}
          </button>
        )}
      </div>
      {map.geoMessage && <Notice kind="error" message={map.geoMessage} testId="profile-geo-error" />}
      <FieldError message={error} testId="error-profile-coordinates" />
    </div>
  );
}

export function ProfileForm(p: ProfileFormProps) {
  const v = p.values;
  const e = p.errors;
  return (
    <form className="profile-form" onSubmit={p.onSubmit} noValidate data-testid="profile-form">
      <h1>{T.profile.title}</h1>
      <p className="hint">{T.profile.intro}</p>
      <ProfileCompleteness {...p.completeness} />

      <fieldset>
        <legend>{T.profile.sectionBasic}</legend>
        <TextField field="name" label={T.profile.name} value={v.name} error={e.name} onChange={p.onChange} maxLength={100} autoComplete="organization" />
        <label>
          {T.profile.businessType}
          <select value={v.businessType} onChange={(ev) => p.onChange("businessType", ev.target.value)} data-testid="profile-businessType">
            <option value="">{T.profile.businessTypeNone}</option>
            {BUSINESS_TYPES.map((t) => (
              <option key={t} value={t}>
                {T.profile.businessTypes[t]}
              </option>
            ))}
          </select>
          <FieldError message={e.businessType} testId="error-profile-businessType" />
        </label>
        <label>
          {T.profile.description}
          <textarea rows={4} maxLength={600} value={v.description} onChange={(ev) => p.onChange("description", ev.target.value)} data-testid="profile-description" />
          <small className="hint">{T.profile.descriptionHelp([...v.description].length)}</small>
          <FieldError message={e.description} testId="error-profile-description" />
        </label>
        <TextField field="foundedYear" label={T.profile.foundedYear} value={v.foundedYear} error={e.foundedYear} onChange={p.onChange} inputMode="numeric" maxLength={4} />
        <TextField field="employeeCount" label={T.profile.employeeCount} value={v.employeeCount} error={e.employeeCount} onChange={p.onChange} inputMode="numeric" maxLength={9} />
        <TextField field="nib" label={T.profile.nib} value={v.nib} error={e.nib} onChange={p.onChange} inputMode="numeric" maxLength={20} help={T.profile.nibHelp} />
      </fieldset>

      <fieldset>
        <legend>{T.profile.sectionLocation}</legend>
        <TextField field="address" label={T.profile.address} value={v.address} error={e.address} onChange={p.onChange} maxLength={300} help={T.profile.addressHelp} autoComplete="street-address" />
        <TextField field="city" label={T.profile.city} value={v.city} error={e.city} onChange={p.onChange} maxLength={100} autoComplete="address-level2" />
        <TextField field="province" label={T.profile.province} value={v.province} error={e.province} onChange={p.onChange} maxLength={100} autoComplete="address-level1" />
        <ProfileMap map={p.map} containerRef={p.mapContainerRef} values={v} error={e.coordinates} />
      </fieldset>

      <fieldset>
        <legend>{T.profile.sectionContact}</legend>
        <TextField field="phone" label={T.profile.phone} value={v.phone} error={e.phone} onChange={p.onChange} type="tel" inputMode="tel" maxLength={24} help={T.profile.phoneHelp} autoComplete="tel" />
        <TextField field="publicEmail" label={T.profile.publicEmail} value={v.publicEmail} error={e.publicEmail} onChange={p.onChange} type="email" inputMode="email" maxLength={254} autoComplete="email" />
        <TextField field="instagram" label={T.profile.instagram} value={v.instagram} error={e.instagram} onChange={p.onChange} maxLength={80} help={T.profile.instagramHelp} />
        <TextField field="website" label={T.profile.website} value={v.website} error={e.website} onChange={p.onChange} type="url" inputMode="url" maxLength={200} help={T.profile.websiteHelp} autoComplete="url" />
      </fieldset>

      <fieldset>
        <legend>{T.profile.sectionPublic}</legend>
        <label className="toggle">
          <input type="checkbox" checked={v.publicProfile} onChange={(ev) => p.onPublicChange(ev.target.checked)} data-testid="profile-public-toggle" />
          {T.profile.publicToggle}
        </label>
        <small className="hint" data-testid="profile-public-help">
          {T.profile.publicToggleHelp}
        </small>
      </fieldset>

      {p.error && <Notice kind="error" message={p.error} testId="profile-error" />}
      {p.saved && <Notice kind="success" message={T.profile.saved} testId="profile-saved" />}
      <button type="submit" disabled={p.saving} data-testid="profile-submit">
        {p.saving ? T.profile.submitting : T.profile.submit}
      </button>
    </form>
  );
}
