// Seeds the demo account with 12 months of sample data (SPEC 17, BR-12).
// Usage: npm run db:seed              create demo user, business, and transactions
//        npm run db:seed -- --dry-run  print the generated numbers only, touch nothing
//        npm run db:seed -- --reset    delete the demo business's open-period transactions first
//        npm run db:seed -- --new-account
//                                      create a NEW demo user and business, seed them, and write
//                                      the new DEMO_EMAIL / DEMO_PASSWORD to .env.local. The previous
//                                      demo account is not read, changed, or deleted.
//        npm run db:seed -- --from-env
//                                      create the demo user with the DEMO_EMAIL / DEMO_PASSWORD already
//                                      in .env.local, then seed it. Stops when that user exists.
//                                      .env.local is not written.
//
// The demo business also gets a full profile (scripts/demo-profile.mjs, TASKS langkah B3), filled
// on every run, also when its transactions already exist.
//
// Runs with the service role. Every transaction uses source = 'sample'. Except with --from-env,
// demo credentials are random and written only to .env.local (DEMO_EMAIL, DEMO_PASSWORD); the
// password is never printed (only a generated email is shown, to confirm which account was created).
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { loadEnv, requireEnv } from "./db-env.mjs";
import { DEMO_PROFILE } from "./demo-profile.mjs";
import { demoCredentials, parseSeedOptions } from "./seed-options.mjs";

const YEAR = 2026;
const TZ_OFFSET = "+07:00"; // Asia/Jakarta has no daylight saving time
const BUSINESS_NAME = "Kedai & Kriya Senja (data contoh)";
const BUSINESS_TYPE = "Kedai kopi dan kerajinan";

let options;
try {
  options = parseSeedOptions(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
const { mode, dryRun, reset } = options;

// ---------- deterministic data generation ----------

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261207);
const between = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
const round500 = (n) => Math.round(n / 500) * 500;
const pick = (list) => list[Math.floor(rand() * list.length)];

function jakartaToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}
const pad = (n) => String(n).padStart(2, "0");
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const weekday = (date) => new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sunday

// Seasonal sales factor per month: growth goes up and down across the year.
const SEASON = [0.85, 0.8, 0.95, 1.0, 1.1, 0.95, 1.2, 1.05, 0.9, 1.0, 1.15, 1.1];
const DRINKS = [
  ["Kopi susu gula aren", 22000],
  ["Es teh", 8000],
  ["Americano", 20000],
  ["Roti bakar", 18000],
  ["Matcha latte", 25000],
];
const CRAFTS = [
  ["Totebag lukis", 85000],
  ["Kaos sablon custom", 120000],
];

