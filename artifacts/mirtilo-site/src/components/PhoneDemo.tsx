import { useEffect, useState } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "framer-motion";
import { Check, Clock, QrCode, Scale, Trophy, Users } from "lucide-react";
import { LogoMark, Wordmark } from "@/components/Logo";
import { WORKERS, fmt, initials } from "@/lib/demo";

/**
 * A looping, self-playing replay of the weighing screen: read the card,
 * wait for the scale to settle, register the box.
 */
type Phase = "scan" | "weigh" | "stable" | "saved";

const QUEUE = [
  { worker: 2, grams: 2345 },
  { worker: 0, grams: 2610 },
  { worker: 3, grams: 2180 },
  { worker: 4, grams: 2495 },
];

type Entry = { key: number; name: string; grams: number; time: string };

const START_MINUTES = 10 * 60 + 42;

function clock(step: number): string {
  const total = START_MINUTES + step * 2;
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function PhoneDemo() {
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<Phase>("scan");
  const [history, setHistory] = useState<Entry[]>([
    { key: -1, name: "Rita Fonseca", grams: 2420, time: "10:40" },
    { key: -2, name: "João Costa", grams: 2575, time: "10:38" },
  ]);

  const item = QUEUE[step % QUEUE.length];
  const worker = WORKERS[item.worker];

  const grams = useMotionValue(0);
  const readout = useTransform(grams, (g) => fmt(g / 1000, 3));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controls: ReturnType<typeof animate> | undefined;

    if (phase === "scan") {
      grams.set(0);
      timer = setTimeout(() => setPhase("weigh"), 1700);
    } else if (phase === "weigh") {
      if (reduced) {
        grams.set(item.grams);
        timer = setTimeout(() => setPhase("stable"), 900);
      } else {
        // Overshoot and settle, the way a box lands on a real platform.
        controls = animate(grams, [0, item.grams * 1.06, item.grams * 0.985, item.grams], {
          duration: 1.5,
          times: [0, 0.55, 0.8, 1],
          ease: "easeOut",
          onComplete: () => setPhase("stable"),
        });
      }
    } else if (phase === "stable") {
      timer = setTimeout(() => {
        setHistory((prev) =>
          [{ key: step, name: worker.name, grams: item.grams, time: clock(step) }, ...prev].slice(0, 3),
        );
        setPhase("saved");
      }, 1100);
    } else {
      timer = setTimeout(() => {
        setStep((s) => s + 1);
        setPhase("scan");
      }, 1500);
    }

    return () => {
      if (timer) clearTimeout(timer);
      controls?.stop();
    };
    // `grams` is a stable motion value; the loop is driven by step + phase only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, step]);

  const identified = phase !== "scan";
  const stable = phase === "stable" || phase === "saved";

  return (
    <div
      className="relative mx-auto w-[300px] sm:w-[320px] rounded-[2.6rem] bg-[#0b0a1f] p-2.5 shadow-[0_40px_90px_-20px_rgba(0,0,0,0.65)] ring-1 ring-white/15"
      role="img"
      aria-label="Demonstração do ecrã de pesagem: o cartão é lido, a balança estabiliza e a caixa fica registada."
    >
      <div className="absolute left-1/2 top-2.5 z-10 h-5 w-24 -translate-x-1/2 rounded-b-2xl bg-[#0b0a1f]" />
      <div className="overflow-hidden rounded-[2.05rem] bg-background text-foreground" aria-hidden="true">
        {/* App header */}
        <div className="flex items-center justify-between gap-2 border-b border-border bg-card px-3.5 pb-2.5 pt-7">
          <div className="flex items-center gap-2">
            <LogoMark className="h-7 w-7" />
            <div>
              <Wordmark className="block text-sm leading-tight" />
              <p className="flex items-center gap-1 text-[10px] font-semibold text-success">
                <span className="h-1.5 w-1.5 rounded-full bg-success" />
                Balança ligada
              </p>
            </div>
          </div>
          <span className="rounded-lg border border-border px-2 py-1 text-[10px] font-bold text-foreground">
            Desligar
          </span>
        </div>

        <div className="space-y-2.5 px-3.5 py-3">
          {/* Worker */}
          <div className="relative h-[68px] overflow-hidden rounded-2xl border border-border bg-card">
            <AnimatePresence mode="wait" initial={false}>
              {identified ? (
                <motion.div
                  key={`w-${step}`}
                  className="absolute inset-0 flex items-center gap-3 px-3"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -14 }}
                  transition={{ duration: 0.3 }}
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 font-display text-sm font-bold text-primary">
                    {initials(worker.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-[15px] font-bold leading-tight">{worker.name}</p>
                    <p className="text-[11px] font-medium text-muted-foreground">
                      {worker.id} · Entrada {worker.checkIn}
                    </p>
                  </div>
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-success text-white">
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                </motion.div>
              ) : (
                <motion.div
                  key={`s-${step}`}
                  className="absolute inset-0 flex items-center gap-3 px-3"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                >
                  <span className="relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl bg-foreground text-white">
                    <QrCode className="h-6 w-6" />
                    <span className="scan-line absolute left-0 right-0 h-0.5 bg-leaf shadow-[0_0_8px_2px_rgba(53,196,102,0.8)]" />
                  </span>
                  <div>
                    <p className="font-display text-[15px] font-bold leading-tight">A ler cartão…</p>
                    <p className="text-[11px] font-medium text-muted-foreground">Aproxime o QR do trabalhador</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Weight readout */}
          <div
            className={`rounded-2xl border-2 px-3 py-3.5 text-center transition-colors duration-300 ${
              stable ? "border-success/50 bg-success/5" : "border-border bg-card"
            }`}
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Peso</p>
            <p className="tabular font-display text-[44px] font-extrabold leading-none text-foreground">
              <motion.span>{readout}</motion.span>
              <span className="ml-1 text-lg font-bold text-muted-foreground">kg</span>
            </p>
            <p
              className={`mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                stable
                  ? "bg-success/15 text-success"
                  : phase === "weigh"
                    ? "bg-warning/20 text-amber-800"
                    : "bg-muted text-muted-foreground"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  stable ? "bg-success" : phase === "weigh" ? "animate-pulse bg-warning" : "bg-muted-foreground/50"
                }`}
              />
              {stable ? "Peso estável" : phase === "weigh" ? "A estabilizar…" : "À espera da caixa"}
            </p>
          </div>

          {/* Register */}
          <motion.div
            className={`flex h-12 items-center justify-center gap-2 rounded-2xl font-display text-base font-extrabold tracking-wide text-white transition-colors duration-300 ${
              phase === "saved" ? "bg-success" : stable ? "bg-primary shadow-lg shadow-primary/40" : "bg-primary/35"
            }`}
            animate={phase === "saved" ? { scale: [1, 0.95, 1] } : { scale: 1 }}
            transition={{ duration: 0.3 }}
          >
            {phase === "saved" ? (
              <>
                <Check className="h-5 w-5" strokeWidth={3} /> REGISTADO
              </>
            ) : (
              "REGISTAR"
            )}
          </motion.div>

          {/* Today */}
          <div>
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Últimas caixas
            </p>
            <ul className="h-[108px] space-y-1.5 overflow-hidden">
              <AnimatePresence initial={false}>
                {history.map((entry) => (
                  <motion.li
                    key={entry.key}
                    layout
                    initial={{ opacity: 0, y: -16, backgroundColor: "rgba(5,150,105,0.18)" }}
                    animate={{ opacity: 1, y: 0, backgroundColor: "rgba(255,255,255,1)" }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.45 }}
                    className="flex h-8 items-center justify-between rounded-xl border border-border px-2.5 text-[11px]"
                  >
                    <span className="truncate font-semibold">{entry.name}</span>
                    <span className="tabular flex shrink-0 items-center gap-2 text-muted-foreground">
                      {entry.time}
                      <span className="font-bold text-foreground">{fmt(entry.grams / 1000, 3)} kg</span>
                    </span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </div>
        </div>

        {/* Bottom navigation */}
        <div className="flex justify-around border-t border-border bg-card px-2 pb-3 pt-1.5">
          {[
            { icon: Scale, label: "Pesar", active: true },
            { icon: Clock, label: "Entrada/Saída", active: false },
            { icon: Trophy, label: "Ranking", active: false },
            { icon: Users, label: "Equipa", active: false },
          ].map(({ icon: Icon, label, active }) => (
            <span
              key={label}
              className={`flex flex-col items-center gap-0.5 ${active ? "text-primary" : "text-muted-foreground"}`}
            >
              <span className={`flex h-6 w-11 items-center justify-center rounded-full ${active ? "bg-primary/12" : ""}`}>
                <Icon className="h-4 w-4" strokeWidth={active ? 2.5 : 2} />
              </span>
              <span className="text-[9px] font-bold leading-none">{label}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
