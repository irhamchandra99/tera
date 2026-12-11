import { describe, expect, it } from "vitest";
import { DEMO_PROFILE } from "@/scripts/demo-profile.mjs";
import { T } from "@/lib/text";
import {
  EMPTY_PROFILE,
  geolocationMessage,
  isSafeHttpsUrl,
  normalizeInstagram,
  normalizePhone,
  profileCompleteness,
  profileToValues,
  validateProfile,
  type ProfileValues,
} from "./profile-form";

const YEAR = 2026;
const base: ProfileValues = { ...EMPTY_PROFILE, name: "Warung Senja" };
const check = (over: Partial<ProfileValues>) => validateProfile({ ...base, ...over }, YEAR);
const errorOf = (over: Partial<ProfileValues>) => {
  const r = check(over);
  return r.ok ? null : r.errors;
};

describe("validasi profil usaha", () => {
  it("hanya nama: sah, kolom lain null, toggle bawaan mati", () => {
    expect(check({})).toEqual({
      ok: true,
      data: {
        name: "Warung Senja",
        business_type: null,
        description: null,
        founded_year: null,
        employee_count: null,
        nib: null,
        address: null,
        city: null,
        province: null,
        latitude: null,
        longitude: null,
        phone: null,
        public_email: null,
        instagram: null,
        website: null,
        public_profile: false,
      },
    });
  });

  it("profil lengkap dinormalkan", () => {
    const r = check({
      name: "  Warung   Senja ",
      businessType: "kuliner",
      description: "  Kopi  dan\r\n\r\n\r\nkue \t rumahan  ",
      foundedYear: "2020",
      employeeCount: "1.200",
      nib: "1234 5678 90123",
      address: " Jl. Mawar   No. 3 ",
      city: "Sleman",
      province: "DI Yogyakarta",
      latitude: "-7.7956001",
      longitude: "110.36949",
      phone: "0812-3456 7890",
      publicEmail: " halo@warung.id ",
      instagram: "https://www.instagram.com/warung.senja/",
      website: "https://warung.id/menu?x=1",
      publicProfile: true,
    });
    expect(r).toMatchObject({
      ok: true,
      data: {
        name: "Warung Senja",
        business_type: "kuliner",
        description: "Kopi dan\n\nkue rumahan",
        founded_year: 2020,
        employee_count: 1200,
        nib: "1234567890123",
        address: "Jl. Mawar No. 3",
        latitude: -7.7956,
        longitude: 110.36949,
        phone: "081234567890",
        public_email: "halo@warung.id",
        instagram: "warung.senja",
        website: "https://warung.id/menu?x=1",
        public_profile: true,
      },
    });
  });

  it("nama wajib dan maksimal 100", () => {
    expect(errorOf({ name: "   " })?.name).toBe(T.profile.errors.nameRequired);
    expect(errorOf({ name: "x".repeat(101) })?.name).toBe(T.profile.errors.nameTooLong);
  });

  it("jenis usaha hanya dari daftar", () => {
    for (const t of ["kuliner", "kriya", "fesyen", "jasa", "perdagangan", "lainnya"]) expect(check({ businessType: t }).ok).toBe(true);
    for (const t of ["Kuliner", "makanan", " "]) {
      if (t.trim() === "") continue;
      expect(errorOf({ businessType: t })?.businessType).toBe(T.profile.errors.businessType);
    }
  });

  it("batas panjang deskripsi 500, alamat 300, kota dan provinsi 100 (dihitung per karakter)", () => {
    expect(check({ description: "é".repeat(500) }).ok).toBe(true);
    expect(errorOf({ description: "a".repeat(501) })?.description).toBe(T.profile.errors.descriptionTooLong);
    expect(check({ address: "a".repeat(300) }).ok).toBe(true);
    expect(errorOf({ address: "a".repeat(301) })?.address).toBe(T.profile.errors.addressTooLong);
    expect(errorOf({ city: "a".repeat(101) })?.city).toBe(T.profile.errors.cityTooLong);
    expect(errorOf({ province: "a".repeat(101) })?.province).toBe(T.profile.errors.provinceTooLong);
  });

  it("tahun berdiri 1900 sampai tahun berjalan", () => {
    expect(check({ foundedYear: "1900" }).ok).toBe(true);
    expect(check({ foundedYear: String(YEAR) }).ok).toBe(true);
    for (const y of ["1899", String(YEAR + 1), "20a0", "2020.5", "-2000"]) {
      expect(errorOf({ foundedYear: y })?.foundedYear).toBe(T.profile.errors.foundedYear(YEAR));
    }
  });

  it("jumlah karyawan bilangan bulat >= 0", () => {
    expect(check({ employeeCount: "0" })).toMatchObject({ ok: true, data: { employee_count: 0 } });
    for (const n of ["-1", "1,5", "abc"]) expect(errorOf({ employeeCount: n })?.employeeCount).toBe(T.profile.errors.employeeCount);
  });

  it("koordinat: keduanya atau tidak sama sekali, dalam rentang", () => {
    expect(check({ latitude: "90", longitude: "-180" }).ok).toBe(true);
    for (const [lat, lng] of [
      ["-7.79", ""],
      ["", "110.3"],
      ["90.1", "0"],
      ["0", "180.5"],
      ["abc", "1"],
      ["1e2", "1"],
    ]) {
      expect(errorOf({ latitude: lat, longitude: lng })?.coordinates).toBe(T.profile.errors.coordinates);
    }
  });

  it("telepon hanya digit dan + di depan (spasi dan tanda hubung dibuang)", () => {
    expect(normalizePhone("+62 812-3456-7890")).toBe("+6281234567890");
    expect(normalizePhone("(+62) 812 3456")).toBe("+628123456");
    expect(check({ phone: "+62 812 3456 7890" })).toMatchObject({ ok: true, data: { phone: "+6281234567890" } });
    for (const p of ["0812abc", "1234567", "+1234567890123456", "08 12+34"]) expect(errorOf({ phone: p })?.phone).toBe(T.profile.errors.phone);
    // Unicode digits are not digits here (database check uses [0-9]).
    expect(errorOf({ phone: "０８１２３４５６７８９" })?.phone).toBe(T.profile.errors.phone);
  });

  it("email publik", () => {
    expect(check({ publicEmail: "a.b+c@sub.usaha.co.id" }).ok).toBe(true);
    for (const m of ["bukan-email", "a@b", "a b@c.id", "a@b.c", "<script>@x.id"]) expect(errorOf({ publicEmail: m })?.publicEmail).toBe(T.profile.errors.publicEmail);
  });

  it("instagram: nama akun saja, tanpa @", () => {
    expect(normalizeInstagram("@kedai_senja")).toBe("kedai_senja");
    expect(normalizeInstagram("instagram.com/kedai.senja")).toBe("kedai.senja");
    for (const h of ["kedai senja", "a".repeat(31), "kedai/senja", "javascript:alert(1)"]) expect(errorOf({ instagram: h })?.instagram).toBe(T.profile.errors.instagram);
  });

  it("situs web hanya https", () => {
    expect(isSafeHttpsUrl("https://usaha.id")).toBe(true);
    expect(isSafeHttpsUrl("https://usaha.id:8443/a/b?c=d#e")).toBe(true);
    for (const u of [
      "http://usaha.id",
      "javascript:alert(1)",
      "https://",
      "https://localhost",
      "https://usaha.id/a b",
      "https://usaha.id/a\nb",
      "HTTPS://usaha.id",
      "//usaha.id",
      "https://usaha.id\" onmouseover=\"x",
      `https://${"a".repeat(200)}.id`,
    ]) {
      expect(isSafeHttpsUrl(u)).toBe(false);
      expect(errorOf({ website: u })?.website).toBe(T.profile.errors.website);
    }
  });

  it("NIB 13 digit (spasi dan titik dibuang)", () => {
    expect(check({ nib: "1234567890123" }).ok).toBe(true);
    for (const n of ["123", "12345678901234", "12345678901a3"]) expect(errorOf({ nib: n })?.nib).toBe(T.profile.errors.nib);
  });
});

