/** Header gelap tipis untuk halaman publik (verifikasi). Display only. */
import Image from "next/image";
import Link from "next/link";
import { T } from "@/lib/text";

export function PublicHeader() {
  return (
    <header className="public-header">
      <div>
        <Link href="/">
          <Image className="app-logo" src="/tera-logo.png" alt={T.appName} width={900} height={221} priority />
        </Link>
        <p>{T.verify.publicNote}</p>
      </div>
    </header>
  );
}
