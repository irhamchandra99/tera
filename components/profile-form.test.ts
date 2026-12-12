/** Tes render halaman Profil usaha (Fase 5.4): data-testid tetap, wadah peta kosong, checkbox asli. */
import { createElement, createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EMPTY_PROFILE, profileCompleteness, type ProfileValues } from "@/lib/client/profile-form";
import { T } from "@/lib/text";
import { ProfileForm, type ProfileFormProps } from "./ProfileForm";

const noop = () => {};
const map = { status: "ready" as const, tilesFailed: false, locating: false, geoMessage: null, onLocateMe: noop, onClear: noop };

const render = (values: Partial<ProfileValues> = {}, over: Partial<ProfileFormProps> = {}) => {
  const v = { ...EMPTY_PROFILE, ...values };
  return renderToStaticMarkup(
    createElement(ProfileForm, {
      values: v,
      errors: {},
      saving: false,
      error: null,
      saved: false,
      completeness: profileCompleteness(v),
      map,
      mapContainerRef: createRef<HTMLDivElement>(),
      onChange: noop,
      onPublicChange: noop,
      onSubmit: noop,
      ...over,
    }),
  );
};
const has = (html: string, id: string) => html.includes(`data-testid="${id}"`);

describe("ProfileForm", () => {
  it("semua isian dan bagian halaman tetap punya data-testid", () => {
    const html = render();
    const fields = ["name", "businessType", "description", "foundedYear", "employeeCount", "nib", "address", "city", "province", "phone", "publicEmail", "instagram", "website"];
    for (const f of fields) expect(has(html, `profile-${f}`), f).toBe(true);
    for (const id of ["profile-form", "profile-completeness", "profile-completeness-missing", "profile-map-block", "profile-map", "profile-coordinates", "profile-locate", "profile-public-toggle", "profile-public-help", "profile-submit"])
      expect(has(html, id), id).toBe(true);
    expect(has(html, "profile-clear-location")).toBe(false);
  });

  it("elemen peta tidak punya anak React, juga saat memuat; gagal memuat diganti pesan", () => {
    expect(render()).toMatch(/data-testid="profile-map"><\/div>/);
    const loading = render({}, { map: { ...map, status: "loading" } });
    expect(loading).toMatch(/data-testid="profile-map"><\/div>/);
    expect(loading).toContain(T.profile.mapLoading);
    const failed = render({}, { map: { ...map, status: "failed" } });
    expect(has(failed, "profile-map")).toBe(false);
    expect(has(failed, "profile-map-failed")).toBe(true);
    expect(has(failed, "profile-submit")).toBe(true);
  });

  it("profil publik memakai checkbox asli yang terhubung dengan labelnya", () => {
    expect(render()).toMatch(/<input id="profile-public" type="checkbox"[^>]*data-testid="profile-public-toggle"/);
    expect(render()).toContain('<label for="profile-public">');
    expect(render()).not.toContain("profile-public is-on");
    expect(render({ publicProfile: true })).toMatch(/<input id="profile-public" type="checkbox"[^>]*checked=""/);
  });

  it("placeholder hanya di kolom opsional; nama usaha tetap tanpa contoh", () => {
    const html = render();
    for (const text of Object.values(T.profile.placeholders)) expect(html, text).toContain(`placeholder="${text}"`);
    expect(html.match(/placeholder=/g)).toHaveLength(Object.keys(T.profile.placeholders).length);
    expect(html).toContain(T.profile.introOptional);
  });

  it("warna bar kelengkapan: batas 40% dan 80%", () => {
    const at = (percent: number) => render({}, { completeness: { percent, missing: [] } });
    for (const [percent, level] of [[0, "is-low"], [39, "is-low"], [40, "is-mid"], [79, "is-mid"], [80, "is-high"], [100, "is-high"]] as const) {
      expect(at(percent)).toContain(`profile-completeness ${level}" data-testid="profile-completeness" data-percent="${percent}"`);
    }
  });

  it("galat per kolom, hasil simpan, dan tombol hapus titik", () => {
    const html = render({ latitude: "-7.795600", longitude: "110.369500" }, { errors: { nib: T.profile.errors.nib }, saved: true });
    expect(has(html, "error-profile-nib")).toBe(true);
    expect(has(html, "profile-saved")).toBe(true);
    expect(has(html, "profile-clear-location")).toBe(true);
    expect(html).toContain("-7.795600");
  });
});
