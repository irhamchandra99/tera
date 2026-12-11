// Profile of the demo business (TASKS langkah B3), written by scripts/seed-demo.mjs.
// Column names as in public.businesses (migration 0010). Every value is made up: the address,
// phone, email, website, and NIB are placeholders, and the texts say "data contoh" where a reader
// could take them for real. The NIB and coordinates never reach the PDF or the public page.
export const DEMO_PROFILE = Object.freeze({
  business_type: "kuliner",
  description:
    "Data contoh untuk demo Tera. Kedai kopi kecil di Yogyakarta yang juga menjual kerajinan anyaman dan kain tenun dari perajin sekitar.",
  founded_year: 2021,
  employee_count: 4,
  nib: "0000000000000",
  address: "Jl. Contoh Senja No. 12, Gondokusuman (alamat contoh)",
  city: "Yogyakarta",
  province: "DI Yogyakarta",
  latitude: -7.7956,
  longitude: 110.3695,
  phone: "+620000000000",
  public_email: "kedai-senja@example.com",
  instagram: "kedaisenja.contoh",
  website: "https://example.com/kedai-senja",
  public_profile: true,
});
