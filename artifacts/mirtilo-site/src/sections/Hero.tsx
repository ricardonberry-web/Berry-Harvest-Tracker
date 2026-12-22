import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { ArrowDown, ArrowRight, Gauge, Trophy } from "lucide-react";
import { PhoneDemo } from "@/components/PhoneDemo";
import { APP_URL } from "@/lib/brand";
import { TOTAL_HOURS, TOTAL_KG, WORKERS, fmt } from "@/lib/demo";

/** Out-of-focus berries drifting behind the hero; each moves at its own scroll speed. */
const BERRIES = [
  { size: 220, left: "-4%", top: "12%", speed: 90, blur: 6, opacity: 0.55 },
  { size: 90, left: "38%", top: "6%", speed: 160, blur: 2, opacity: 0.5 },
  { size: 140, left: "88%", top: "18%", speed: 60, blur: 4, opacity: 0.5 },
  { size: 60, left: "8%", top: "74%", speed: 200, blur: 1, opacity: 0.6 },
  { size: 110, left: "52%", top: "82%", speed: 120, blur: 5, opacity: 0.35 },
  { size: 46, left: "78%", top: "70%", speed: 240, blur: 0, opacity: 0.6 },
];

function Berry({
  berry,
  progress,
}: {
  berry: (typeof BERRIES)[number];
  progress: ReturnType<typeof useScroll>["scrollYProgress"];
}) {
  const y = useTransform(progress, [0, 1], [0, -berry.speed]);
  return (
    <motion.span
      className="absolute rounded-full"
      style={{
        y,
        left: berry.left,
        top: berry.top,
        width: berry.size,
        height: berry.size,
        opacity: berry.opacity,
        filter: `blur(${berry.blur}px)`,
        background: "radial-gradient(circle at 36% 30%, #6f6af8 0%, #3b34d6 45%, #1c1670 100%)",
        boxShadow: "inset -10px -14px 30px rgba(8,6,40,0.55)",
      }}
    />
  );
}

const leader = [...WORKERS].sort((a, b) => b.kg - a.kg)[0];

const HEADLINE = [
  ["Cada", "caixa", "pesada."],
  ["Cada", "quilo", "com", "nome."],
];

export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const phoneY = useTransform(scrollYProgress, [0, 1], [0, 70]);
  const glowScale = useTransform(scrollYProgress, [0, 1], [1, 1.35]);

  return (
    <section
      ref={ref}
      id="topo"
      className="relative isolate overflow-hidden bg-night text-white"
      style={{
        backgroundImage:
          "radial-gradient(120% 80% at 80% 0%, #2a2399 0%, rgba(42,35,153,0) 60%), linear-gradient(180deg, #0d0a36 0%, #17125e 100%)",
      }}
    >
      <div className="dot-grid absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
      <div className="absolute inset-0 -z-10" aria-hidden="true">
        {BERRIES.map((berry, i) => (
          <Berry key={i} berry={berry} progress={scrollYProgress} />
        ))}
      </div>

      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-28 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8 lg:pb-28 lg:pt-36">
        <div>
          <motion.p
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3.5 py-1.5 text-xs font-semibold text-white/85 backdrop-blur"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-leaf opacity-70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-leaf" />
            </span>
            Gestão de colheita de mirtilo
          </motion.p>

          <h1
            className="mt-6 text-[2.5rem] font-extrabold leading-[1.04] sm:text-6xl lg:text-[3.3rem] xl:text-[3.9rem]"
            aria-label="Cada caixa pesada. Cada quilo com nome."
          >
            {HEADLINE.map((line, row) => (
              <span key={row} className={`block ${row === 1 ? "text-leaf" : ""}`}>
                {line.map((word, col) => (
                  <span key={col} className="inline-block overflow-hidden pb-1 align-bottom">
                    <motion.span
                      className="inline-block"
                      initial={{ y: "110%" }}
                      animate={{ y: 0 }}
                      transition={{ duration: 0.7, delay: 0.15 + (row * 3 + col) * 0.07, ease: [0.2, 0.7, 0.2, 1] }}
                    >
                      {word}
                      {col < line.length - 1 && "\u00A0"}
                    </motion.span>
                  </span>
                ))}
              </span>
            ))}
          </h1>

          <motion.p
            className="mt-6 max-w-xl text-lg leading-relaxed text-white/75"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.75 }}
          >
            O MirtiloTrack liga a balança à app, identifica o trabalhador pelo cartão QR e regista cada caixa com
            um toque. Entradas, saídas, ranking e folha de horas ficam feitos ao longo do dia, sem papel.
          </motion.p>

          <motion.div
            className="mt-8 flex flex-wrap items-center gap-3"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.9 }}
          >
            <a
              href="#funcionalidades"
              className="group inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-3.5 font-display text-base font-bold text-night shadow-xl shadow-black/25 transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              Ver funcionalidades
              <ArrowDown className="h-4 w-4 transition-transform group-hover:translate-y-0.5" />
            </a>
            {APP_URL ? (
              <a
                href={APP_URL}
                className="group inline-flex items-center gap-2 rounded-2xl border border-white/25 px-6 py-3.5 font-display text-base font-bold text-white transition-colors hover:bg-white/10"
              >
                Abrir a app
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </a>
            ) : (
              <a
                href="#como-funciona"
                className="inline-flex items-center gap-2 rounded-2xl border border-white/25 px-6 py-3.5 font-display text-base font-bold text-white transition-colors hover:bg-white/10"
              >
                Como funciona
              </a>
            )}
          </motion.div>
        </div>

        <motion.div
          className="relative"
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.35, ease: [0.2, 0.7, 0.2, 1] }}
        >
          <motion.div
            className="absolute left-1/2 top-1/2 -z-10 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#5b55f5]/45 blur-[90px]"
            style={{ scale: glowScale }}
          />
          <motion.div style={{ y: phoneY }}>
            <PhoneDemo />
          </motion.div>

          {/* Floating summary cards (demo figures) */}
          <div className="drift absolute -left-2 top-[22%] hidden rounded-2xl border border-white/15 bg-white/95 px-4 py-3 text-foreground shadow-2xl sm:block lg:-left-10">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              <Trophy className="h-3.5 w-3.5 text-primary" /> 1.º do dia
            </p>
            <p className="font-display text-base font-bold leading-tight">{leader.name}</p>
            <p className="tabular text-sm font-semibold text-primary">{fmt(leader.kg)} kg</p>
          </div>
          <div
            className="drift absolute -right-1 bottom-[16%] hidden rounded-2xl border border-white/15 bg-white/95 px-4 py-3 text-foreground shadow-2xl sm:block lg:-right-6"
            style={{ animationDelay: "-3.5s" }}
          >
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              <Gauge className="h-3.5 w-3.5 text-primary" /> Equipa
            </p>
            <p className="tabular font-display text-2xl font-extrabold leading-tight">
              {fmt(TOTAL_KG / TOTAL_HOURS)}
              <span className="ml-1 text-sm font-bold text-muted-foreground">kg/h</span>
            </p>
          </div>
        </motion.div>
      </div>

      {/* Curve into the light page */}
      <svg
        className="block h-10 w-full text-background sm:h-16"
        viewBox="0 0 1440 64"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M0 64V28C240 4 480 0 720 12s480 36 720 16v36Z" fill="currentColor" />
      </svg>
    </section>
  );
}
