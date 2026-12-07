/**
 * getRequestUser must ask Supabase Auth to validate the bearer token (auth.getUser) on the
 * server, never trust the token's own claims. Real-token cases are in auth.integration.test.ts.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { getUser } }),
}));

process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-test-value";
const { getRequestUser } = await import("./server");

function b64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

const req = (authorization?: string) =>
  new Request("http://localhost/api/x", { method: "POST", headers: authorization ? { authorization } : {} });

beforeEach(() => getUser.mockReset());

describe("getRequestUser", () => {
  it("tanpa header atau skema selain Bearer: null tanpa memanggil Auth", async () => {
    expect(await getRequestUser(req())).toBeNull();
    expect(await getRequestUser(req("Basic abc"))).toBeNull();
    expect(await getRequestUser(req("Bearer"))).toBeNull();
    expect(getUser).not.toHaveBeenCalled();
  });

  it("token dikirim ke supabase.auth.getUser; pengguna dari jawaban Auth", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    expect(await getRequestUser(req("Bearer token-asli"))).toEqual({ id: "user-1" });
    expect(getUser).toHaveBeenCalledWith("token-asli");
  });

  it("isi token tidak dipercaya: JWT dengan sub dan exp masa depan tetap ditolak bila Auth menolak", async () => {
    const forged = `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({
      sub: "owner-x",
      role: "authenticated",
      exp: Math.floor(Date.now() / 1000) + 3600,
    })}.c2lnbmF0dXJlLXBhbHN1`;
    getUser.mockResolvedValue({ data: { user: null }, error: { message: "invalid JWT: signature is invalid" } });
    expect(await getRequestUser(req(`Bearer ${forged}`))).toBeNull();
    expect(getUser).toHaveBeenCalledWith(forged);
  });

  it("token kedaluwarsa ditolak", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: "invalid JWT: token has expired" } });
    expect(await getRequestUser(req("Bearer token-lama"))).toBeNull();
  });
});
