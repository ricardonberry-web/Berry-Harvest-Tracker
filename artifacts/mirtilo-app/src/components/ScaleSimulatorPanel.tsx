import { useEffect, useState, useSyncExternalStore } from "react";
import { ChevronDown, ChevronUp, FlaskConical, Pause, Play, Unplug } from "lucide-react";
import {
  SIM_CAPACITY_GRAMS,
  scaleSimulator,
  setSimulatorEnabled,
  type SimMode,
} from "@/lib/scale-simulator";
import { cn } from "@/lib/utils";

const PRESETS = [0, 500, 1500, 3000, 4500, 8000];

const fieldClass =
  "w-full h-10 px-2.5 rounded-lg border border-border bg-background text-sm font-mono font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/40";
const labelClass = "block text-[11px] font-bold uppercase tracking-wide text-muted-foreground mb-1";

/**
 * Floating control panel for the simulated scale. It plays the part of the
 * physical scale: what is set here is what the app receives over the
 * (simulated) serial link.
 */
export default function ScaleSimulatorPanel() {
  const sim = useSyncExternalStore(scaleSimulator.subscribe, scaleSimulator.getState);
  // On narrower screens the open panel sits over the weighing card, so start collapsed there.
  const [open, setOpen] = useState(() => window.innerWidth >= 1400);
  // Text being typed in the weight box; committed on Enter / blur.
  const [draft, setDraft] = useState<string | null>(null);

  // Keep the weight box in step when the weight changes elsewhere (slider, presets, auto mode).
  useEffect(() => { setDraft(null); }, [sim.targetGrams]);

  const commitDraft = () => {
    if (draft === null) return;
    const grams = parseInt(draft, 10);
    setDraft(null);
    if (Number.isFinite(grams)) scaleSimulator.setWeight(grams);
  };

  const isAuto = sim.mode === "auto";
  const linkText = !sim.connected ? "À espera que a app ligue"
    : sim.paused ? "Ligada · envio em pausa"
    : "Ligada · a enviar";

  return (
    <aside
      className="fixed right-2 top-[4.75rem] z-30 w-[min(20rem,calc(100vw-1rem))] rounded-2xl border-2 border-warning bg-card shadow-xl text-foreground"
      aria-label="Simulador de balança"
      data-testid="scale-simulator"
    >
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-2 px-3 py-2.5 text-left"
        aria-expanded={open}
        data-testid="button-simulator-toggle"
      >
        <FlaskConical className="w-4 h-4 shrink-0 text-warning-foreground" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold leading-tight">Simulador de balança</span>
          <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <span
              className={cn(
                "w-1.5 h-1.5 rounded-full shrink-0",
                !sim.connected ? "bg-muted-foreground/40" : sim.paused ? "bg-warning" : "bg-success",
              )}
            />
            <span className="truncate" data-testid="text-simulator-link">{linkText}</span>
          </span>
        </span>
        <span className="font-mono text-sm font-bold tabular-nums shrink-0" data-testid="text-simulator-display">
          {sim.overload ? "OL" : `${sim.displayGrams} g`}
        </span>
        {open ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
      </button>

      {open && (
        <div className="px-3 pb-3 space-y-3 border-t border-border pt-3">
          {/* Mode */}
          <div role="radiogroup" aria-label="Modo do simulador" className="grid grid-cols-2 gap-1 p-1 bg-muted/60 rounded-xl">
            {([
              { mode: "manual" as SimMode, label: "Manual" },
              { mode: "auto" as SimMode, label: "Automático" },
            ]).map(({ mode, label }) => (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={sim.mode === mode}
                onClick={() => scaleSimulator.setMode(mode)}
                className={cn(
                  "h-9 rounded-lg text-sm font-bold transition-colors",
                  sim.mode === mode ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
                data-testid={`simulator-mode-${mode}`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Manual: choose the weight on the platform */}
          {!isAuto && (
            <div className="space-y-2.5">
              <div>
                <label htmlFor="sim-weight" className={labelClass}>Peso na balança (g)</label>
                <input
                  id="sim-weight"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={SIM_CAPACITY_GRAMS}
                  step={5}
                  value={draft ?? String(sim.targetGrams)}
                  onChange={e => setDraft(e.target.value)}
                  onBlur={commitDraft}
                  onKeyDown={e => { if (e.key === "Enter") commitDraft(); }}
                  className={cn(fieldClass, "h-12 text-xl")}
                  data-testid="input-simulator-weight"
                />
              </div>
              <input
                type="range"
                min={0}
                max={SIM_CAPACITY_GRAMS}
                step={5}
                value={sim.targetGrams}
                onChange={e => scaleSimulator.setWeight(Number(e.target.value))}
                className="w-full accent-primary"
                aria-label="Peso na balança"
                data-testid="slider-simulator-weight"
              />
              <div className="flex flex-wrap gap-1.5">
                {PRESETS.map(g => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => scaleSimulator.setWeight(g)}
                    className={cn(
                      "h-8 px-2.5 rounded-lg border text-xs font-bold tabular-nums transition-colors",
                      !sim.overload && sim.targetGrams === g
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card text-muted-foreground border-border hover:bg-muted/60 hover:text-foreground",
                    )}
                    data-testid={`simulator-preset-${g}`}
                  >
                    {g === 0 ? "Vazia" : `${g} g`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => scaleSimulator.setOverload(!sim.overload)}
                  aria-pressed={sim.overload}
                  className={cn(
                    "h-8 px-2.5 rounded-lg border text-xs font-bold transition-colors",
                    sim.overload
                      ? "bg-destructive text-destructive-foreground border-destructive"
                      : "bg-card text-muted-foreground border-border hover:bg-muted/60 hover:text-foreground",
                  )}
                  data-testid="simulator-overload"
                >
                  Sobrecarga
                </button>
              </div>
            </div>
          )}

          {/* Auto: boxes come and go on their own */}
          {isAuto && (
            <div className="space-y-2.5">
              <p className="text-xs text-muted-foreground">
                Põe e tira caixas sozinho, com pesos ao acaso dentro do intervalo.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  id="sim-auto-min" label="Peso mín. (g)" value={sim.autoMinGrams} step={50}
                  onCommit={v => scaleSimulator.setAutoConfig({ autoMinGrams: v })}
                />
                <NumberField
                  id="sim-auto-max" label="Peso máx. (g)" value={sim.autoMaxGrams} step={50}
                  onCommit={v => scaleSimulator.setAutoConfig({ autoMaxGrams: v })}
                />
                <NumberField
                  id="sim-auto-hold" label="Caixa pousada (s)" value={sim.autoHoldSeconds} step={1}
                  onCommit={v => scaleSimulator.setAutoConfig({ autoHoldSeconds: v })}
                />
                <NumberField
                  id="sim-auto-gap" label="Intervalo vazia (s)" value={sim.autoGapSeconds} step={1}
                  onCommit={v => scaleSimulator.setAutoConfig({ autoGapSeconds: v })}
                />
              </div>
              <p className="text-xs font-semibold" data-testid="text-simulator-phase">
                {!sim.connected ? "Começa quando a app ligar a balança."
                  : sim.autoPhase === "loaded" ? `Caixa n.º ${sim.autoBoxes} na balança · ${sim.targetGrams} g`
                  : "Balança vazia · a aguardar a próxima caixa"}
              </p>
            </div>
          )}

          {/* What the scale is sending right now */}
          <div className="rounded-lg bg-muted/50 px-2.5 py-2 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              <span>Enviado à app</span>
              <span className={sim.overload ? "text-destructive" : sim.stable ? "text-success" : "text-warning-foreground"}>
                {sim.overload ? "Sobrecarga" : sim.stable ? "Estável" : "Instável"}
              </span>
            </div>
            <div className="font-mono text-xs break-all min-h-4" data-testid="text-simulator-frame">
              {sim.connected && !sim.paused ? sim.lastFrame : "—"}
            </div>
          </div>

          {/* Faults */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!sim.connected}
              onClick={() => scaleSimulator.setPaused(!sim.paused)}
              className="h-9 inline-flex items-center justify-center gap-1.5 rounded-lg border border-border text-xs font-bold hover:bg-muted/60 disabled:opacity-40 disabled:pointer-events-none"
              title="A ligação fica aberta mas a balança deixa de enviar (desligada ou fora de alcance)"
              data-testid="simulator-pause"
            >
              {sim.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              {sim.paused ? "Retomar envio" : "Pausar envio"}
            </button>
            <button
              type="button"
              disabled={!sim.connected}
              onClick={() => scaleSimulator.dropLink()}
              className="h-9 inline-flex items-center justify-center gap-1.5 rounded-lg border border-destructive/40 text-destructive text-xs font-bold hover:bg-destructive/10 disabled:opacity-40 disabled:pointer-events-none"
              title="Simula a perda da ligação Bluetooth"
              data-testid="simulator-drop"
            >
              <Unplug className="w-3.5 h-3.5" /> Cortar ligação
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span>Registos ficam marcados como "simulador".</span>
            <button
              type="button"
              onClick={() => setSimulatorEnabled(false)}
              className="shrink-0 font-bold underline underline-offset-2 hover:text-foreground"
              data-testid="simulator-disable"
            >
              Desativar
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}

/** Number box that commits on Enter / blur, so half-typed values are never applied. */
function NumberField({
  id, label, value, step, onCommit,
}: {
  id: string;
  label: string;
  value: number;
  step: number;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const n = Number(draft);
    setDraft(null);
    if (Number.isFinite(n)) onCommit(n);
  };
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={0}
        step={step}
        value={draft ?? String(value)}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e => { if (e.key === "Enter") commit(); }}
        className={fieldClass}
        data-testid={`input-${id}`}
      />
    </div>
  );
}
