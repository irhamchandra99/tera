/** Header kaca mengambang di atas hero. Di ponsel tautan halaman disembunyikan; Masuk dan Daftar tetap ada. */
import Image from "next/image";
import Link from "next/link";
import { T } from "@/lib/text";

export function LandingHeader() {
  const t = T.landing.nav;
  return (
    <header className="landing-header">
      <Link href="/" className="landing-logo">
        <Image src="/tera-logo.png" alt={T.appName} width={900} height={221} priority />
      </Link>
      <nav aria-label={t.label}>
        <a href="#beranda" className="is-current">
          {t.home}
        </a>
        <a href="#fitur">{t.features}</a>
        <a href="#cara-kerja">{t.how}</a>
        <a href="#cek-laporan">{t.check}</a>
      </nav>
      <div className="landing-account">
        <Link href="/login" data-testid="landing-login">
          {t.login}
        </Link>
        <Link href="/signup" className="landing-signup" data-testid="landing-signup">
          {t.signup}
        </Link>
      </div>
    </header>
  );
}
