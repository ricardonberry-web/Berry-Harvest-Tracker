import { useRef } from "react";
import { motion, useScroll, useSpring } from "framer-motion";
import { Clock, QrCode, Scale, Trophy, type LucideIcon } from "lucide-react";
import { CountUp } from "@/components/CountUp";
import { Reveal, SectionHeading } from "@/components/Reveal";

const FACTS = [
  { value: 1, label: "toque para registar cada caixa" },
  { value: 5, label: "tipos de ocorrência de qualidade" },
  { value: 3, label: "formatos de exportação: CSV, PNG e PDF" },
  { value: 0, label: "folhas de papel no campo" },
];

const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Clock,
    title: "Dar entrada",
    text: "O dia começa com a entrada da equipa. Seleccione quem chegou e marque todos de uma vez.",
  },
  {
    icon: QrCode,
    title: "Identificar",
    text: "Leia o QR do cartão com a câmara ou com um leitor de códigos. Só pesa quem deu entrada nesse dia.",
  },
  {
    icon: Scale,
    title: "Pesar",
    text: "A balança envia o peso para a app. Quando estabiliza, um toque em REGISTAR guarda a caixa.",
  },
  {
    icon: Trophy,
    title: "Acompanhar",
    text: "Ranking, kg por hora e folha de horas actualizam-se ao longo do dia e exportam-se quando quiser.",
  },
];

export function HowItWorks() {
  const ref = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.55"] });
  const line = useSpring(scrollYProgress, { stiffness: 90, damping: 22 });

  return (
    <section id="como-funciona" className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {FACTS.map((fact, i) => (
          <Reveal key={fact.label} delay={i * 0.08}>
            <div className="h-full rounded-2xl border border-border bg-card p-5">
              <dd className="font-display text-5xl font-extrabold text-primary">
                <CountUp value={fact.value} duration={0.9} />
              </dd>
              <dt className="mt-1.5 text-sm font-medium leading-snug text-muted-foreground">{fact.label}</dt>
            </div>
          </Reveal>
        ))}
      </dl>

      <div className="mt-20 lg:mt-28">
        <SectionHeading
          eyebrow="Como funciona"
          title="Do portão ao relatório, em quatro passos"
          lead="O mesmo percurso todos os dias, pensado para quem está de pé, ao sol, com as mãos ocupadas."
        />

        <ol ref={ref} className="relative mt-12 grid gap-8 lg:grid-cols-4 lg:gap-6">
          {/* Track that fills as the steps scroll past: vertical on phones, horizontal on desktop */}
          <div className="absolute bottom-6 left-6 top-6 w-0.5 bg-border lg:bottom-auto lg:left-[12.5%] lg:right-[12.5%] lg:top-6 lg:h-0.5 lg:w-auto" aria-hidden="true">
            <motion.div
              className="hidden h-full w-full origin-left bg-gradient-to-r from-primary to-leaf lg:block"
              style={{ scaleX: line }}
            />
            <motion.div
              className="h-full w-full origin-top bg-gradient-to-b from-primary to-leaf lg:hidden"
              style={{ scaleY: line }}
            />
          </div>

          {STEPS.map((step, i) => (
            <motion.li
              key={step.title}
              className="relative flex gap-5 lg:flex-col lg:items-center lg:gap-5 lg:text-center"
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.55, delay: i * 0.12 }}
            >
              <motion.span
                className="relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-white shadow-lg shadow-primary/30 ring-4 ring-background"
                whileHover={{ rotate: -6, scale: 1.08 }}
                transition={{ type: "spring", stiffness: 300, damping: 14 }}
              >
                <step.icon className="h-5 w-5" />
              </motion.span>
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-primary">Passo {i + 1}</p>
                <h3 className="mt-1 text-xl">{step.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{step.text}</p>
              </div>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}
