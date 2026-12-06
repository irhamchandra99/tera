import { describe, expect, it } from "vitest";
import { fileHash, isHash, sha256Bytes, sha256Hex, toBytes32 } from "./sha256";

describe("sha256 (Web Crypto)", () => {
  it("matches the FIPS 180-2 test vectors", async () => {
    expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(await sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });

  it("hashes the UTF-8 bytes of a string", async () => {
    const text = "Café 🎨";
    expect(await sha256Hex(text)).toBe(await sha256Bytes(new TextEncoder().encode(text)));
  });

  it("hashes only the bytes inside a Uint8Array view", async () => {
    const buffer = new Uint8Array([9, 1, 2, 3, 9]);
    expect(await sha256Bytes(buffer.subarray(1, 4))).toBe(await sha256Bytes(new Uint8Array([1, 2, 3])));
  });

  it("rejects a lone surrogate", async () => {
    await expect(sha256Hex("\uD800")).rejects.toThrow();
  });
});

describe("fileHash (SPEC 3.4)", () => {
  it("is stable for the same bytes", async () => {
    const bytes = new TextEncoder().encode("%PDF-1.7 contoh");
    expect(await fileHash(bytes)).toBe(await fileHash(bytes.slice()));
    expect(await fileHash(bytes.buffer)).toBe(await fileHash(bytes));
  });

  it("changes when one byte changes", async () => {
    const a = new TextEncoder().encode("%PDF-1.7 contoh");
    const b = a.slice();
    b[b.length - 1] = (b[b.length - 1] ?? 0) ^ 1;
    expect(await fileHash(a)).not.toBe(await fileHash(b));
  });
});

describe("toBytes32 (SPEC 3.5)", () => {
  it("prefixes 0x and keeps 66 characters", () => {
    const hash = "a".repeat(64);
    expect(toBytes32(hash)).toBe(`0x${hash}`);
    expect(toBytes32(hash)).toHaveLength(66);
  });

  it.each(["A".repeat(64), "a".repeat(63), `0x${"a".repeat(64)}`, "g".repeat(64)])("rejects %s", (value) => {
    expect(() => toBytes32(value)).toThrow();
  });

  it("isHash accepts only 64 lowercase hex characters", () => {
    expect(isHash("0".repeat(64))).toBe(true);
    expect(isHash("0".repeat(65))).toBe(false);
    expect(isHash(123)).toBe(false);
  });
});
