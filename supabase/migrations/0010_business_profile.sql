-- Business profile (TASKS langkah B3, 11 Dec 2026; SPEC 4 and 6.1).
-- Every new column is nullable (public_profile has a default), so code already running in
-- production keeps working: it neither reads nor writes these columns.
--
-- None of these columns is hashed (SPEC 3.0). The monthly PDF prints part of the profile
-- (type, address, city, contacts; never coordinates or NIB) and fileHash freezes what was
-- printed. The public verification page shows a smaller part only when public_profile = true,
-- and never NIB, the full address, or the exact coordinates (SPEC 6.1).
--
-- Checks use literal characters and [0-9] / [A-Za-z] ranges only, never \d, \w, \s, or
-- [[:...:]] classes (SPEC 4.1: the database uses an ICU locale, where \d also matches
-- non-ASCII digits).
--
-- Row Level Security is unchanged: 0003 already limits SELECT, INSERT, and UPDATE on
-- businesses to owner_id = auth.uid() (USING and WITH CHECK), and authenticated has no DELETE.
-- New columns are covered by the same policies and the existing table-level UPDATE grant.

alter table public.businesses
  add column business_type text,
  add column description text,
  add column founded_year integer,
  add column address text,
  add column city text,
  add column province text,
  add column latitude numeric(9, 6),
  add column longitude numeric(9, 6),
  add column phone text,
  add column public_email text,
  add column instagram text,
  add column website text,
  add column employee_count integer,
  add column nib text,
  add column public_profile boolean not null default false;

alter table public.businesses
  add constraint businesses_business_type_check
    check (business_type is null or business_type in ('kuliner', 'kriya', 'fesyen', 'jasa', 'perdagangan', 'lainnya')),
  add constraint businesses_description_check
    check (description is null or char_length(description) between 1 and 500),
  -- Upper bound is the current year in Asia/Jakarta. now() is not immutable, but the bound only
  -- grows over time, so a row that passed the check never becomes invalid later.
  add constraint businesses_founded_year_check
    check (founded_year is null or (founded_year >= 1900
      and founded_year <= extract(year from (now() at time zone 'Asia/Jakarta'))::integer)),
  add constraint businesses_address_check
    check (address is null or char_length(address) between 1 and 300),
  add constraint businesses_city_check
    check (city is null or char_length(city) between 1 and 100),
  add constraint businesses_province_check
    check (province is null or char_length(province) between 1 and 100),
  add constraint businesses_latitude_check
    check (latitude is null or latitude between -90 and 90),
  add constraint businesses_longitude_check
    check (longitude is null or longitude between -180 and 180),
  -- Both coordinates or neither.
  add constraint businesses_coordinates_pair_check
    check ((latitude is null) = (longitude is null)),
  -- Digits with an optional leading +, 8 to 15 digits (E.164 length).
  add constraint businesses_phone_check
    check (phone is null or phone ~ '^[+]?[0-9]{8,15}$'),
  add constraint businesses_public_email_check
    check (public_email is null or (char_length(public_email) <= 254
      and public_email ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+([.][A-Za-z0-9-]+)*[.][A-Za-z]{2,}$')),
  -- Instagram username without @ (letters, digits, dot, underscore; at most 30).
  add constraint businesses_instagram_check
    check (instagram is null or instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  -- https only; host of ASCII letters, digits, dot, and hyphen; the rest printable ASCII
  -- without spaces (! to ~).
  add constraint businesses_website_check
    check (website is null or (char_length(website) <= 200
      and website ~ '^https://[A-Za-z0-9-]+([.][A-Za-z0-9-]+)+(:[0-9]{1,5})?([/?#][!-~]*)?$')),
  add constraint businesses_employee_count_check
    check (employee_count is null or employee_count between 0 and 1000000),
  -- Nomor Induk Berusaha (OSS): 13 digits.
  add constraint businesses_nib_check
    check (nib is null or nib ~ '^[0-9]{13}$');

comment on column public.businesses.business_type is
  'Jenis usaha: kuliner | kriya | fesyen | jasa | perdagangan | lainnya. Tidak di-hash.';
comment on column public.businesses.nib is
  'Nomor Induk Berusaha. Tidak pernah tampil di halaman publik dan tidak dicetak di PDF.';
comment on column public.businesses.latitude is
  'Koordinat lokasi usaha. Tidak dicetak di PDF dan tidak pernah tampil di halaman publik.';
comment on column public.businesses.public_profile is
  'true: halaman verifikasi publik menampilkan sebagian profil (SPEC 6.1). Bawaan false.';
