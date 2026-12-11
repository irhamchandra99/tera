/**
 * Business profile form (TASKS langkah B3): pure validation, normalization, and completeness.
 * The same limits are enforced by the database (migration 0010); this module gives friendly
 * messages before the request is sent. No hashing here: the profile is never hashed.
 */
import type { BusinessRow, BusinessType } from "@/lib/supabase/database.types";
import { T } from "@/lib/text";

export const BUSINESS_TYPES: readonly BusinessType[] = ["kuliner", "kriya", "fesyen", "jasa", "perdagangan", "lainnya"];

/** Form state: every input as typed, plus the toggle. */
export interface ProfileValues {
  name: string;
  businessType: string;
  description: string;
  foundedYear: string;
  employeeCount: string;
  nib: string;
  address: string;
  city: string;
  province: string;
  latitude: string;
  longitude: string;
  phone: string;
  publicEmail: string;
  instagram: string;
  website: string;
  publicProfile: boolean;
}

export type ProfileField = Exclude<keyof ProfileValues, "publicProfile">;
export type ProfileErrors = Partial<Record<ProfileField | "coordinates", string>>;

/** Columns written to businesses (names as in the database). */
export type ProfileData = Pick<
  BusinessRow,
  | "name"
  | "business_type"
  | "description"
  | "founded_year"
  | "employee_count"
  | "nib"
  | "address"
  | "city"
  | "province"
  | "latitude"
  | "longitude"
  | "phone"
  | "public_email"
  | "instagram"
  | "website"
  | "public_profile"
>;

export const EMPTY_PROFILE: ProfileValues = {
  name: "",
  businessType: "",
  description: "",
  foundedYear: "",
  employeeCount: "",
  nib: "",
  address: "",
  city: "",
  province: "",
  latitude: "",
  longitude: "",
  phone: "",
  publicEmail: "",
  instagram: "",
  website: "",
  publicProfile: false,
};

