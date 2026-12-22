import { ArrowRight, ArrowUp } from "lucide-react";
import { motion } from "framer-motion";
import { LogoMark, Wordmark } from "@/components/Logo";
import { APP_FOOTER, APP_URL } from "@/lib/brand";

export function Footer() {
  return (
    <footer className="px-5 pb-8 sm:px-8">
      <motion.div
        className="relative isolate mx-auto max-w-6xl overflow-hidden rounded-[2rem] px-6 py-14 text-center text-white sm:px-12 sm:py-20"
        style={{ backgroundImage: "linear-gradient(135deg, #4039ee 0%, #2a2399 55%, #1c1670 100%)" }}
        initial={{ opacity: 0, scale: 0.96 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.6 }}
      >
        <div className="dot-grid absolute inset-0 -z-10 opacity-70" />
        <span className="drift absolute -left-10 -top-10 -z-10 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
        <span className="drift absolute -bottom-16 right-0 -z-10 h-56 w-56 rounded-full bg-leaf/25 blur-3xl" style={{ animationDelay: "-3s" }} />

        <LogoMark className="mx-auto h-14 w-14" />
        <h2 className="mx-auto mt-5 max-w-2xl text-3xl leading-tight text-balance sm:text-5xl">
          Menos papel no campo. Mais certeza no fim do dia.
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-lg text-white/75">
          Uma balança, um cartão por trabalhador e um toque por caixa.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {APP_URL && (
            <a
              href={APP_URL}
              className="group inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-3.5 font-display text-base font-bold text-night shadow-xl shadow-black/25 transition-transform hover:-translate-y-0.5"
            >
              Abrir a app
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </a>
          )}
          <a
            href="#topo"
            className={`inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 font-display text-base font-bold transition-colors ${
              APP_URL ? "border border-white/30 text-white hover:bg-white/10" : "bg-white text-night shadow-xl shadow-black/25"
            }`}
          >
            <ArrowUp className="h-4 w-4" />
            Voltar ao início
          </a>
        </div>
      </motion.div>

      <div className="mx-auto mt-8 flex max-w-6xl flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <span className="flex items-center gap-2">
          <LogoMark className="h-6 w-6" />
          <Wordmark className="text-base" />
        </span>
        <span>{APP_FOOTER}</span>
      </div>
    </footer>
  );
}
