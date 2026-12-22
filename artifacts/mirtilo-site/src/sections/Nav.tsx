import { useState } from "react";
import { motion, useMotionValueEvent, useScroll, useSpring } from "framer-motion";
import { LogoMark, Wordmark } from "@/components/Logo";
import { APP_URL } from "@/lib/brand";

const LINKS = [
  { href: "#como-funciona", label: "Como funciona" },
  { href: "#funcionalidades", label: "Funcionalidades" },
  { href: "#relatorios", label: "Relatórios" },
  { href: "#equipamento", label: "Equipamento" },
  { href: "#perguntas", label: "Perguntas" },
];

export function Nav() {
  const { scrollY, scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 26, mass: 0.4 });
  const [solid, setSolid] = useState(false);

  useMotionValueEvent(scrollY, "change", (y) => setSolid(y > 40));

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-[background-color,box-shadow,border-color] duration-300 ${
        solid
          ? "border-b border-border bg-card/85 shadow-sm backdrop-blur-xl"
          : "border-b border-transparent bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <a href="#topo" className="flex items-center gap-2.5" aria-label="MirtiloTrack — topo da página">
          <LogoMark className="h-9 w-9" />
          <Wordmark className="text-xl" onDark={!solid} />
        </a>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Secções">
          {LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                solid
                  ? "text-muted-foreground hover:bg-muted hover:text-foreground"
                  : "text-white/75 hover:bg-white/10 hover:text-white"
              }`}
            >
              {link.label}
            </a>
          ))}
        </nav>

        <a
          href={APP_URL || "#funcionalidades"}
          className={`rounded-xl px-4 py-2.5 text-sm font-bold transition-all active:scale-[0.98] ${
            solid
              ? "bg-primary text-primary-foreground shadow-md shadow-primary/25 hover:shadow-lg"
              : "bg-white/12 text-white ring-1 ring-white/25 hover:bg-white/20"
          }`}
        >
          {APP_URL ? "Abrir a app" : "Explorar"}
        </a>
      </div>
      <motion.div
        className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-gradient-to-r from-primary to-leaf"
        style={{ scaleX: progress }}
        aria-hidden="true"
      />
    </header>
  );
}
