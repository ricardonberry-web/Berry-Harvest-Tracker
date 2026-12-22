/**
 * Simulated FFN Baxtran scale.
 *
 * Stands in for the Bluetooth/USB serial port: it exposes the same surface the
 * scale hook uses on a Web Serial `SerialPort` (open / setSignals / readable /
 * close) and streams the same ASCII frames the real indicator sends
 * (`ST,GS:+  1.234kg\r\n`, ten per second). Everything downstream — framing,
 * parser, stability rules, watchdog, error recovery — runs exactly as it does
 * with the real hardware.
 *
 * Turn it on with `?simulador=1` in the address (remembered per device) and
 * off with `?simulador=0` or the panel's "Desativar" button.
 */

const STORAGE_KEY = "mirtilo_scale_sim";
const URL_PARAM = "simulador";

/** scaleId stored with records weighed on the simulator, so they can be told apart. */
export const SIMULATOR_SCALE_ID = "SIMULADOR-01";

function readEnabledFlag(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const param = new URLSearchParams(window.location.search).get(URL_PARAM);
    if (param !== null) {
      const on = param !== "0" && param.toLowerCase() !== "off";
      if (on) localStorage.setItem(STORAGE_KEY, "1");
      else localStorage.removeItem(STORAGE_KEY);
      return on;
    }
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Decided once per page load: the scale hook and the panel must agree. */
export const simulatorEnabled = readEnabledFlag();

/** Persist the flag and reload so the whole app picks the right kind of port. */
export function setSimulatorEnabled(on: boolean) {
  try {
    if (on) localStorage.setItem(STORAGE_KEY, "1");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  const url = new URL(window.location.href);
  url.searchParams.delete(URL_PARAM);
  window.location.replace(url.toString());
}

// ── Scale behaviour ──────────────────────────────────────────────────────────

/** The indicator streams ~10 frames per second in continuous mode. */
const TICK_MS = 100;
/** Above the scale's capacity the indicator shows dashes instead of a weight. */
export const SIM_CAPACITY_GRAMS = 10_000;
/** Consecutive quiet ticks before the indicator flags the weight as stable. */
const STABLE_AFTER_TICKS = 6;

export type SimMode = "manual" | "auto";
export type AutoPhase = "empty" | "loaded";

export interface SimulatorState {
  mode: SimMode;
  /** Weight placed on the platform (what the display settles on). */
  targetGrams: number;
  /** Weight the indicator is showing right now. */
  displayGrams: number;
  stable: boolean;
  overload: boolean;
  /** The app has the port open. */
  connected: boolean;
  /** Port open but frames withheld (scale powered off / out of range). */
  paused: boolean;
  lastFrame: string;
  autoMinGrams: number;
  autoMaxGrams: number;
  /** Seconds the box rests on the scale once the weight is stable. */
  autoHoldSeconds: number;
  /** Seconds the scale stays empty between boxes. */
  autoGapSeconds: number;
  autoPhase: AutoPhase;
  /** Boxes placed on the scale since auto mode was started. */
  autoBoxes: number;
}

type Listener = () => void;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

class ScaleSimulator {
  private state: SimulatorState = {
    mode: "manual",
    targetGrams: 0,
    displayGrams: 0,
    stable: true,
    overload: false,
    connected: false,
    paused: false,
    lastFrame: "",
    autoMinGrams: 2500,
    autoMaxGrams: 4500,
    autoHoldSeconds: 6,
    autoGapSeconds: 3,
    autoPhase: "empty",
    autoBoxes: 0,
  };
  private listeners = new Set<Listener>();
  private controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private encoder = new TextEncoder();
  /** Exact (fractional) position of the display while it settles. */
  private position = 0;
  private quietTicks = STABLE_AFTER_TICKS;
  /** Ticks left in the current auto-mode phase (counted once stable). */
  private phaseTicksLeft = 0;

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  getState = () => this.state;

  private update(patch: Partial<SimulatorState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach(l => l());
  }

  // ── Controls (called by the panel) ──

  setMode(mode: SimMode) {
    if (mode === this.state.mode) return;
    if (mode === "auto") {
      this.phaseTicksLeft = 10; // first box arrives a second after switching
      this.update({ mode, targetGrams: 0, overload: false, autoPhase: "empty", autoBoxes: 0 });
    } else {
      this.update({ mode });
    }
  }

  /** Put this weight on the platform (manual mode). */
  setWeight(grams: number) {
    if (!Number.isFinite(grams)) return;
    this.update({
      mode: "manual",
      targetGrams: clamp(Math.round(grams), 0, SIM_CAPACITY_GRAMS),
      overload: false,
    });
  }

  setOverload(overload: boolean) {
    this.update({ mode: "manual", overload });
  }

  setPaused(paused: boolean) {
    this.update({ paused });
  }

  setAutoConfig(patch: Partial<Pick<SimulatorState, "autoMinGrams" | "autoMaxGrams" | "autoHoldSeconds" | "autoGapSeconds">>) {
    const next = { ...this.state, ...patch };
    const min = clamp(Math.round(next.autoMinGrams) || 0, 0, SIM_CAPACITY_GRAMS);
    const max = clamp(Math.round(next.autoMaxGrams) || 0, 0, SIM_CAPACITY_GRAMS);
    this.update({
      autoMinGrams: min,
      autoMaxGrams: max,
      autoHoldSeconds: clamp(next.autoHoldSeconds || 1, 1, 60),
      autoGapSeconds: clamp(next.autoGapSeconds || 1, 1, 60),
    });
  }

  /** Break the link the way a Bluetooth drop does: the read stream errors out. */
  dropLink() {
    const controller = this.controller;
    if (!controller) return;
    this.stop();
    try {
      controller.error(new Error("Simulador: ligação Bluetooth perdida"));
    } catch {
      /* stream already closed */
    }
  }

  // ── Port (called by the scale hook) ──

  /** A fresh port for each connection, like `navigator.serial.requestPort()`. */
  createPort() {
    let readable: ReadableStream<Uint8Array> | null = null;
    return {
      open: async (_options?: unknown) => {
        if (this.controller) throw new Error("A balança simulada já está ligada.");
        readable = new ReadableStream<Uint8Array>({
          start: controller => { this.start(controller); },
          cancel: () => { this.stop(); },
        });
      },
      setSignals: async (_signals?: unknown) => {},
      get readable() { return readable; },
      close: async () => { this.stop(); },
    };
  }

  private start(controller: ReadableStreamDefaultController<Uint8Array>) {
    this.controller = controller;
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.update({ connected: true, paused: false });
  }

  private stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.controller = null;
    if (this.state.connected) this.update({ connected: false });
  }

  // ── Simulation loop ──

  private tick() {
    if (this.state.mode === "auto") this.stepAuto();
    this.stepDisplay();
    if (this.state.paused) return;
    const frame = this.buildFrame();
    if (frame !== this.state.lastFrame) this.update({ lastFrame: frame });
    this.send(frame + "\r\n");
  }

  /** Auto mode: a box is put on the scale, rests, is taken off, and so on. */
  private stepAuto() {
    const s = this.state;
    if (!s.stable) return; // phase timers only run once the weight has settled
    if (this.phaseTicksLeft > 0) { this.phaseTicksLeft--; return; }
    if (s.autoPhase === "empty") {
      const lo = Math.min(s.autoMinGrams, s.autoMaxGrams);
      const hi = Math.max(s.autoMinGrams, s.autoMaxGrams);
      // Real boxes land on arbitrary values; the indicator resolves to 5 g.
      const grams = Math.round((lo + Math.random() * (hi - lo)) / 5) * 5;
      this.phaseTicksLeft = Math.round((s.autoHoldSeconds * 1000) / TICK_MS);
      this.update({ targetGrams: grams, autoPhase: "loaded", autoBoxes: s.autoBoxes + 1 });
    } else {
      this.phaseTicksLeft = Math.round((s.autoGapSeconds * 1000) / TICK_MS);
      this.update({ targetGrams: 0, autoPhase: "empty" });
    }
  }

  /** Move the display toward the weight on the platform, with settling wobble. */
  private stepDisplay() {
    const { targetGrams, displayGrams, stable } = this.state;
    const gap = targetGrams - this.position;
    let nextDisplay: number;
    if (Math.abs(gap) > 1) {
      // Load cell response: fast approach plus a wobble that fades as it settles.
      const wobble = (Math.random() - 0.5) * Math.min(60, Math.abs(gap) * 0.15);
      this.position += gap * 0.45 + wobble;
      this.quietTicks = 0;
      nextDisplay = Math.round(this.position);
    } else {
      this.position = targetGrams;
      this.quietTicks = Math.min(this.quietTicks + 1, STABLE_AFTER_TICKS);
      nextDisplay = targetGrams;
    }
    const nextStable = this.quietTicks >= STABLE_AFTER_TICKS;
    if (nextDisplay !== displayGrams || nextStable !== stable) {
      this.update({ displayGrams: nextDisplay, stable: nextStable });
    }
  }

  private buildFrame(): string {
    const { overload, displayGrams, stable } = this.state;
    if (overload) return "ST,GS:  ------kg";
    const sign = displayGrams < 0 ? "-" : "+";
    const kg = (Math.abs(displayGrams) / 1000).toFixed(3).padStart(7, " ");
    return `${stable ? "ST" : "US"},GS:${sign}${kg}kg`;
  }

  /** A Bluetooth serial link delivers bytes in arbitrary chunks, not whole lines. */
  private send(text: string) {
    const controller = this.controller;
    if (!controller) return;
    const bytes = this.encoder.encode(text);
    try {
      const cut = 1 + Math.floor(Math.random() * (bytes.length - 1));
      controller.enqueue(bytes.slice(0, cut));
      controller.enqueue(bytes.slice(cut));
    } catch {
      this.stop();
    }
  }
}

export const scaleSimulator = new ScaleSimulator();
