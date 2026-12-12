/** Catatan jujur tentang batas segel (SPEC 15.3). */
import { reveal } from "@/components/motion/reveal-props";
import { T } from "@/lib/text";

export function HonestNote() {
  return (
    <p className="landing-honest" data-testid="landing-honest" {...reveal("fade", 0)}>
      {T.landing.honest}
    </p>
  );
}
