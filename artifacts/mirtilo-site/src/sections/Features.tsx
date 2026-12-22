import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useInView } from "framer-motion";
import {
  BellRing,
  Check,
  FileImage,
  FileSpreadsheet,
  FileText,
  KeyRound,
  PencilLine,
  Search,
  Smartphone,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { Reveal, SectionHeading } from "@/components/Reveal";
import { QUALITY, WORKERS, fmt, initials } from "@/lib/demo";

/** Runs `tick` every `ms` only while the element is on screen. */
function useLoop(ms: number, tick: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-40px" });
  const saved = useRef(tick);
  saved.current = tick;
  useEffect(() => {
    if (!inView) return;
    const id = setInterval(() => saved.current(), ms);
    return () => clearInterval(id);
  }, [inView, ms]);
  return ref;
}

function Card({
  title,
  text,
  children,
  className = "",
  delay = 0,
}: {
  title: string;
  text: string;
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <Reveal delay={delay} className={className}>
      <motion.article
        className="group flex h-full flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-sm"
        whileHover={{ y: -4 }}
        transition={{ type: "spring", stiffness: 300, damping: 22 }}
      >
        <div className="relative flex min-h-[210px] flex-1 items-center justify-center overflow-hidden bg-gradient-to-br from-primary/[0.07] via-transparent to-leaf/[0.08] p-5">
          {children}
        </div>
        <div className="border-t border-border p-5 sm:p-6">
          <h3 className="text-lg sm:text-xl">{title}</h3>
          <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{text}</p>
        </div>
      </motion.article>
    </Reveal>
  );
}

/* ── Scale: live readings arriving over the serial line ───────────────── */

const READINGS = [
  { grams: 0, stable: true },
  { grams: 812, stable: false },
  { grams: 1964, stable: false },
  { grams: 2391, stable: false },
  { grams: 2345, stable: true },
  { grams: 2345, stable: true },
  { grams: 2345, stable: true },
];

function ScaleViz() {
  const [n, setN] = useState(0);
  const ref = useLoop(750, () => setN((v) => v + 1));
  const current = READINGS[n % READINGS.length];
  const lines = Array.from({ length: 4 }, (_, k) => n - 3 + k).filter((i) => i >= 0);

  return (
    <div ref={ref} className="grid w-full max-w-lg items-center gap-4 sm:grid-cols-[1fr_1.1fr]">
      <div className="rounded-2xl bg-night p-3.5 font-mono text-[12px] leading-6 text-white/55 shadow-lg">
        <p className="mb-1 flex items-center gap-1.5 font-sans text-[10px] font-bold uppercase tracking-wider text-white/45">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-leaf" /> RS-232 · leitura contínua
        </p>
        <div className="h-24 overflow-hidden">
          <AnimatePresence initial={false}>
            {lines.map((i) => {
              const r = READINGS[i % READINGS.length];
              return (
                <motion.p
                  key={i}
                  layout
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  className={`tabular whitespace-pre ${i === n ? "text-white" : ""}`}
                >
                  <span className={r.stable ? "text-leaf" : "text-amber-300"}>{r.stable ? "estável " : "instável"}</span>
                  {"  "}
                  {fmt(r.grams / 1000, 3).padStart(6, " ")} kg
                </motion.p>
              );
            })}
          </AnimatePresence>
        </div>
      </div>
      <div
        className={`rounded-2xl border-2 bg-card px-4 py-5 text-center transition-colors duration-300 ${
          current.stable && current.grams > 0 ? "border-success/50" : "border-border"
        }`}
      >
        <p className="tabular font-display text-5xl font-extrabold leading-none">
          {fmt(current.grams / 1000, 3)}
          <span className="ml-1 text-xl font-bold text-muted-foreground">kg</span>
        </p>
        <p
          className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
            current.grams === 0
              ? "bg-muted text-muted-foreground"
              : current.stable
                ? "bg-success/15 text-success"
                : "bg-warning/20 text-amber-800"
          }`}
        >
          {current.grams === 0 ? "Balança a zero" : current.stable ? "Peso estável" : "A estabilizar…"}
        </p>
      </div>
    </div>
  );
}

/* ── QR identification ────────────────────────────────────────────────── */

const QR_SIZE = 21;

/** Decorative QR-like pattern (not a scannable code), fixed so it never flickers. */
const QR_CELLS: boolean[] = (() => {
  let seed = 20261222;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const inFinder = (r: number, c: number) =>
    (r < 8 && c < 8) || (r < 8 && c >= QR_SIZE - 8) || (r >= QR_SIZE - 8 && c < 8);
  return Array.from({ length: QR_SIZE * QR_SIZE }, (_, i) => {
    const r = Math.floor(i / QR_SIZE);
    const c = i % QR_SIZE;
    return !inFinder(r, c) && rand() > 0.5;
  });
})();

function Finder({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <rect x={x} y={y} width={7} height={7} rx={1.2} />
      <rect x={x + 1} y={y + 1} width={5} height={5} rx={0.6} fill="white" />
      <rect x={x + 2} y={y + 2} width={3} height={3} rx={0.5} />
    </g>
  );
}

function QrViz() {
  const [n, setN] = useState(0);
  const ref = useLoop(2600, () => setN((v) => v + 1));
  const worker = WORKERS[n % WORKERS.length];

  return (
    <div ref={ref} className="flex flex-col items-center gap-3">
      <div className="relative rounded-2xl bg-white p-3 shadow-lg ring-1 ring-border">
        <svg viewBox={`0 0 ${QR_SIZE} ${QR_SIZE}`} className="h-28 w-28 fill-foreground" aria-hidden="true">
          {QR_CELLS.map((on, i) =>
            on ? <rect key={i} x={i % QR_SIZE} y={Math.floor(i / QR_SIZE)} width={1.02} height={1.02} /> : null,
          )}
          <Finder x={0} y={0} />
          <Finder x={QR_SIZE - 7} y={0} />
          <Finder x={0} y={QR_SIZE - 7} />
        </svg>
        <span className="scan-line absolute left-2 right-2 h-0.5 rounded-full bg-leaf shadow-[0_0_10px_3px_rgba(53,196,102,0.7)]" />
      </div>
      <div className="h-10">
        <AnimatePresence mode="wait">
          <motion.p
            key={worker.id}
            className="flex items-center gap-2 rounded-full border border-border bg-card py-1.5 pl-1.5 pr-4 text-sm font-semibold shadow-sm"
            initial={{ opacity: 0, scale: 0.85, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ type: "spring", stiffness: 380, damping: 24 }}
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 font-display text-[11px] font-bold text-primary">
              {initials(worker.name)}
            </span>
            {worker.name}
            <span className="tabular text-xs font-medium text-muted-foreground">{worker.id}</span>
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ── Attendance: shift bars on a day axis ─────────────────────────────── */

const DAY_START = 7;
const DAY_END = 17;
const NOW = 16.5;

function toHours(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h + m / 60;
}

function AttendanceViz() {
  const rows = WORKERS.slice(0, 6);
  const pct = (h: number) => ((h - DAY_START) / (DAY_END - DAY_START)) * 100;

  return (
    <div className="w-full max-w-md">
      <ul className="space-y-2">
        {rows.map((w, i) => {
          const start = toHours(w.checkIn);
          const end = w.checkOut ? toHours(w.checkOut) : NOW;
          return (
            <li key={w.id} className="grid grid-cols-[4.5rem_1fr_2.75rem] items-center gap-2 text-xs">
              <span className="truncate font-semibold">{w.name.split(" ")[0]}</span>
              <span className="relative h-4 rounded-full bg-muted">
                <motion.span
                  className={`absolute inset-y-0 rounded-full ${w.checkOut ? "bg-primary" : "bg-success"}`}
                  style={{ left: `${pct(start)}%`, originX: 0 }}
                  initial={{ width: 0 }}
                  whileInView={{ width: `${pct(end) - pct(start)}%` }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{ duration: 0.9, delay: 0.15 + i * 0.08, ease: [0.2, 0.7, 0.2, 1] }}
                >
                  {!w.checkOut && (
                    <span className="absolute -right-0.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 animate-ping rounded-full bg-success" />
                  )}
                </motion.span>
              </span>
              <span className="tabular text-right font-bold text-muted-foreground">
                {w.checkOut ? `${fmt(w.hours)} h` : "agora"}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 grid grid-cols-[4.5rem_1fr_2.75rem] gap-2 text-[10px] font-medium text-muted-foreground">
        <span />
        <span className="tabular flex justify-between">
          <span>7h</span>
          <span>12h</span>
          <span>17h</span>
        </span>
        <span />
      </div>
      <p className="mt-3 flex items-center justify-center gap-4 text-[11px] font-semibold text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-primary" /> Turno fechado
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-success" /> No terreno
        </span>
      </p>
    </div>
  );
}

/* ── Timesheet: hours × rate ──────────────────────────────────────────── */

const WEEK_HOURS = 38.5;

function TimesheetViz() {
  const [rate, setRate] = useState(7.5);
  const total = WEEK_HOURS * rate;

  return (
    <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold">Maria Silva</span>
        <span className="tabular font-medium text-muted-foreground">{fmt(WEEK_HOURS)} h esta semana</span>
      </div>
      <label className="mt-4 block">
        <span className="flex items-baseline justify-between text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Valor por hora
          <span className="tabular font-display text-base normal-case tracking-normal text-foreground">
            {fmt(rate, 2)} €
          </span>
        </span>
        <input
          type="range"
          min={5}
          max={15}
          step={0.25}
          value={rate}
          onChange={(e) => setRate(Number(e.target.value))}
          className="mt-2 w-full accent-[hsl(var(--primary))]"
          aria-label="Valor por hora, em euros"
        />
      </label>
      <div className="mt-3 flex items-end justify-between rounded-xl bg-primary/5 px-3.5 py-3">
        <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">A pagar</span>
        <motion.span
          key={total}
          className="tabular font-display text-3xl font-extrabold text-primary"
          initial={{ opacity: 0.4, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
        >
          {fmt(total, 2)} €
        </motion.span>
      </div>
    </div>
  );
}

/* ── Quality issues ───────────────────────────────────────────────────── */

function QualityViz() {
  const [n, setN] = useState(0);
  const ref = useLoop(1400, () => setN((v) => v + 1));
  const selected = n % QUALITY.length;
  const max = QUALITY[0].count;

  return (
    <div ref={ref} className="w-full max-w-xs">
      <div className="flex flex-wrap justify-center gap-1.5">
        {QUALITY.map((q, i) => (
          <motion.span
            key={q.key}
            className={`rounded-full border px-3 py-1 text-xs font-bold ${
              i === selected ? q.chip : "border-border bg-card text-muted-foreground"
            }`}
            animate={{ scale: i === selected ? 1.08 : 1 }}
            transition={{ type: "spring", stiffness: 400, damping: 18 }}
          >
            {q.label}
          </motion.span>
        ))}
      </div>
      <ul className="mt-5 space-y-1.5">
        {QUALITY.map((q, i) => (
          <li key={q.key} className="grid grid-cols-[5rem_1fr_1rem] items-center gap-2 text-xs">
            <span className="font-medium text-muted-foreground">{q.label}</span>
            <span className="h-2 rounded-full bg-muted">
              <motion.span
                className="block h-full rounded-full bg-primary"
                initial={{ width: 0 }}
                whileInView={{ width: `${(q.count / max) * 100}%` }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.7, delay: 0.2 + i * 0.08 }}
              />
            </span>
            <span className="tabular text-right font-bold">{q.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── Daily checklist ──────────────────────────────────────────────────── */

const CHECKS = [
  "Balança ligada e estável",
  "Tara feita com recipiente vazio",
  "Cabo USB-OTG bem ligado",
];

function ChecklistViz() {
  const [n, setN] = useState(0);
  const ref = useLoop(1000, () => setN((v) => (v + 1) % (CHECKS.length + 3)));

  return (
    <div ref={ref} className="w-full max-w-xs space-y-2">
      {CHECKS.map((label, i) => {
        const done = n > i;
        return (
          <div
            key={label}
            className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors duration-300 ${
              done ? "border-success/40 bg-success/5" : "border-border bg-card"
            }`}
          >
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors duration-300 ${
                done ? "border-success bg-success text-white" : "border-muted-foreground/40"
              }`}
            >
              <AnimatePresence>
                {done && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    transition={{ type: "spring", stiffness: 500, damping: 18 }}
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={3.5} />
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
            {label}
          </div>
        );
      })}
    </div>
  );
}

/* ── Exports ──────────────────────────────────────────────────────────── */

const FILES: { icon: LucideIcon; ext: string; what: string }[] = [
  { icon: FileSpreadsheet, ext: "CSV", what: "Ranking e folha de horas" },
  { icon: FileImage, ext: "PNG", what: "Cartão de ranking e crachás QR" },
  { icon: FileText, ext: "PDF", what: "Folha de horas e ranking" },
];

function ExportViz() {
  return (
    <div className="flex w-full max-w-xs flex-col gap-2">
      {FILES.map((file, i) => (
        <motion.div
          key={file.ext}
          className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 shadow-sm"
          initial={{ opacity: 0, x: -24 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ type: "spring", stiffness: 220, damping: 20, delay: 0.15 + i * 0.12 }}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <file.icon className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block font-display text-sm font-bold leading-tight">.{file.ext.toLowerCase()}</span>
            <span className="block truncate text-xs text-muted-foreground">{file.what}</span>
          </span>
        </motion.div>
      ))}
    </div>
  );
}

/* ── Smaller capabilities ─────────────────────────────────────────────── */

const EXTRAS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: PencilLine, title: "Corrigir e anular", text: "A última caixa anula-se com um toque; qualquer pesagem pode ser corrigida e fica marcada como editada." },
  { icon: KeyRound, title: "Acesso por código", text: "Administrador e operadores entram com o seu código. Cada acesso fica registado." },
  { icon: WifiOff, title: "Aviso sem internet", text: "Se a ligação cair, a app avisa de imediato que os registos não estão a ser guardados." },
  { icon: Smartphone, title: "Instala-se como app", text: "Abre em ecrã inteiro a partir do ecrã inicial, sem loja de aplicações." },
  { icon: BellRing, title: "Sinal sonoro", text: "Um som confirma o registo e outro avisa do erro, para não ter de olhar para o ecrã." },
  { icon: Search, title: "Pesquisa em todo o lado", text: "Todas as listas têm pesquisa, filtros e ordenação, e ignoram acentos." },
];

export function Features() {
  return (
    <section id="funcionalidades" className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
      <SectionHeading
        eyebrow="Funcionalidades"
        title="Tudo o que o dia de colheita pede, num só ecrã"
        lead="Quatro separadores: Pesar, Entrada/Saída, Ranking e Equipa. Cada um faz uma coisa e fá-la depressa."
      />

      <div className="mt-12 grid gap-4 lg:grid-cols-6">
        <Card
          className="lg:col-span-4"
          title="Pesagem ligada à balança"
          text="A app lê o peso directamente da balança Baxtran e só deixa registar quando a leitura estabiliza. Há também um modo manual, para os dias em que o cabo fica em casa."
        >
          <ScaleViz />
        </Card>
        <Card
          className="lg:col-span-2"
          delay={0.08}
          title="Identificação por QR"
          text="Cada trabalhador tem um cartão. Lê-se com a câmara ou com um leitor de códigos, e troca-se de pessoa sem tocar no ecrã."
        >
          <QrViz />
        </Card>
        <Card
          className="lg:col-span-3"
          title="Entradas e saídas"
          text="Marque a entrada ou a saída de vários trabalhadores de uma vez. Vários turnos por dia, horas calculadas ao minuto, e quem não deu entrada não pesa."
        >
          <AttendanceViz />
        </Card>
        <Card
          className="lg:col-span-3"
          delay={0.08}
          title="Folha de horas"
          text="Escolha o período e o valor por hora: o total a pagar aparece feito. Experimente mover o cursor."
        >
          <TimesheetViz />
        </Card>
        <Card
          className="lg:col-span-2"
          title="Ocorrências de qualidade"
          text="Assinale calibre, pedúnculos, fruta verde ou mole no momento da pesagem. Os totais aparecem por trabalhador e por dia."
        >
          <QualityViz />
        </Card>
        <Card
          className="lg:col-span-2"
          delay={0.08}
          title="Verificação diária"
          text="Antes da primeira pesagem do dia, a app pede a confirmação de que a balança está pronta."
        >
          <ChecklistViz />
        </Card>
        <Card
          className="lg:col-span-2"
          delay={0.16}
          title="Exportações"
          text="Leve os dados para a contabilidade ou afixe o ranking no armazém, sem copiar nada à mão."
        >
          <ExportViz />
        </Card>
      </div>

      <ul className="mt-14 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
        {EXTRAS.map((extra, i) => (
          <Reveal key={extra.title} delay={(i % 3) * 0.07}>
            <li className="flex gap-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <extra.icon className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-base">{extra.title}</h3>
                <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{extra.text}</p>
              </div>
            </li>
          </Reveal>
        ))}
      </ul>
    </section>
  );
}