function generate(today) {
  const nowMs = Date.now();
  const rows = [];
  let seq = 0;
  const add = (date, hour, fields) => {
    const minute = between(0, 59);
    const createdAt = new Date(`${date}T${pad(hour)}:${pad(minute)}:${pad(between(0, 59))}.${String(between(0, 999)).padStart(3, "0")}${TZ_OFFSET}`);
    if (createdAt.getTime() > nowMs) return null; // never record the future
    const row = {
      id: randomUUID(),
      period: date.slice(0, 7),
      trx_date: date,
      quantity: null,
      category: null, // 'in' and 'prive'; every 'out' below sets one (SPEC 3.0 version 4.0)
      corrects_id: null,
      note: null,
      source: "sample",
      status: "confirmed",
      created_at: createdAt.toISOString(),
      ...fields,
    };
    row._order = seq++;
    rows.push(row);
    return row;
  };

  let duplicate = null;
  for (let m = 1; m <= 12; m++) {
    const extraClosed = new Set([between(3, 27)]);
    const lastDay = daysIn(YEAR, m);
    for (let d = 1; d <= lastDay; d++) {
      const date = `${YEAR}-${pad(m)}-${pad(d)}`;
      if (date > today) break;
      const closed = weekday(date) === 0 || extraClosed.has(d);

      if (!closed) {
        const sales = Math.round((4 + rand() * 4) * SEASON[m - 1]);
        for (let i = 0; i < sales; i++) {
          const [item, price] = pick(DRINKS);
          const quantity = between(1, 4);
          add(date, between(7, 20), {
            type: "in",
            channel: rand() < 0.55 ? "qris" : "cash",
            item,
            quantity,
            amount: price * quantity,
          });
        }
        if (rand() < 0.3 * SEASON[m - 1]) {
          const [item, price] = pick(CRAFTS);
          const quantity = between(1, 4);
          add(date, between(10, 19), {
            type: "in",
            channel: rand() < 0.5 ? "transfer" : "qris",
            item,
            quantity,
            amount: price * quantity,
          });
        }
        if (weekday(date) === 1) {
          add(date, 8, {
            type: "out",
            channel: rand() < 0.6 ? "transfer" : "cash",
            category: "hpp",
            item: "Bahan kopi, susu, dan roti",
            amount: round500(between(380000, 520000)),
          });
        }
      }

      if (d === 2) add(date, 9, { type: "out", channel: "transfer", category: "biaya_tetap", item: "Sewa tempat", amount: 1500000 });
      if (d === 10 || d === 24) {
        add(date, 11, { type: "out", channel: "cash", category: "hpp", item: "Kain kanvas dan tinta sablon", amount: round500(between(300000, 550000)) });
      }
      if (d === 15) add(date, 10, { type: "out", channel: "transfer", category: "biaya_lain", item: "Token listrik", amount: round500(between(250000, 330000)) });
      if (d === 28) add(date, 17, { type: "out", channel: "transfer", category: "biaya_tetap", item: "Gaji karyawan paruh waktu", amount: 1200000 });
      if (d === 12 || d === 26) {
        add(date, 18, { type: "prive", channel: rand() < 0.5 ? "cash" : "transfer", item: "Ambil untuk kebutuhan rumah", amount: round500(between(600000, 900000)) });
      }
      if ([2, 5, 8, 11].includes(m) && d === 18) {
        add(date, 14, { type: "in", channel: "transfer", item: "Jasa desain logo", quantity: 1, amount: 750000 });
      }
      if (m === 8 && d === 20) {
        add(date, 13, { type: "out", channel: "transfer", category: "biaya_lain", item: "Mesin press kaos bekas", quantity: 1, amount: 3500000 });
      }
      // Large owner withdrawals: cash runs low by December while profit stays positive (BR-10).
      if (m === 7 && d === 20) add(date, 19, { type: "prive", channel: "transfer", item: "Biaya sekolah anak", amount: 5000000 });
      if (m === 10 && d === 25) add(date, 19, { type: "prive", channel: "transfer", item: "Renovasi dapur rumah", amount: 7500000 });
      if (m === 11 && d === 22) add(date, 19, { type: "prive", channel: "transfer", item: "Biaya rumah sakit keluarga", amount: 4500000 });
      if (m === 3 && d === 14) {
        duplicate = add(date, 15, { type: "in", channel: "cash", item: "Es teh", quantity: 2, amount: 16000, note: "Tercatat ganda" });
      }
      // Spending spike in the first week of December (SPEC 17, triggers 16.5).
      if (m === 12 && d === 4) add(date, 9, { type: "out", channel: "transfer", category: "biaya_lain", item: "Perbaikan mesin espresso", quantity: 1, amount: 1800000 });
      if (m === 12 && d === 6) add(date, 10, { type: "out", channel: "cash", category: "hpp", item: "Restock kain kanvas", amount: 950000 });
    }
  }

  // Correction of the March duplicate, recorded in April (BR-04).
  const corrections = [];
  if (duplicate && "2026-04-02" <= today) {
    const before = rows.length;
    const fix = add("2026-04-02", 9, {
      type: "out",
      channel: "cash",
      category: "biaya_lain",
      item: "Koreksi penjualan es teh tercatat ganda",
      amount: 16000,
      corrects_id: duplicate.id,
      note: "Koreksi transaksi 14 Maret yang tercatat dua kali",
    });
    if (fix) {
      rows.splice(before, 1);
      corrections.push(fix);
    }
  }
  return { rows, corrections };
}

// ---------- summary (display only; the real formulas live in lib/metrics) ----------

function summarize(all, today) {
  const months = new Map();
  for (const r of all) {
    const m = months.get(r.period) ?? { in: 0, out: 0, prive: 0, count: 0, days: new Set() };
    if (r.type === "out" && !["hpp", "biaya_tetap", "biaya_lain"].includes(r.category)) {
      throw new Error(`Pengeluaran contoh tanpa kategori: ${r.item}`);
    }
    if (r.type !== "out" && r.category !== null) throw new Error(`Kategori hanya untuk pengeluaran: ${r.item}`);
    m[r.type] += r.amount;
    m.count++;
    m.days.add(r.trx_date);
    months.set(r.period, m);
  }
  const daily = new Map();
  for (const r of all) daily.set(r.trx_date, (daily.get(r.trx_date) ?? 0) + (r.type === "in" ? r.amount : -r.amount));
  let cumulative = 0;
  let minCumulative = 0;
  for (const date of [...daily.keys()].sort()) {
    cumulative += daily.get(date);
    minCumulative = Math.min(minCumulative, cumulative);
  }
  const openingCash = Math.max(0, 250000 - minCumulative);
  const saldo = openingCash + cumulative;

  const shift = (days) => new Date(Date.parse(`${today}T00:00:00Z`) - days * 86400000).toISOString().slice(0, 10);
  const sumOut = (from, to, types) =>
    all.filter((r) => r.trx_date >= from && r.trx_date <= to && types.includes(r.type)).reduce((s, r) => s + r.amount, 0);
  const avgDaily = Math.floor(sumOut(shift(29), today, ["out", "prive"]) / 30);
  const cashLow = saldo <= 0 || (avgDaily > 0 && saldo < avgDaily * 7);
  const thisWeek = sumOut(shift(6), today, ["out"]);
  const base = Math.floor(sumOut(shift(34), shift(7), ["out"]) / 4);
  const spike = base > 0 && thisWeek * 100 >= base * 150 && thisWeek - base >= 100000;

  return { months, openingCash, saldo, avgDaily, cashLow, thisWeek, base, spike };
}