describe("kelengkapan profil", () => {
  it("0% kosong, naik per isian, 100% lengkap; NIB tidak dihitung", () => {
    expect(profileCompleteness(EMPTY_PROFILE)).toMatchObject({ percent: 0 });
    const one = profileCompleteness({ ...EMPTY_PROFILE, name: "A" });
    expect(one.percent).toBe(9);
    expect(one.missing).not.toContain("name");
    expect(profileCompleteness({ ...EMPTY_PROFILE, name: "A", nib: "1234567890123" }).percent).toBe(9);
    // Location counts only with both coordinates; any online contact counts once.
    expect(profileCompleteness({ ...EMPTY_PROFILE, latitude: "1" }).missing).toContain("location");
    expect(profileCompleteness({ ...EMPTY_PROFILE, instagram: "x" }).missing).not.toContain("online");
  });

  it("profil demo seed lengkap 100%", () => {
    const v = profileToValues({ name: "Kedai & Kriya Senja (data contoh)", ...DEMO_PROFILE });
    expect(profileCompleteness(v)).toEqual({ percent: 100, missing: [] });
  });
});

describe("profil demo (scripts/demo-profile.mjs)", () => {
  it("lolos validasi yang sama dengan form dan nilainya tidak berubah", () => {
    const v = profileToValues({ name: "Kedai & Kriya Senja (data contoh)", ...DEMO_PROFILE });
    const r = validateProfile(v, YEAR);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toEqual({ name: "Kedai & Kriya Senja (data contoh)", ...DEMO_PROFILE });
  });

  it("Yogyakarta, koordinat sekitar -7.7956, 110.3695, tampil publik, berlabel data contoh", () => {
    expect(DEMO_PROFILE.city).toBe("Yogyakarta");
    expect(Math.abs((DEMO_PROFILE.latitude ?? 0) - -7.7956)).toBeLessThan(0.01);
    expect(Math.abs((DEMO_PROFILE.longitude ?? 0) - 110.3695)).toBeLessThan(0.01);
    expect(DEMO_PROFILE.public_profile).toBe(true);
    expect(DEMO_PROFILE.description).toMatch(/data contoh/i);
    expect(DEMO_PROFILE.address).toMatch(/contoh/i);
    expect(DEMO_PROFILE.public_email).toMatch(/@example\.com$/);
  });
});

describe("pesan lokasi browser", () => {
  it("izin ditolak, tidak tersedia, waktu habis, tidak didukung, tidak aman", () => {
    expect(geolocationMessage(1)).toBe(T.profile.geo.denied);
    expect(geolocationMessage(2)).toBe(T.profile.geo.unavailable);
    expect(geolocationMessage(3)).toBe(T.profile.geo.timeout);
    expect(geolocationMessage("unsupported")).toBe(T.profile.geo.unsupported);
    expect(geolocationMessage("insecure")).toBe(T.profile.geo.insecure);
  });
});
