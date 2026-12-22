import { Database, Scale, ScanLine, Smartphone, type LucideIcon } from "lucide-react";
import { motion } from "framer-motion";
import { Reveal, SectionHeading } from "@/components/Reveal";

const NODES: { icon: LucideIcon; title: string; detail: string }[] = [
  { icon: Scale, title: "Balança", detail: "Baxtran, saída RS-232" },
  { icon: Smartphone, title: "App", detail: "Chrome, Web Serial" },
  { icon: Database, title: "Servidor", detail: "API e base de dados" },
];

const LINKS = ["Cabo USB-série", "Internet"];

const SPECS = [
  { term: "Balança", text: "Baxtran com saída RS-232, ligada por conversor USB-série. A app volta a ligar-se sozinha à porta já autorizada." },
  { term: "Dispositivo", text: "Um equipamento com Chrome e Web Serial. Instala-se a partir do browser e abre em ecrã inteiro." },
  { term: "Leitor de códigos", text: "Opcional. Qualquer leitor que funcione como teclado, por USB ou Bluetooth; a câmara também serve." },
  { term: "Cartões", text: "Crachás com QR ou código de barras, gerados na app e exportados prontos a imprimir." },
];

function Connector({ label, delay }: { label: string; delay: number }) {
  return (
    <div className="flex flex-col items-center gap-2 lg:flex-1 lg:flex-row">
      <div className="relative h-12 w-0.5 bg-white/20 lg:h-0.5 lg:w-full">
        {[0, 0.8, 1.6].map((offset) => (
          <span key={offset}>
            <span
              className="travel absolute -top-[3px] hidden h-2 w-2 rounded-full bg-leaf shadow-[0_0_10px_2px_rgba(53,196,102,0.8)] lg:block"
              style={{ animationDelay: `${delay + offset}s` }}
            />
            <span
              className="travel-y absolute -left-[3px] h-2 w-2 rounded-full bg-leaf shadow-[0_0_10px_2px_rgba(53,196,102,0.8)] lg:hidden"
              style={{ animationDelay: `${delay + offset}s` }}
            />
          </span>
        ))}
        <span className="absolute left-4 top-1/2 -translate-y-1/2 whitespace-nowrap text-[11px] font-semibold text-white/60 lg:left-1/2 lg:top-3 lg:-translate-x-1/2 lg:translate-y-0">
          {label}
        </span>
      </div>
    </div>
  );
}

export function Hardware() {
  return (
    <section
      id="equipamento"
      className="relative isolate overflow-hidden bg-night text-white"
      style={{ backgroundImage: "linear-gradient(160deg, #0d0a36 0%, #1c1670 100%)" }}
    >
      <div className="dot-grid absolute inset-0 -z-10 [mask-image:linear-gradient(180deg,transparent,black_30%,black_70%,transparent)]" />
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
        <SectionHeading
          onDark
          eyebrow="Equipamento"
          title="Do prato da balança à base de dados"
          lead="Sem caixas pretas: uma balança, um cabo e um browser. Cada leitura segue este caminho."
        />

        <Reveal className="mt-12">
          <div className="flex flex-col items-center rounded-3xl border border-white/12 bg-white/[0.04] p-6 backdrop-blur sm:p-10 lg:flex-row lg:items-center">
            {NODES.map((node, i) => (
              <div key={node.title} className="contents">
                <motion.div
                  className="flex w-full max-w-[220px] shrink-0 flex-col items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.07] px-5 py-5 text-center lg:w-[190px]"
                  initial={{ opacity: 0, scale: 0.85 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{ type: "spring", stiffness: 240, damping: 20, delay: i * 0.18 }}
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-night-2">
                    <node.icon className="h-6 w-6" />
                  </span>
                  <span className="font-display text-lg font-bold leading-tight">{node.title}</span>
                  <span className="text-xs font-medium text-white/60">{node.detail}</span>
                </motion.div>
                {i < NODES.length - 1 && <Connector label={LINKS[i]} delay={i * 0.4} />}
              </div>
            ))}
          </div>
        </Reveal>

        <Reveal className="mt-4">
          <p className="flex items-center gap-2.5 rounded-2xl border border-white/12 bg-white/[0.04] px-5 py-3.5 text-sm text-white/70">
            <ScanLine className="h-5 w-5 shrink-0 text-leaf" />
            O leitor de códigos liga-se ao mesmo dispositivo e escreve o ID do trabalhador como se fosse um teclado.
          </p>
        </Reveal>

        <dl className="mt-12 grid gap-x-10 gap-y-7 sm:grid-cols-2">
          {SPECS.map((spec, i) => (
            <Reveal key={spec.term} delay={(i % 2) * 0.08}>
              <div className="border-l-2 border-leaf/60 pl-4">
                <dt className="font-display text-lg font-bold">{spec.term}</dt>
                <dd className="mt-1 text-[15px] leading-relaxed text-white/70">{spec.text}</dd>
              </div>
            </Reveal>
          ))}
        </dl>
      </div>
    </section>
  );
}