function printSummary(rows, summary) {
  console.log(`Transaksi: ${rows.length} (semua source = 'sample')`);
  console.log("Periode   pemasukan   pengeluaran   prive      laba bersih  transaksi  hari aktif");
  for (const [period, m] of [...summary.months.entries()].sort()) {
    const laba = m.in - m.out;
    console.log(
      `${period}  ${String(m.in).padStart(10)}  ${String(m.out).padStart(11)}  ${String(m.prive).padStart(9)}  ${String(laba).padStart(11)}  ${String(m.count).padStart(9)}  ${String(m.days.size).padStart(10)}`,
    );
  }
  const byCategory = { hpp: [0, 0], biaya_tetap: [0, 0], biaya_lain: [0, 0] };
  for (const r of rows) {
    if (r.type !== "out") continue;
    byCategory[r.category][0] += r.amount;
    byCategory[r.category][1]++;
  }
  console.log(
    `Kategori pengeluaran (rupiah/baris): hpp ${byCategory.hpp.join("/")}, biaya_tetap ${byCategory.biaya_tetap.join("/")}, biaya_lain ${byCategory.biaya_lain.join("/")}`,
  );
  console.log(`Saldo kas awal (opening_cash): ${summary.openingCash}`);
  console.log(`Saldo kas hari ini: ${summary.saldo}; rata keluar harian 30 hari: ${summary.avgDaily}; kas menipis: ${summary.cashLow ? "ya" : "tidak"}`);
  console.log(`Pengeluaran 7 hari: ${summary.thisWeek}; dasar mingguan: ${summary.base}; lonjakan: ${summary.spike ? "ya" : "tidak"}`);
}

// ---------- .env.local writer (values never printed) ----------

function writeEnvLocal(values) {
  const path = ".env.local";
  const text = existsSync(path) ? readFileSync(path, "utf8") : "";
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text === "" ? [] : text.split(/\r?\n/);
  if (lines.length && lines[lines.length - 1] === "") lines.pop();
  for (const [key, value] of Object.entries(values)) {
    const index = lines.findIndex((l) => l.startsWith(`${key}=`));
    if (index >= 0) lines[index] = `${key}=${value}`;
    else lines.push(`${key}=${value}`);
  }
  writeFileSync(path, lines.join(eol) + eol);
}

// ---------- main ----------

async function findUserByEmail(admin, email) {
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const user = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (user) return user;
    if (data.users.length < 1000) return null;
  }
  return null;
}

async function insertInBatches(admin, rows, size = 300) {
  for (let i = 0; i < rows.length; i += size) {
    const batch = rows.slice(i, i + size);
    const { error } = await admin.from("transactions").insert(batch);
    if (error) throw new Error(`Gagal menyimpan transaksi: ${error.message}`);
  }
}

