import { redirect } from "next/navigation";

// Landing page (SPEC 15) belum dibuat; sementara langsung ke halaman transaksi.
export default function Home() {
  redirect("/transactions");
}
