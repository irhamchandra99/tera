/** Kepala bagian landing: pil, judul, lalu paragraf, muncul berurutan saat digulir. */
import { reveal } from "@/components/motion/reveal-props";

export function SectionHead({ pill, title, text }: { pill: string; title: string; text: string }) {
  return (
    <div className="landing-head">
      <p className="landing-pill" {...reveal("up", 0)}>
        {pill}
      </p>
      <h2 {...reveal("up", 0)}>{title}</h2>
      <p className="landing-head-text" {...reveal("up", 1)}>
        {text}
      </p>
    </div>
  );
}
