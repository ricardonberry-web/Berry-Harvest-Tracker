import { useMemo, useRef, useState } from "react";
import { motion, useInView } from "framer-motion";
import { Download } from "lucide-react";
import { CountUp } from "@/components/CountUp";
import { Reveal, SectionHeading } from "@/components/Reveal";
import { HOURLY, TOTAL_BOXES, TOTAL_HOURS, TOTAL_KG, WORKERS, fmt, initials } from "@/lib/demo";

type SortKey = "kg" | "rate" | "boxes";

const SORTS: { key: SortKey; label: string; unit: string; decimals: number }[] = [
  { key: "kg", label: "Kg", unit: "kg", decimals: 1 },
  { key: "rate", label: "Kg/h", unit: "kg/h", decimals: 1 },
  { key: "boxes", label: "Caixas", unit: "cx", decimals: 0 },
];

function Ranking() {
  const [sort, setSort] = useState<SortKey>("kg");
  const listRef = useRef<HTMLOListElement>(null);
  const inView = useInView(listRef, { once: true, margin: "-60px" });
  const active = SORTS.find((s) => s.key === sort)!;

  const rows = useMemo(() => {
    const value = (w: (typeof WORKERS)[number]) =>
      sort === "kg" ? w.kg : sort === "rate" ? w.kg / w.hours : w.boxes;
    const list = WORKERS.map((w) => ({ ...w, value: value(w) })).sort((a, b) => b.value - a.value);
    const max = list[0].value;
    return list.map((w) => ({ ...w, share: w.value / max }));
  }, [sort]);

  return (
    <div className="flex h-full flex-col rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl">Ranking do dia</h3>
          <p className="text-sm text-muted-foreground">Toque num critério para reordenar.</p>
        </div>
        <div className="flex rounded-xl bg-muted p-1" role="group" aria-label="Ordenar ranking por">
          {SORTS.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setSort(s.key)}
              aria-pressed={sort === s.key}
              className={`relative rounded-lg px-3.5 py-1.5 text-sm font-bold transition-colors ${
                sort === s.key ? "text-primary" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {sort === s.key && (
                <motion.span
                  layoutId="sort-pill"
                  className="absolute inset-0 rounded-lg bg-card shadow-sm"
                  transition={{ type: "spring", stiffness: 400, damping: 32 }}
                />
              )}
              <span className="relative">{s.label}</span>
            </button>
          ))}
        </div>
      </div>

      <ol ref={listRef} className="mt-6 flex-1 space-y-2.5">
        {rows.map((row, i) => (
          <motion.li
            key={row.id}
            layout
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            className="grid grid-cols-[1.5rem_2.25rem_1fr] items-center gap-3"
          >
            <span className={`tabular text-center font-display text-sm font-bold ${i === 0 ? "text-primary" : "text-muted-foreground"}`}>
              {i + 1}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 font-display text-xs font-bold text-primary">
              {initials(row.name)}
            </span>
            <div className="min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-sm font-semibold">{row.name}</span>
                <span className="tabular shrink-0 text-sm font-bold">
                  {fmt(row.value, active.decimals)}
                  <span className="ml-1 text-xs font-semibold text-muted-foreground">{active.unit}</span>
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                <motion.div
                  className="h-full rounded-full bg-primary"
                  initial={{ width: 0 }}
                  animate={{ width: inView ? `${row.share * 100}%` : 0 }}
                  transition={{ duration: 0.7, ease: [0.2, 0.7, 0.2, 1] }}
                />
              </div>
            </div>
          </motion.li>
        ))}
      </ol>

      <p className="mt-6 flex items-center gap-2 border-t border-border pt-4 text-sm text-muted-foreground">
        <Download className="h-4 w-4 shrink-0 text-primary" />
        Exporta em CSV, ou como cartão em PNG e PDF para partilhar com a equipa.
      </p>
    </div>
  );
}

const W = 560;
const H = 240;
const PAD = { top: 26, right: 8, bottom: 28, left: 34 };
const Y_MAX = 70;
const TICKS = [0, 20, 40, 60];

function HourlyChart() {
  const [hover, setHover] = useState<number | null>(null);
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const band = plotW / HOURLY.length;
  const barW = Math.min(24, band - 10);
  const y = (kg: number) => PAD.top + plotH - (kg / Y_MAX) * plotH;
  const peak = HOURLY.reduce((best, d, i) => (d.kg > HOURLY[best].kg ? i : best), 0);
  const shown = hover ?? peak;

  return (
    <div className="flex h-full flex-col rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-xl">Kg pesados por hora</h3>
          <p className="text-sm text-muted-foreground">Equipa completa, das 7h às 18h.</p>
        </div>
        <p className="tabular text-right text-sm text-muted-foreground" aria-live="polite">
          <span className="font-semibold text-foreground">
            {HOURLY[shown].hour}h–{HOURLY[shown].hour + 1}h
          </span>
          {" · "}
          <span className="font-display text-lg font-bold text-foreground">{fmt(HOURLY[shown].kg)} kg</span>
        </p>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-4 w-full flex-1"
        role="img"
        aria-label={`Gráfico de barras dos quilos pesados por hora. Pico de ${fmt(HOURLY[peak].kg)} kg entre as ${HOURLY[peak].hour}h e as ${HOURLY[peak].hour + 1}h; quebra à hora de almoço.`}
        onMouseLeave={() => setHover(null)}
      >
        {TICKS.map((tick) => (
          <g key={tick}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(tick)}
              y2={y(tick)}
              stroke="hsl(var(--border))"
              strokeWidth={1}
            />
            <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
              {tick}
            </text>
          </g>
        ))}
        {HOURLY.map((d, i) => {
          const x = PAD.left + i * band + (band - barW) / 2;
          const h = (d.kg / Y_MAX) * plotH;
          const dim = hover !== null && hover !== i;
          return (
            <g key={d.hour}>
              <motion.rect
                x={x}
                width={barW}
                rx={4}
                fill="hsl(var(--primary))"
                initial={{ height: 0, y: y(0) }}
                whileInView={{ height: h, y: y(d.kg) }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.7, delay: i * 0.05, ease: [0.2, 0.7, 0.2, 1] }}
                style={{ opacity: dim ? 0.35 : 1, transition: "opacity 150ms" }}
              />
              {i === peak && hover === null && (
                <motion.text
                  x={x + barW / 2}
                  y={y(d.kg) - 8}
                  textAnchor="middle"
                  className="fill-foreground text-[12px] font-bold"
                  initial={{ opacity: 0 }}
                  whileInView={{ opacity: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.9 }}
                >
                  {fmt(d.kg)}
                </motion.text>
              )}
              <text
                x={x + barW / 2}
                y={H - 8}
                textAnchor="middle"
                className={`text-[11px] ${hover === i ? "fill-foreground font-bold" : "fill-muted-foreground"}`}
              >
                {d.hour}h
              </text>
              {/* Full-height hit target, wider than the bar */}
              <rect
                x={PAD.left + i * band}
                y={PAD.top}
                width={band}
                height={plotH + PAD.bottom}
                fill="transparent"
                tabIndex={0}
                aria-label={`${d.hour}h: ${fmt(d.kg)} kg`}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                style={{ outline: "none" }}
              />
            </g>
          );
        })}
        <line x1={PAD.left} x2={W - PAD.right} y1={y(0)} y2={y(0)} stroke="hsl(var(--muted-foreground))" strokeWidth={1} />
        <text x={PAD.left - 8} y={12} textAnchor="end" className="fill-muted-foreground text-[11px]">
          kg
        </text>
      </svg>
    </div>
  );
}

const TILES = [
  { label: "Total pesado", value: TOTAL_KG, decimals: 1, unit: "kg", highlight: true },
  { label: "Caixas", value: TOTAL_BOXES, decimals: 0, unit: "", highlight: false },
  { label: "Horas no terreno", value: TOTAL_HOURS, decimals: 1, unit: "h", highlight: false },
  { label: "Ritmo da equipa", value: TOTAL_KG / TOTAL_HOURS, decimals: 1, unit: "kg/h", highlight: false },
];

export function Insights() {
  return (
    <section id="relatorios" className="border-y border-border bg-muted/60">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading
            eyebrow="Relatórios"
            title="O dia inteiro, legível num relance"
            lead="Os números saem das pesagens e das horas reais de entrada e saída. Nada para somar à mão ao fim do dia."
          />
          <Reveal>
            <p className="rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-muted-foreground">
              Dados de demonstração
            </p>
          </Reveal>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {TILES.map((tile, i) => (
            <Reveal key={tile.label} delay={i * 0.07}>
              <div
                className={`rounded-2xl border p-4 sm:p-5 ${
                  tile.highlight ? "border-primary/30 bg-primary/5" : "border-border bg-card"
                }`}
              >
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{tile.label}</p>
                <p className="mt-1 font-display text-3xl font-extrabold sm:text-4xl">
                  <CountUp value={tile.value} decimals={tile.decimals} />
                  {tile.unit && <span className="ml-1.5 text-base font-bold text-muted-foreground">{tile.unit}</span>}
                </p>
              </div>
            </Reveal>
          ))}
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Reveal>
            <Ranking />
          </Reveal>
          <Reveal delay={0.1}>
            <HourlyChart />
          </Reveal>
        </div>
      </div>
    </section>
  );
}
