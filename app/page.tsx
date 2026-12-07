import { redirect } from "next/navigation";

// Landing page (SPEC 15) belum dibuat; sementara langsung ke dasbor.
export default function Home() {
  redirect("/dashboard");
}
