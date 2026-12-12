/**
 * Business profile form with map and completeness meter (TASKS langkah B3). Display only:
 * values, errors, map state, and actions come from props (lib/client/use-profile.ts and
 * use-leaflet-map.ts). The map container is a ref filled by the Leaflet hook.
 */
import type { FormEvent, ReactNode, RefObject } from "react";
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

/** Ikon garis buatan sendiri (jalur dari docs/mockup/Profil.dc.html). */
function Icon({ size = 20, strokeWidth = 1.7, children }: { size?: number; strokeWidth?: number; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Kartu form: ikon, judul, keterangan singkat, lalu kisi dua kolom. */
function FormCard({ id, title, help, icon, children }: { id: string; title: string; help?: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="profile-card" aria-labelledby={id}>
      <div className="profile-card-head">
        <span className="profile-card-icon">
          <Icon>{icon}</Icon>
        </span>
        <div>
          <h2 id={id}>{title}</h2>
          {help && <p>{help}</p>}
        </div>
      </div>
      <div className="profile-fields">{children}</div>
    </section>
  );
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
  wide?: boolean;
  prefix?: string;
}) {
  const input = (
    <input
      type={p.type ?? "text"}
      inputMode={p.inputMode}
      maxLength={p.maxLength}
      autoComplete={p.autoComplete ?? "off"}
      placeholder={T.profile.placeholders[p.field]}
      value={p.value}
      onChange={(e) => p.onChange(p.field, e.target.value)}
      data-testid={`profile-${p.field}`}
    />
  );
  return (
    <label className={p.wide ? "is-wide" : undefined}>
      {p.label}
      {p.prefix ? (
        <span className="input-prefix">
          <span aria-hidden="true">{p.prefix}</span>
          {input}
        </span>
      ) : (
        input
      )}
      {p.help && <small className="hint">{p.help}</small>}
      <FieldError message={p.error} testId={`error-profile-${p.field}`} />
    </label>
  );
}

/** Warna bar: di bawah 40% cokelat, 40-79% kuning tua, mulai 80% hijau. */
function completenessLevel(percent: number): string {
  if (percent < 40) return "is-low";
  return percent < 80 ? "is-mid" : "is-high";
}

export function ProfileCompleteness({ percent, missing }: ProfileFormProps["completeness"]) {
  return (
    <section className={`profile-card profile-completeness ${completenessLevel(percent)}`} data-testid="profile-completeness" data-percent={percent}>
      <div className="completeness-head">
        <h2>{T.profile.completenessTitle}</h2>
        <p className="value">{percent}%</p>
      </div>
      <progress max={100} value={percent} aria-label={T.profile.completeness(percent)} />
      {missing.length === 0 ? (
        <p className="missing-done">{T.profile.completenessDone}</p>
      ) : (
        <div data-testid="profile-completeness-missing">
          <p className="missing-title">{T.profile.completenessMissing}</p>
          <ul className="missing-list">
            {missing.map((m) => (
              <li key={m}>{T.profile.completenessItems[m]}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function UsageCard() {
  return (
    <section className="profile-card">
      <h2>{T.profile.usageTitle}</h2>
      <ul className="usage-list">
        <li>
          <span className="usage-mark">
            <Icon size={14} strokeWidth={2}>
              <path d="M13.5 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8.5Z" />
              <path d="M13.5 3.5v5h5M9 13h6M9 16.5h4" />
            </Icon>
          </span>
          <span>
            <strong>{T.profile.usagePdfTitle}</strong>
            {T.profile.usagePdf}
          </span>
        </li>
        <li>
          <span className="usage-mark">
            <Icon size={14} strokeWidth={2}>
              <path d="M12 3l7 2.8V11c0 4.6-2.9 8.2-7 10-4.1-1.8-7-5.4-7-10V5.8Z" />
              <path d="m8.8 11.9 2.3 2.3 4.2-4.4" />
            </Icon>
          </span>
          <span>
            <strong>{T.profile.usageVerifyTitle}</strong>
            {T.profile.usageVerify}
          </span>
        </li>
        <li>
          <span className="usage-mark">
            <Icon size={14} strokeWidth={2}>
              <rect x="5" y="10.5" width="14" height="10" rx="2" />
              <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
            </Icon>
          </span>
          <span>{T.profile.usageHash}</span>
        </li>
      </ul>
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
    <div className="profile-map-block is-wide" data-testid="profile-map-block" data-map-status={map.status}>
      <p className="profile-map-title">{T.profile.coordinates}</p>
      <small className="hint">{T.profile.coordinatesHelp}</small>
      {map.status === "failed" ? (
        <Notice kind="info" message={T.profile.mapFailed} testId="profile-map-failed" />
      ) : (
        <div className="profile-map-frame">
          {/* Leaflet owns everything inside this element; React renders no children in it. */}
          <div className="profile-map" ref={containerRef} role="region" aria-label={T.profile.mapLabel} data-testid="profile-map" />
          {map.status === "loading" && <p className="profile-map-loading">{T.profile.mapLoading}</p>}
        </div>
      )}
      {map.tilesFailed && <Notice kind="info" message={T.profile.mapTilesFailed} testId="profile-map-tiles-failed" />}
      <div className="profile-map-foot">
        <p data-testid="profile-coordinates">
          {hasPoint ? T.profile.coordinatesValue(values.latitude, values.longitude) : T.profile.coordinatesNone}
        </p>
        <div className="profile-map-actions">
          {hasPoint && (
            <button type="button" onClick={map.onClear} data-testid="profile-clear-location">
              {T.profile.clearLocation}
            </button>
          )}
          <button type="button" onClick={map.onLocateMe} disabled={map.locating} data-testid="profile-locate">
            <Icon size={16} strokeWidth={2}>
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            </Icon>
            {map.locating ? T.profile.locating : T.profile.useMyLocation}
          </button>
        </div>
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
      <div className="page-head">
        <div>
          <h1>{T.profile.title}</h1>
          <p className="page-subtitle">{T.profile.intro}</p>
          <p className="profile-optional">{T.profile.introOptional}</p>
        </div>
      </div>

      <div className="profile-layout">
        <div className="profile-main">
          <FormCard id="profile-basic" title={T.profile.sectionBasic} icon={<path d="M3 9l1.5-5h15L21 9M3 9h18v11H3zM9 20v-6h6v6" />}>
            <TextField field="name" label={T.profile.name} value={v.name} error={e.name} onChange={p.onChange} maxLength={100} autoComplete="organization" wide />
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
            <TextField field="foundedYear" label={T.profile.foundedYear} value={v.foundedYear} error={e.foundedYear} onChange={p.onChange} inputMode="numeric" maxLength={4} />
            <label className="is-wide">
              {T.profile.description}
              <textarea
                rows={3}
                maxLength={600}
                placeholder={T.profile.placeholders.description}
                value={v.description}
                onChange={(ev) => p.onChange("description", ev.target.value)}
                data-testid="profile-description"
              />
              <small className="hint is-count">{T.profile.descriptionHelp([...v.description].length)}</small>
              <FieldError message={e.description} testId="error-profile-description" />
            </label>
            <TextField field="employeeCount" label={T.profile.employeeCount} value={v.employeeCount} error={e.employeeCount} onChange={p.onChange} inputMode="numeric" maxLength={9} />
            <TextField field="nib" label={T.profile.nib} value={v.nib} error={e.nib} onChange={p.onChange} inputMode="numeric" maxLength={20} help={T.profile.nibHelp} />
          </FormCard>

          <FormCard
            id="profile-location"
            title={T.profile.sectionLocation}
            help={T.profile.sectionLocationHelp}
            icon={
              <>
                <path d="M12 21s7-7.5 7-12a7 7 0 10-14 0c0 4.5 7 12 7 12z" />
                <circle cx="12" cy="9" r="2.5" />
              </>
            }
          >
            <TextField field="address" label={T.profile.address} value={v.address} error={e.address} onChange={p.onChange} maxLength={300} help={T.profile.addressHelp} autoComplete="street-address" wide />
            <TextField field="city" label={T.profile.city} value={v.city} error={e.city} onChange={p.onChange} maxLength={100} autoComplete="address-level2" />
            <TextField field="province" label={T.profile.province} value={v.province} error={e.province} onChange={p.onChange} maxLength={100} autoComplete="address-level1" />
            <ProfileMap map={p.map} containerRef={p.mapContainerRef} values={v} error={e.coordinates} />
          </FormCard>

          <FormCard id="profile-contact" title={T.profile.sectionContact} icon={<path d="M4 5h16v14H4zM4 7l8 6 8-6" />}>
            <TextField field="phone" label={T.profile.phone} value={v.phone} error={e.phone} onChange={p.onChange} type="tel" inputMode="tel" maxLength={24} help={T.profile.phoneHelp} autoComplete="tel" />
            <TextField field="publicEmail" label={T.profile.publicEmail} value={v.publicEmail} error={e.publicEmail} onChange={p.onChange} type="email" inputMode="email" maxLength={254} autoComplete="email" />
            <TextField field="instagram" label={T.profile.instagram} value={v.instagram} error={e.instagram} onChange={p.onChange} maxLength={80} help={T.profile.instagramHelp} prefix="@" />
            <TextField field="website" label={T.profile.website} value={v.website} error={e.website} onChange={p.onChange} type="url" inputMode="url" maxLength={200} help={T.profile.websiteHelp} autoComplete="url" />
          </FormCard>

          <section className={`profile-card profile-public${v.publicProfile ? " is-on" : ""}`}>
            <input
              id="profile-public"
              type="checkbox"
              checked={v.publicProfile}
              onChange={(ev) => p.onPublicChange(ev.target.checked)}
              aria-describedby="profile-public-help"
              data-testid="profile-public-toggle"
            />
            <div>
              <h2>
                <label htmlFor="profile-public">{T.profile.publicToggle}</label>
              </h2>
              <p id="profile-public-help" data-testid="profile-public-help">
                {T.profile.publicToggleHelp}
              </p>
            </div>
          </section>

          {(p.error || p.saved) && (
            <div className="profile-messages">
              {p.error && <Notice kind="error" message={p.error} testId="profile-error" />}
              {p.saved && <Notice kind="success" message={T.profile.saved} testId="profile-saved" />}
            </div>
          )}
        </div>

        <div className="profile-side">
          <ProfileCompleteness {...p.completeness} />
          <UsageCard />
          <div className="profile-save">
            <button type="submit" disabled={p.saving} data-testid="profile-submit">
              {p.saving ? T.profile.submitting : T.profile.submit}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
