/** Business profile page (TASKS langkah B3): load, edit, validate, save, browser location. */
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { browserClient } from "@/lib/supabase/browser";
import { T } from "@/lib/text";
import { loadProfile, saveProfile } from "./data";
import {
  EMPTY_PROFILE,
  formatCoordinate,
  geolocationMessage,
  profileCompleteness,
  profileToValues,
  validateProfile,
  type ProfileErrors,
  type ProfileField,
  type ProfileValues,
} from "./profile-form";

export function useProfile(businessId: string, onSaved?: () => void) {
  const [values, setValues] = useState<ProfileValues>(EMPTY_PROFILE);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    loadProfile(browserClient(), businessId).then((res) => {
      if (!active) return;
      if (!res.ok) {
        setLoadError(res.message);
        setStatus("error");
      } else {
        setValues(profileToValues(res.data));
        setStatus("ready");
      }
    });
    return () => {
      active = false;
    };
  }, [businessId, tick]);

  function touched() {
    setSaved(false);
    setError(null);
  }

  function change(field: ProfileField, value: string) {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
    touched();
  }

  function setPublic(on: boolean) {
    setValues((v) => ({ ...v, publicProfile: on }));
    touched();
  }

  /** From a map click or the browser location. */
  function setLocation(lat: number, lng: number) {
    setValues((v) => ({ ...v, latitude: formatCoordinate(lat), longitude: formatCoordinate(lng) }));
    setErrors((e) => ({ ...e, coordinates: undefined }));
    setGeoMessage(null);
    touched();
  }

  function clearLocation() {
    setValues((v) => ({ ...v, latitude: "", longitude: "" }));
    setErrors((e) => ({ ...e, coordinates: undefined }));
    touched();
  }

  function locateMe() {
    setGeoMessage(null);
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setGeoMessage(geolocationMessage("insecure"));
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoMessage(geolocationMessage("unsupported"));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setLocation(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        setLocating(false);
        setGeoMessage(geolocationMessage(err.code));
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const checked = validateProfile(values);
    if (!checked.ok) {
      setErrors(checked.errors);
      setError(null);
      setSaved(false);
      return;
    }
    setSaving(true);
    setError(null);
    const res = await saveProfile(browserClient(), businessId, checked.data);
    setSaving(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setValues(profileToValues(checked.data));
    setSaved(true);
    onSaved?.();
  }

  const completeness = useMemo(() => profileCompleteness(values), [values]);
  const lat = values.latitude === "" ? null : Number(values.latitude);
  const lng = values.longitude === "" ? null : Number(values.longitude);
  const point = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;

  return {
    status,
    loadError: loadError ?? T.profile.loadFailed,
    reload: () => {
      setStatus("loading");
      setTick((t) => t + 1);
    },
    values,
    errors,
    saving,
    error,
    saved,
    completeness,
    point,
    locating,
    geoMessage,
    change,
    setPublic,
    setLocation,
    clearLocation,
    locateMe,
    submit,
  };
}
