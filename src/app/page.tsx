import { About } from "@/components/landing/about";
import { Coaching } from "@/components/landing/coaching";
import { Features } from "@/components/landing/features";
import { Footer } from "@/components/landing/footer";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Memory } from "@/components/landing/memory";
import { Navbar } from "@/components/landing/navbar";

export default function LandingPage() {
  return (
    <>
      <a
        href="#main"
        className="sr-only z-[60] rounded-full bg-sun px-5 py-3 font-semibold focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <Navbar />
      <main id="main">
        <Hero />
        <Features />
        <Coaching />
        <HowItWorks />
        <Memory />
        <About />
      </main>
      <Footer />
    </>
  );
}
