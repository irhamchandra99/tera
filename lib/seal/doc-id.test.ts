import { describe, expect, it } from "vitest";
import { DOC_ID_REGEX, assertDocId, generateDocId, isValidDocId } from "./doc-id";

describe("docId (SPEC 1, 11)", () => {
  it("selalu cocok ^TERA-[A-Z0-9]{8}$", () => {
    for (let i = 0; i < 2000; i++) expect(generateDocId()).toMatch(DOC_ID_REGEX);
  });

  it("memakai sumber acak yang diberikan (crypto.randomInt bawaan), bukan Math.random", () => {
    const seq = [0, 25, 26, 35, 1, 2, 3, 4];
    let i = 0;
    expect(generateDocId(() => seq[i++] as number)).toBe("TERA-AZ09BCDE");
    const original = Math.random;
    Math.random = () => {
      throw new Error("Math.random dipakai");
    };
    try {
      expect(generateDocId()).toMatch(DOC_ID_REGEX);
    } finally {
      Math.random = original;
    }
  });

  it("menolak sumber acak di luar rentang", () => {
    expect(() => generateDocId(() => 36)).toThrow();
    expect(() => generateDocId(() => -1)).toThrow();
  });

  it("validasi menolak awalan lain, huruf kecil, spasi, dan panjang berbeda", () => {
    expect(isValidDocId("TERA-AB12CD34")).toBe(true);
    for (const bad of [
      "tera-AB12CD34",
      "TERA-ab12cd34",
      "XERA-AB12CD34",
      "TERA-AB12CD3",
      "TERA-AB12CD345",
      " TERA-AB12CD34",
      "TERA-AB12CD34 ",
      "TERA-AB12CD34\n",
      "TERA_AB12CD34",
      "TERA-AB12CD3Ä",
      "TERA-ＡB12CD34",
      "",
      null,
      42,
    ]) {
      expect(isValidDocId(bad)).toBe(false);
      expect(() => assertDocId(bad)).toThrow();
    }
  });
});
