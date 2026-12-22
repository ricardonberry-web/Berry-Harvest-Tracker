import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";
import { Reveal, SectionHeading } from "@/components/Reveal";

const QUESTIONS = [
  {
    q: "É preciso instalar alguma coisa?",
    a: "Não. O MirtiloTrack abre no Chrome e pode ser adicionado ao ecrã inicial, onde passa a abrir em ecrã inteiro como qualquer outra app.",
  },
  {
    q: "E se a balança não estiver ligada?",
    a: "O separador Pesar tem um modo manual: escreve-se o peso e regista-se com Enter. A app lembra-se do último modo usado em cada dispositivo.",
  },
  {
    q: "Funciona sem internet?",
    a: "As pesagens são guardadas no servidor, por isso é precisa ligação. Quando ela falha, aparece um aviso no topo do ecrã a dizer que os registos não estão a ser guardados.",
  },
  {
    q: "Posso corrigir uma pesagem errada?",
    a: "Sim. A última caixa pode ser anulada logo a seguir, e qualquer pesagem do dia pode ser corrigida ou apagada. As pesagens corrigidas ficam marcadas como editadas.",
  },
  {
    q: "Porque é que um trabalhador não consegue pesar?",
    a: "Só pesa quem deu entrada nesse dia e está activo. Se faltar a entrada, o próprio ecrã de pesagem tem um botão para a dar no momento.",
  },
  {
    q: "Como se calcula o kg por hora?",
    a: "Divide-se o peso total de cada trabalhador pelas horas reais entre a entrada e a saída, somando os vários turnos do dia.",
  },
];

export function Faq() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section id="perguntas" className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
      <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <SectionHeading
          eyebrow="Perguntas"
          title="O que costumam perguntar"
          lead="Respostas curtas sobre o dia-a-dia com a app."
        />
        <Reveal>
          <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-card">
            {QUESTIONS.map((item, i) => {
              const isOpen = open === i;
              return (
                <li key={item.q}>
                  <h3 className="font-sans text-base font-semibold tracking-normal">
                    <button
                      type="button"
                      onClick={() => setOpen(isOpen ? null : i)}
                      aria-expanded={isOpen}
                      aria-controls={`faq-${i}`}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-muted/60 sm:px-6"
                    >
                      {item.q}
                      <motion.span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                          isOpen ? "bg-primary text-white" : "bg-muted text-muted-foreground"
                        }`}
                        animate={{ rotate: isOpen ? 45 : 0 }}
                        transition={{ type: "spring", stiffness: 300, damping: 20 }}
                      >
                        <Plus className="h-4 w-4" />
                      </motion.span>
                    </button>
                  </h3>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        id={`faq-${i}`}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: [0.2, 0.7, 0.2, 1] }}
                        className="overflow-hidden"
                      >
                        <p className="px-5 pb-5 text-[15px] leading-relaxed text-muted-foreground sm:px-6">{item.a}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </li>
              );
            })}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
