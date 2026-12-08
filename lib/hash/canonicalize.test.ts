import { describe, expect, it } from "vitest";
import {
  HashInputError,
  canonicalJson,
  canonicalTime,
  canonicalTransaction,
  canonicalTransactionJson,
  normalizeText,
  type TransactionInput,
} from "./canonicalize";
import { V1_TX } from "./vectors";

describe("normalizeText (SPEC 3.0)", () => {
  it("applies NFC, collapses whitespace runs, and trims", () => {
    expect(normalizeText("  Kopi   Susu Gula\tAren\n ")).toBe("Kopi Susu Gula Aren");
    expect(normalizeText("Café")).toBe("Café");
  });

  it("keeps letter case", () => {
    expect(normalizeText("ES Teh")).toBe("ES Teh");
  });

  it("is idempotent", () => {
    const once = normalizeText("  a   b́ ");
    expect(normalizeText(once)).toBe(once);
  });

  it("rejects a lone surrogate", () => {
    expect(() => normalizeText("a\uD800b")).toThrow(HashInputError);
  });
});

describe("canonicalJson (SPEC 3.0)", () => {
  it("sorts keys and writes no whitespace", () => {
    expect(canonicalJson({ b: 1, a: [true, null, "x"], c: { z: 0, y: -5 } })).toBe(
      '{"a":[true,null,"x"],"b":1,"c":{"y":-5,"z":0}}',
    );
  });

  it("gives the same output for any key order", () => {
    expect(canonicalJson({ a: 1, b: { c: 2, d: 3 } })).toBe(canonicalJson({ b: { d: 3, c: 2 }, a: 1 }));
  });

  it("ignores whitespace outside strings in the source JSON", () => {
    const compact = JSON.parse('{"a":1,"b":"x y"}');
    const pretty = JSON.parse('{\n  "b" :  "x y",\n\t"a":   1\n}');
    expect(canonicalJson(pretty)).toBe(canonicalJson(compact));
  });

  it("escapes strings like JSON.stringify", () => {
    expect(canonicalJson('a"b\\c')).toBe('"a\\"b\\\\c"');
    expect(canonicalJson("\n\t\b\f\r")).toBe('"\\n\\t\\b\\f\\r"');
    expect(canonicalJson("\u0001\u001f")).toBe('"\\u0001\\u001f"');
  });

  it("does not escape non-ASCII or slash", () => {
    expect(canonicalJson("Café/🎨")).toBe('"Café/🎨"');
  });

  it.each([
    ["float", 1.5],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["-0", -0],
    ["2^53", 2 ** 53],
  ])("rejects number %s", (_name, value) => {
    expect(() => canonicalJson(value)).toThrow(HashInputError);
  });

  it("rejects bigint, undefined, Date, Map, functions, and lone surrogates", () => {
    expect(() => canonicalJson(1n)).toThrow(HashInputError);
    expect(() => canonicalJson({ a: undefined })).toThrow(HashInputError);
    expect(() => canonicalJson(new Date(0))).toThrow(HashInputError);
    expect(() => canonicalJson(new Map())).toThrow(HashInputError);
    expect(() => canonicalJson(() => 1)).toThrow(HashInputError);
    expect(() => canonicalJson("\uDC00")).toThrow(HashInputError);
  });
});

describe("canonicalTime (SPEC 3.0, V10)", () => {
  it.each([
    "2026-11-03 02:15:09.12+00",
    "2026-11-03T02:15:09.120+00:00",
    "2026-11-03T09:15:09.12+07:00",
    "2026-11-03T09:15:09.12+0700",
    "2026-11-02T21:15:09.120-05:00",
    "2026-11-03T02:15:09.12Z",
  ])("maps %s to the same UTC string", (text) => {
    expect(canonicalTime(text)).toBe("2026-11-03T02:15:09.120Z");
  });

  it("fills missing milliseconds with zeros", () => {
    expect(canonicalTime("2026-11-03 02:15:09+00")).toBe("2026-11-03T02:15:09.000Z");
  });

  it("accepts a Date object", () => {
    expect(canonicalTime(new Date(Date.UTC(2026, 10, 3, 2, 15, 9, 120)))).toBe("2026-11-03T02:15:09.120Z");
  });

  it.each([
    ["no time zone", "2026-11-03T02:15:09.120"],
    ["4 fractional digits", "2026-11-03T02:15:09.1234Z"],
    ["6 fractional digits", "2026-11-03 02:15:09.123456+00"],
    ["invalid day", "2026-02-30T00:00:00Z"],
    ["hour 24", "2026-11-03T24:00:00Z"],
    ["leap second", "2026-11-03T23:59:60Z"],
    ["date only", "2026-11-03"],
    ["empty", ""],
  ])("rejects %s", (_name, text) => {
    expect(() => canonicalTime(text)).toThrow(HashInputError);
  });

  it("rejects an invalid Date object", () => {
    expect(() => canonicalTime(new Date(Number.NaN))).toThrow(HashInputError);
  });
});

