import { MotionConfig } from "framer-motion";
import { Nav } from "@/sections/Nav";
import { Hero } from "@/sections/Hero";
import { HowItWorks } from "@/sections/HowItWorks";
import { Features } from "@/sections/Features";
import { Insights } from "@/sections/Insights";
import { Hardware } from "@/sections/Hardware";
import { Faq } from "@/sections/Faq";
import { Footer } from "@/sections/Footer";

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <a
        href="#como-funciona"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-card focus:px-4 focus:py-2 focus:font-bold focus:text-primary"
      >
        Saltar para o conteúdo
      </a>
      <Nav />
      <main>
        <Hero />
        <HowItWorks />
        <Features />
        <Insights />
        <Hardware />
        <Faq />
      </main>
      <Footer />
    </MotionConfig>
  );
}