async function main() {
  loadEnv();
  const today = jakartaToday();
  const { rows, corrections } = generate(today);
  const all = [...rows, ...corrections];
  const summary = summarize(all, today);

  if (dryRun) {
    console.log(`Mode --dry-run, hari ini (Asia/Jakarta): ${today}. Tidak ada yang ditulis.`);
    printSummary(all, summary);
    return;
  }

  const envCredentials = mode === "from-env" ? demoCredentials(process.env) : null;
  const url = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
  const serviceKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // 1. Demo user: reuse the one in .env.local, otherwise (or with --new-account) create one with
  //    random credentials. The password is written to .env.local only and never printed.
  //    With --from-env the credentials come from .env.local and an existing user is never touched.
  let user = null;
  if (mode === "reuse" && process.env.DEMO_EMAIL) user = await findUserByEmail(admin, process.env.DEMO_EMAIL);
  if (envCredentials) {
    if (await findUserByEmail(admin, envCredentials.email)) {
      throw new Error(
        "Akun dengan DEMO_EMAIL ini sudah ada; tidak dibuat ulang dan kata sandinya tidak diubah. Pakai akun yang ada. Bila itu akun demo yang datanya belum terisi, jalankan npm run db:seed tanpa opsi.",
      );
    }
    const { data, error } = await admin.auth.admin.createUser({ ...envCredentials, email_confirm: true });
    if (error) throw new Error(`Gagal membuat akun demo: ${error.message}`);
    user = data.user;
    console.log("Akun demo dibuat dari DEMO_EMAIL dan DEMO_PASSWORD. .env.local tidak diubah.");
  } else if (!user) {
    const email = `demo-${randomBytes(4).toString("hex")}@example.com`;
    const password = randomBytes(24).toString("base64url");
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw new Error(`Gagal membuat akun demo: ${error.message}`);
    user = data.user;
    writeEnvLocal({ DEMO_EMAIL: email, DEMO_PASSWORD: password });
    console.log(`Kredensial demo diperbarui di .env.local (DEMO_EMAIL, DEMO_PASSWORD). Email: ${email}`);
  } else {
    console.log("Akun demo dari .env.local ditemukan, dipakai ulang.");
  }

  // 2. Business.
  let { data: business, error: bizError } = await admin
    .from("businesses")
    .select("id")
    .eq("owner_id", user.id)
    .maybeSingle();
  if (bizError) throw new Error(`Gagal membaca usaha: ${bizError.message}`);
  if (!business) {
    const { data, error } = await admin
      .from("businesses")
      .insert({ owner_id: user.id, name: BUSINESS_NAME, type: BUSINESS_TYPE, opening_cash: summary.openingCash, ...DEMO_PROFILE })
      .select("id")
      .single();
    if (error) throw new Error(`Gagal membuat usaha: ${error.message}`);
    business = data;
  }

  // 2b. Profile (migration 0010): always written, so an existing demo business gets it too.
  {
    const { error } = await admin.from("businesses").update({ ...DEMO_PROFILE }).eq("id", business.id);
    if (error) throw new Error(`Gagal mengisi profil usaha demo: ${error.message}`);
    console.log("Profil usaha demo diisi (data contoh, tampil di halaman verifikasi publik).");
  }

  // 3. Existing data: skip, or reset when asked.
  const { count, error: countError } = await admin
    .from("transactions")
    .select("id", { count: "exact", head: true })
    .eq("business_id", business.id);
  if (countError) throw new Error(`Gagal menghitung transaksi: ${countError.message}`);
  if (count && !reset) {
    console.log(`Usaha demo sudah berisi ${count} transaksi. Lewati (pakai --reset untuk mengisi ulang).`);
    return;
  }
  if (count && reset) {
    const { data: sealed } = await admin.from("periods").select("period").eq("business_id", business.id).eq("status", "sealed");
    if (sealed?.length) {
      throw new Error(`Tidak bisa --reset: periode ${sealed.map((p) => p.period).join(", ")} sudah disegel.`);
    }
    await admin.from("transactions").delete().eq("business_id", business.id).not("corrects_id", "is", null);
    const { error } = await admin.from("transactions").delete().eq("business_id", business.id);
    if (error) throw new Error(`Gagal menghapus transaksi lama: ${error.message}`);
    console.log(`${count} transaksi lama dihapus (tercatat di audit_logs).`);
  }
  await admin.from("businesses").update({ opening_cash: summary.openingCash }).eq("id", business.id);

  // 4. Periods January to December, all open.
  const periods = Array.from({ length: 12 }, (_, i) => ({ business_id: business.id, period: `${YEAR}-${pad(i + 1)}` }));
  const { error: periodError } = await admin.from("periods").upsert(periods, { onConflict: "business_id,period", ignoreDuplicates: true });
  if (periodError) throw new Error(`Gagal membuat periode: ${periodError.message}`);

  // 5. Transactions, then corrections (they reference rows that must exist first).
  const strip = (row) => {
    const { _order: _unused, ...rest } = row; // eslint-disable-line @typescript-eslint/no-unused-vars
    return { ...rest, business_id: business.id };
  };
  await insertInBatches(admin, rows.map(strip));
  await insertInBatches(admin, corrections.map(strip));

  console.log(`Seed selesai untuk hari ini (Asia/Jakarta) ${today}.`);
  printSummary(all, summary);
}

main().catch((error) => {
  console.error(error.message ?? error);
  process.exitCode = 1;
});
