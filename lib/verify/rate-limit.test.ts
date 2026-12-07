import { describe, expect, it } from "vitest";
import { clientIp, createRateLimiter } from "./rate-limit";

describe("batas laju per IP", () => {
  it("menolak setelah batas, lalu pulih di jendela berikutnya; IP lain tidak terpengaruh", () => {
    const rl = createRateLimiter(3, 60_000);
    expect([1, 2, 3, 4].map(() => rl.check("1.1.1.1", 0))).toEqual([true, true, true, false]);
    expect(rl.check("2.2.2.2", 0)).toBe(true);
    expect(rl.check("1.1.1.1", 60_000)).toBe(true);
  });

  it("IP dari x-forwarded-for (alamat pertama) atau x-real-ip", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "9.9.9.9, 10.0.0.1" }))).toBe("9.9.9.9");
    expect(clientIp(new Headers({ "x-real-ip": "8.8.8.8" }))).toBe("8.8.8.8");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});