describe("canonicalTransaction (SPEC 3.0)", () => {
  const base: TransactionInput = { ...V1_TX };

  it("produces exactly the eleven keys in sorted order", () => {
    expect(Object.keys(JSON.parse(canonicalTransactionJson(base)))).toEqual([
      "amount",
      "category",
      "channel",
      "corrects_id",
      "created_at",
      "id",
      "item",
      "note",
      "quantity",
      "source",
      "type",
    ]);
  });

  it("lowercases UUIDs", () => {
    const tx = canonicalTransaction({ ...base, id: base.id.toUpperCase() });
    expect(tx.id).toBe(base.id);
  });

  it("turns a blank note into null and normalises a note", () => {
    expect(canonicalTransaction({ ...base, note: " \n " }).note).toBeNull();
    expect(canonicalTransaction({ ...base, note: "  a   b " }).note).toBe("a b");
  });

  it.each<[string, Partial<TransactionInput>]>([
    ["amount 1.5", { amount: 1.5 }],
    ["amount NaN", { amount: Number.NaN }],
    ["amount Infinity", { amount: Number.POSITIVE_INFINITY }],
    ["amount -0", { amount: -0 }],
    ["amount 2^53", { amount: 2 ** 53 }],
    ["amount negative", { amount: -1 }],
    ["amount above 1 trillion", { amount: 1_000_000_000_001 }],
    ["quantity 0", { quantity: 0 }],
    ["quantity 1.5", { quantity: 1.5 }],
    ["type unknown", { type: "transfer" }],
    ["channel unknown", { channel: "ovo" }],
    ["source unknown", { source: "import" }],
    ["item empty after normalisation", { item: "  \n" }],
    ["item lone surrogate", { item: "a\uD800" }],
    ["id not a UUID", { id: "123" }],
    ["corrects_id not a UUID", { corrects_id: "abc" }],
    ["created_at without zone", { created_at: "2026-11-03T02:15:09.120" }],
    ["out without category", { type: "out", category: null }],
    ["out with unknown category", { type: "out", category: "bahan_baku" }],
    ["out with category undefined", { type: "out", category: undefined }],
    ["in with a category", { type: "in", category: "hpp" }],
    ["prive with a category", { type: "prive", category: "biaya_tetap" }],
    ["category not a string", { type: "out", category: 1 as unknown as string }],
  ])("rejects %s", (_name, patch) => {
    expect(() => canonicalTransaction({ ...base, ...patch } as TransactionInput)).toThrow(HashInputError);
  });

  it.each(["hpp", "biaya_tetap", "biaya_lain"])("accepts out with category %s and keeps it", (category) => {
    expect(canonicalTransaction({ ...base, type: "out", category }).category).toBe(category);
  });

  it("keeps category null for in and prive", () => {
    expect(canonicalTransaction({ ...base, type: "in", category: null }).category).toBeNull();
    expect(canonicalTransaction({ ...base, type: "prive", category: null }).category).toBeNull();
  });

  it("rejects an extra key", () => {
    const extra = { ...base, status: "confirmed" } as unknown as TransactionInput;
    expect(() => canonicalTransaction(extra)).toThrow(HashInputError);
  });

  it("rejects a missing key", () => {
    const missing: Partial<TransactionInput> = { ...base };
    delete missing.note;
    expect(() => canonicalTransaction(missing as TransactionInput)).toThrow(HashInputError);
  });
});
