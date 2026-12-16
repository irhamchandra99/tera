/** Landing page publik (SPEC 15, docs/DESIGN.md bagian 8 dan 9). Hanya teks dan data contoh, tanpa data usaha. */
import type { Metadata } from "next";
import { CheckReport } from "@/components/landing/CheckReport";
import { Features } from "@/components/landing/Features";
import { FinalCta } from "@/components/landing/FinalCta";
import { Hero } from "@/components/landing/Hero";
import { HonestNote } from "@/components/landing/HonestNote";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { VerifyExamples } from "@/components/landing/VerifyExamples";
import { Parallax } from "@/components/motion/Parallax";
import { RevealRoot } from "@/components/motion/Reveal";
import { T } from "@/lib/text";

export const metadata: Metadata = { title: T.landing.metaTitle };

export default function Home() {
  return (
    <div className="landing">
      <main>
        <Hero />
        <RevealRoot>
          <Features />
          <HowItWorks />
          <VerifyExamples />
          <CheckReport />
          <HonestNote />
          <FinalCta />
        </RevealRoot>
      </main>
      <LandingFooter />
      <Parallax />
    </div>
  );
}
