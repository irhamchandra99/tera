# Independent recompute of the Tera golden hash vectors (hash rules version 4.0, SPEC 3.0 and 11.1).
#
# Why: the frozen values in lib/hash/vectors.json are produced by lib/hash (TypeScript). This
# script recomputes a subset of them WITHOUT lib/hash: the inputs are typed in again from SPEC 3.0
# and lib/hash/vectors.ts, canonical JSON comes from Python's json module (sorted keys, no spaces,
# no ASCII escaping), and SHA-256 from hashlib. If both agree, the frozen values are trustworthy.
# Use it whenever the hash rules change (SPEC 11.1 procedure, step b), before re-freezing.
#
# Run from the repository root (Python 3.8+, standard library only, no network, no secrets):
#   python -I scripts/independent-vectors.py                 # checks lib/hash/vectors.json
#   python -I scripts/independent-vectors.py path/to/new.json
# Exit code 0 = every recomputed value matches; 1 = at least one differs.
#
# Not covered here: V7 (emoji and control-character escaping can differ between Python's json and
# JavaScript's JSON.stringify), V4 (NFD input), V10 (time parsing). Those are covered by the vitest
# suite in lib/hash.
import hashlib, json, sys, unicodedata, re, calendar
def sha(s): return hashlib.sha256(s.encode("utf-8")).hexdigest()
def cj(o): return json.dumps(o, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
def norm(t): return re.sub(r"\s+", " ", unicodedata.normalize("NFC", t)).strip()
BID = "7d1f0c2e-8b3a-4c5d-9e6f-1a2b3c4d5e6f"
def tx(id, type, item, qty, amount, channel, category, created, note=None, source="manual", corrects=None):
    n = norm(note) if note is not None else None
    return {"amount": amount, "category": category, "channel": channel, "corrects_id": corrects,
            "created_at": created, "id": id, "item": norm(item), "note": n or None,
            "quantity": qty, "source": source, "type": type}
def month(period, rows, until=None):  # rows: (date, tx)
    y, m = map(int, period.split("-")); last = calendar.monthrange(y, m)[1]
    end = int(until[8:]) if until else last
    prev = f"GENESIS|{BID}|{period}"; hs = []
    for d in range(1, end + 1):
        date = f"{period}-{d:02d}"
        t = sorted([x for dd, x in rows if dd == date], key=lambda x: (x["created_at"], x["id"]))
        h = sha(prev + "|" + cj({"d": date, "t": t})); hs.append(h); prev = h
    parts = [BID, period] + hs + (["UNTIL", until] if until else [])
    return sha("|".join(parts)), hs
out = {}
v1 = tx("0b6e3c1a-4d2f-4e8a-9c71-2f5d8a1b3c4e", "in", "Es teh", 12, 60000, "qris", None, "2026-11-03T02:15:09.120Z")
out["V1.canonical"] = cj(v1); out["V1.hash"] = sha(cj(v1))
v3 = [("2026-02-02", tx("2b000000-0000-4000-8000-000000000001", "in", "Kaos sablon custom", 5, 375000, "transfer", None, "2026-02-02T03:00:00.000Z")),
      ("2026-02-27", tx("2b000000-0000-4000-8000-000000000002", "out", "Tinta sablon", None, 150000, "cash", "hpp", "2026-02-27T08:45:12.345Z", note="Toko langganan"))]
out["V3.dataHash"], v3daily = month("2026-02", v3)
out["V3.dailyCount"] = len(v3daily)
v5 = tx("5e000000-0000-4000-8000-000000000001", "out", "Listrik token", None, 100000, "transfer", "biaya_lain", "2026-11-06T05:00:00.000Z", note="   ")
out["V5.hash"] = sha(cj(v5))
v11 = [("2026-12-03", tx("b1000000-0000-4000-8000-000000000001", "in", "Totebag lukis", 4, 340000, "qris", None, "2026-12-03T07:00:00.000Z", source="sample")),
       ("2026-12-07", tx("b1000000-0000-4000-8000-000000000002", "out", "Kain kanvas", 10, 200000, "cash", "hpp", "2026-12-07T01:30:00.000Z", source="sample"))]
out["V11.untilDataHash"] = month("2026-12", v11, "2026-12-07")[0]
out["V11.fullDataHash"] = month("2026-12", v11)[0]
annual = {"business_id": BID, "covered_until": None,
          "months": [{"data_hash": "1"*64, "period": "2026-01"}, {"data_hash": out["V3.dataHash"], "period": "2026-02"}, {"data_hash": "3"*64, "period": "2026-03"}],
          "summary": {"net_profit": 6000000, "total_in": 15000000, "total_out": 9000000, "total_prive": 1000000, "transaction_count": 120}, "year": "2026"}
out["V8.hash"] = sha(cj(annual))
out["V12.hash"] = sha(cj({**annual, "covered_until": "2026-12-07"}))
for c in ["hpp", "biaya_tetap", "biaya_lain"]:
    out[f"V13.{c}.hash"] = sha(cj(tx("c1000000-0000-4000-8000-000000000001", "out", "Belanja usaha", None, 125000, "cash", c, "2026-11-08T03:00:00.000Z")))
out["V14.in.hash"] = sha(cj(tx("c1000000-0000-4000-8000-000000000002", "in", "Belanja usaha", None, 125000, "cash", None, "2026-11-08T03:00:00.000Z")))
out["V14.prive.hash"] = sha(cj(tx("c1000000-0000-4000-8000-000000000003", "prive", "Belanja usaha", None, 125000, "cash", None, "2026-11-08T03:00:00.000Z")))

new = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "lib/hash/vectors.json", encoding="utf-8"))
def get(path):
    o = new
    for p in path.split("."): o = o[p]
    return o
ok = True
for k, val in out.items():
    if k == "V3.dailyCount":
        same = val == len(new["V3"]["daily"]); print(f"{k:24} python {val}  lib/hash {len(new['V3']['daily'])}  {'SAMA' if same else 'BEDA'}")
    else:
        same = val == get(k); print(f"{k:24} python {val[:24]}  lib/hash {get(k)[:24]}  {'SAMA' if same else 'BEDA'}")
    ok &= same
print("V3 28 hash harian sama:", v3daily == new["V3"]["daily"])
ok &= v3daily == new["V3"]["daily"]
print("SEMUA SAMA" if ok else "ADA YANG BEDA"); sys.exit(0 if ok else 1)
