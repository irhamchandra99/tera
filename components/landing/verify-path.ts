/** Alamat halaman verifikasi publik dari ID dokumen yang diketik, atau null bila kosong. ID selalu huruf besar. */
export function verifyPath(input: string): string | null {
  const id = input.trim().toUpperCase();
  return id === "" ? null : `/v/${encodeURIComponent(id)}`;
}