// Same patterns as the checks in migration 0010 (ASCII ranges only).
const PHONE = /^\+?[0-9]{8,15}$/;
const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
const INSTAGRAM = /^[A-Za-z0-9._]{1,30}$/;
const WEBSITE = /^https:\/\/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]{1,5})?([/?#][!-~]*)?$/;
const NIB = /^[0-9]{13}$/;
const INTEGER = /^[0-9]+$/;
const DECIMAL = /^-?[0-9]{1,3}(\.[0-9]+)?$/;

/** NFC, every run of whitespace (and control characters) to one space, trimmed. */
export function cleanText(value: string): string {
  return value.normalize("NFC").replace(/[\s\u0000-\u001f\u007f]+/gu, " ").trim();
}

/** Multi-line text: keeps line breaks (at most two in a row), trims each line. */
export function cleanMultiline(value: string): string {
  return value
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .split("\n")
      .map((line) => line.replace(/[\s\u0000-\u001f\u007f]+/gu, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** "0812-3456 7890" and "(+62) 812..." become digits with an optional leading +. */
export function normalizePhone(value: string): string {
  const trimmed = value.trim();
  const plus = trimmed.startsWith("+") || trimmed.startsWith("(+");
  const digits = trimmed.replace(/[\s().-]/g, "").replace(/^\+/, "");
  return digits === "" ? "" : `${plus ? "+" : ""}${digits}`;
}

/** "@kedaisenja", "instagram.com/kedaisenja/" and "kedaisenja" all become "kedaisenja". */
export function normalizeInstagram(value: string): string {
  let v = value.trim();
  const m = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)\/?(?:[?#].*)?$/i.exec(v);
  if (m) v = m[1] ?? "";
  return v.replace(/^@/, "");
}

/** Rounds a coordinate to 6 decimals (the numeric(9,6) column), as text. */
export function formatCoordinate(value: number): string {
  return (Math.round(value * 1e6) / 1e6).toFixed(6);
}

function nullIfEmpty(value: string): string | null {
  return value === "" ? null : value;
}

/** Current year in Asia/Jakarta (upper bound of founded_year, same as the database check). */
export function jakartaYear(now: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric" }).format(now));
}

export function validateProfile(
  v: ProfileValues,
  currentYear: number = jakartaYear(),
): { ok: true; data: ProfileData } | { ok: false; errors: ProfileErrors } {
  const errors: ProfileErrors = {};
  const e = T.profile.errors;

  const name = cleanText(v.name);
  if (!name) errors.name = e.nameRequired;
  else if (name.length > 100) errors.name = e.nameTooLong;

  const businessType = v.businessType.trim();
  if (businessType !== "" && !BUSINESS_TYPES.includes(businessType as BusinessType)) errors.businessType = e.businessType;

  const description = cleanMultiline(v.description);
  if ([...description].length > 500) errors.description = e.descriptionTooLong;

  let foundedYear: number | null = null;
  const fy = v.foundedYear.trim();
  if (fy !== "") {
    const n = INTEGER.test(fy) ? Number(fy) : NaN;
    if (!Number.isSafeInteger(n) || n < 1900 || n > currentYear) errors.foundedYear = e.foundedYear(currentYear);
    else foundedYear = n;
  }

  let employeeCount: number | null = null;
  const ec = v.employeeCount.trim().replace(/\./g, "");
  if (ec !== "") {
    const n = INTEGER.test(ec) ? Number(ec) : NaN;
    if (!Number.isSafeInteger(n) || n < 0 || n > 1_000_000) errors.employeeCount = e.employeeCount;
    else employeeCount = n;
  }

  const nib = v.nib.replace(/[\s.-]/g, "");
  if (nib !== "" && !NIB.test(nib)) errors.nib = e.nib;

  const address = cleanText(v.address);
  if ([...address].length > 300) errors.address = e.addressTooLong;
  const city = cleanText(v.city);
  if ([...city].length > 100) errors.city = e.cityTooLong;
  const province = cleanText(v.province);
  if ([...province].length > 100) errors.province = e.provinceTooLong;

  // Coordinates: both or neither, within range (database: numeric(9,6) and pair check).
  let latitude: number | null = null;
  let longitude: number | null = null;
  const lat = v.latitude.trim();
  const lng = v.longitude.trim();
  if (lat !== "" || lng !== "") {
    const a = DECIMAL.test(lat) ? Number(lat) : NaN;
    const b = DECIMAL.test(lng) ? Number(lng) : NaN;
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < -90 || a > 90 || b < -180 || b > 180) {
      errors.coordinates = e.coordinates;
    } else {
      latitude = Number(formatCoordinate(a));
      longitude = Number(formatCoordinate(b));
    }
  }

  const phone = normalizePhone(v.phone);
  if (phone !== "" && !PHONE.test(phone)) errors.phone = e.phone;

  const publicEmail = v.publicEmail.trim();
  if (publicEmail !== "" && (publicEmail.length > 254 || !EMAIL.test(publicEmail))) errors.publicEmail = e.publicEmail;

  const instagram = normalizeInstagram(v.instagram);
  if (instagram !== "" && !INSTAGRAM.test(instagram)) errors.instagram = e.instagram;

  const website = v.website.trim();
  if (website !== "" && !isSafeHttpsUrl(website)) errors.website = e.website;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: {
      name,
      business_type: nullIfEmpty(businessType) as BusinessType | null,
      description: nullIfEmpty(description),
      founded_year: foundedYear,
      employee_count: employeeCount,
      nib: nullIfEmpty(nib),
      address: nullIfEmpty(address),
      city: nullIfEmpty(city),
      province: nullIfEmpty(province),
      latitude,
      longitude,
      phone: nullIfEmpty(phone),
      public_email: nullIfEmpty(publicEmail),
      instagram: nullIfEmpty(instagram),
      website: nullIfEmpty(website),
      public_profile: v.publicProfile,
    },
  };
}

/** https only, ASCII host, no spaces or control characters (same rule as the database check). */
export function isSafeHttpsUrl(value: string): boolean {
  if (value.length > 200 || !WEBSITE.test(value)) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** Form values from a businesses row (null becomes ""). */
export function profileToValues(row: Partial<ProfileData>): ProfileValues {
  const s = (x: string | number | null | undefined) => (x === null || x === undefined ? "" : String(x));
  return {
    name: s(row.name),
    businessType: s(row.business_type),
    description: s(row.description),
    foundedYear: s(row.founded_year),
    employeeCount: s(row.employee_count),
    nib: s(row.nib),
    address: s(row.address),
    city: s(row.city),
    province: s(row.province),
    latitude: row.latitude === null || row.latitude === undefined ? "" : formatCoordinate(Number(row.latitude)),
    longitude: row.longitude === null || row.longitude === undefined ? "" : formatCoordinate(Number(row.longitude)),
    phone: s(row.phone),
    publicEmail: s(row.public_email),
    instagram: s(row.instagram),
    website: s(row.website),
    publicProfile: row.public_profile === true,
  };
}

/** Items counted by the completeness meter. NIB is optional and not counted. */
export const COMPLETENESS_ITEMS = [
  "name",
  "businessType",
  "description",
  "foundedYear",
  "employeeCount",
  "address",
  "city",
  "province",
  "location",
  "phone",
  "online",
] as const;
export type CompletenessItem = (typeof COMPLETENESS_ITEMS)[number];

/** Simple completeness: share of filled items, rounded down to a whole percent. */
export function profileCompleteness(v: ProfileValues): { percent: number; missing: CompletenessItem[] } {
  const filled = (x: string) => x.trim() !== "";
  const has: Record<CompletenessItem, boolean> = {
    name: filled(v.name),
    businessType: filled(v.businessType),
    description: filled(v.description),
    foundedYear: filled(v.foundedYear),
    employeeCount: filled(v.employeeCount),
    address: filled(v.address),
    city: filled(v.city),
    province: filled(v.province),
    location: filled(v.latitude) && filled(v.longitude),
    phone: filled(v.phone),
    online: filled(v.publicEmail) || filled(v.instagram) || filled(v.website),
  };
  const missing = COMPLETENESS_ITEMS.filter((k) => !has[k]);
  const percent = Math.floor(((COMPLETENESS_ITEMS.length - missing.length) * 100) / COMPLETENESS_ITEMS.length);
  return { percent, missing };
}

/** Message for a failed browser geolocation request (GeolocationPositionError.code). */
export function geolocationMessage(code: number | "unsupported" | "insecure"): string {
  const g = T.profile.geo;
  if (code === "unsupported") return g.unsupported;
  if (code === "insecure") return g.insecure;
  if (code === 1) return g.denied;
  if (code === 3) return g.timeout;
  return g.unavailable;
}
