/** Footer sederhana landing page. */
import Image from "next/image";
import { T } from "@/lib/text";

export function LandingFooter() {
  return (
    <footer className="landing-footer">
      <Image src="/tera-logo.png" alt={T.appName} width={900} height={221} />
      <p>{T.landing.footer}</p>
    </footer>
  );
}
