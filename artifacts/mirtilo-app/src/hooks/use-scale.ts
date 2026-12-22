import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { scaleSimulator, simulatorEnabled } from "@/lib/scale-simulator";

export type ScaleStatus = "DISCONNECTED" | "CONNECTING" | "CONNECTED" | "ERROR";
export type WeightStatus = "STABLE" | "UNSTABLE" | "OVERLOAD" | "UNDERLOAD" | "ERROR" | "READING";

export interface WeightReading {
  weightGrams: number;
  weightKg: number;
  status: WeightStatus;
  rawLine: string;
  timestamp: number;
}

interface ScaleContextValue {
  status: ScaleStatus;
  reading: WeightReading | null;
  error: string | null;
  /** Last raw line/frame received (debug aid). */
  lastRaw: string;
  /** Total bytes received since connection opened. */
  bytesReceived: number;
  /** Timestamp of last byte received (0 if never). */
  lastByteAt: number;
  /** False when the browser has no Web Serial API (anything but Chrome/Edge). */
  isSupported: boolean;
  /** True when readings come from the built-in simulator instead of a real scale. */
  isSimulated: boolean;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
}

const isSerialSupported = typeof navigator !== "undefined" && "serial" in navigator;

/** Diagnostics (byte counter, last raw line) are flushed to React at most this often. */
const DIAGNOSTICS_FLUSH_MS = 250;

/** Set localStorage "mirtilo_scale_debug" = "1" to log every raw line from the scale. */
function debugLog(...args: unknown[]) {
  try {
    if (localStorage.getItem("mirtilo_scale_debug") === "1") console.log(...args);
  } catch {
    /* ignore */
  }
}

const ScaleContext = createContext<ScaleContextValue | null>(null);

const MIN_GRAMS = -200;          // small negatives possible after tare
const MAX_GRAMS_HARD_LIMIT = 12000; // safety filter for crazy spikes; UI enforces 10000g

/**
 * Try several known Baxtran continuous-output formats. Returns null if no parse.
 *
 * Supported variants:
 *  - XTA / FFN style:        "ST,GS:  +1.2345kg"  /  "US,GS:  +1.2345kg"  /  "ST,NT:  -0.250 kg"
 *  - UF series Format 1:     "S  +001.234 kg"     /  "U  +001.234 kg"     /  "OL    kg"
 *                            (S=stable, U=unstable, O=overload)
 *  - Toledo continuous:      <STX> SWA SWB SWC W W W W W W T T T T T T <CR>
 *  - Generic fallback:       any line containing a number followed by "kg" or "g"
 */
function parseLine(line: string): WeightReading | null {
  const trimmed = line.replace(/\u0000/g, "").trim();
  if (!trimmed) return null;
  const now = Date.now();

  // Overload / underload / battery — multiple spellings
  if (/----/.test(trimmed) || /\b(OL|O-?L|OVER ?LOAD)\b/i.test(trimmed)) {
    return { weightGrams: 0, weightKg: 0, status: "OVERLOAD", rawLine: line, timestamp: now };
  }
  if ((/\bLO\b/i.test(trimmed) || /\bUNDER ?LOAD\b/i.test(trimmed)) && trimmed.includes("-")) {
    return { weightGrams: 0, weightKg: 0, status: "UNDERLOAD", rawLine: line, timestamp: now };
  }
  if (/(ba\s*lo|lo\s*ba|low ?bat)/i.test(trimmed)) {
    return { weightGrams: 0, weightKg: 0, status: "ERROR", rawLine: line, timestamp: now };
  }

  // Variant A: "ST,GS: +1.234 kg" / "US,GS:" / "ST,NT:"
  let m = /(ST|US),\s*(GS|NT)\s*:\s*([+-]?)\s*(\d+\.?\d*)\s*kg/i.exec(trimmed);
  if (m) {
    return buildReading({
      stable: m[1].toUpperCase() === "ST",
      sign: m[3] === "-" ? -1 : 1,
      value: parseFloat(m[4]),
      unit: "kg",
      raw: line,
    });
  }

  // Variant B: UF-6 Format 1 — leading status letter, then number + unit
  // Examples: "S  +001.234 kg" , "U -000.150 kg" , "S 1.234 kg"
  m = /^([SUOsuoSt])[A-Za-z]?\s+([+-]?)\s*(\d+\.?\d*)\s*(kg|g)\b/i.exec(trimmed);
  if (m) {
    const tag = m[1].toUpperCase();
    if (tag === "O") {
      return { weightGrams: 0, weightKg: 0, status: "OVERLOAD", rawLine: line, timestamp: now };
    }
    return buildReading({
      stable: tag === "S",
      sign: m[2] === "-" ? -1 : 1,
      value: parseFloat(m[3]),
      unit: m[4].toLowerCase() as "kg" | "g",
      raw: line,
    });
  }

  // Variant C: Toledo continuous frame — "<STX>SWA SWB SWC WWWWWW TTTTTT<CR>"
  // Look for STX (0x02) and 6-digit weight that follows the 3 status bytes.
  // After we strip control chars in `trimmed`, all that remains visible is letters+digits.
  // Match: 3 ASCII chars, then 6 digits (weight), then 6 digits (tare).
  m = /^([A-Za-z0-9?@])([A-Za-z0-9?@])([A-Za-z0-9?@])(\d{6})(\d{6})$/.exec(trimmed);
  if (m) {
    const swa = m[1].charCodeAt(0);
    // Toledo: SWA bit5 = decimal position; SWB bit0 = stable (1 = unstable for some, 0 for others)
    const decPos = swa & 0b00000111;     // 0–6
    const weightInt = parseInt(m[4], 10);
    const swb = m[2].charCodeAt(0);
    const isUnstable = (swb & 0b00000001) === 1;
    const isNeg = (swb & 0b00000010) === 0b00000010;
    const value = weightInt / Math.pow(10, decPos);
    return buildReading({
      stable: !isUnstable,
      sign: isNeg ? -1 : 1,
      value,
      unit: "kg",
      raw: line,
    });
  }

  // Variant D — ultra-permissive fallback: first number with optional sign
  // and optional unit (kg/g). Assume kg if unit absent OR if value < 100 with decimal.
  m = /([+-]?)\s*(\d{1,5}\.?\d{0,4})\s*(kg|g)?\b/i.exec(trimmed);
  if (m && m[2]) {
    const value = parseFloat(m[2]);
    if (Number.isFinite(value) && value > 0) {
      // Heuristic for unit: explicit 'g' (not preceded by 'k') => grams. Otherwise kg.
      const unit: "kg" | "g" = m[3]?.toLowerCase() === "g" ? "g" : "kg";
      return buildReading({
        stable: true, // assume stable when unknown
        sign: m[1] === "-" ? -1 : 1,
        value,
        unit,
        raw: line,
      });
    }
  }

  return null;
}

function buildReading(opts: {
  stable: boolean;
  sign: 1 | -1;
  value: number;
  unit: "kg" | "g";
  raw: string;
}): WeightReading | null {
  if (!Number.isFinite(opts.value)) return null;
  const grams = Math.round((opts.unit === "kg" ? opts.value * 1000 : opts.value) * opts.sign);
  if (grams < MIN_GRAMS || grams > MAX_GRAMS_HARD_LIMIT) return null;
  return {
    weightGrams: grams,
    weightKg: grams / 1000,
    status: opts.stable ? "STABLE" : "UNSTABLE",
    rawLine: opts.raw,
    timestamp: Date.now(),
  };
}

export function ScaleProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<ScaleStatus>("DISCONNECTED");
  const [reading, setReading] = useState<WeightReading | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastRaw, setLastRaw] = useState<string>("");
  const [bytesReceived, setBytesReceived] = useState<number>(0);
  const [lastByteAt, setLastByteAt] = useState<number>(0);

  const portRef = useRef<any>(null);
  const readerRef = useRef<any>(null);
  const keepReadingRef = useRef(true);
  const lastParseAtRef = useRef<number>(0);
  // The scale streams 10+ lines per second. Diagnostics are accumulated in a
  // ref and flushed on a timer, and identical readings are dropped, so the UI
  // only re-renders when something the operator can see actually changed.
  const diagRef = useRef({ bytes: 0, lastByteAt: 0, lastRaw: "", dirty: false });

  const publishReading = useCallback((next: WeightReading) => {
    lastParseAtRef.current = Date.now();
    setReading(prev =>
      prev && prev.weightGrams === next.weightGrams && prev.status === next.status ? prev : next,
    );
  }, []);

  useEffect(() => {
    if (status !== "CONNECTED") return;
    const id = setInterval(() => {
      const d = diagRef.current;
      if (!d.dirty) return;
      d.dirty = false;
      setBytesReceived(d.bytes);
      setLastByteAt(d.lastByteAt);
      setLastRaw(d.lastRaw);
    }, DIAGNOSTICS_FLUSH_MS);
    return () => clearInterval(id);
  }, [status]);

  // Watchdog: when no new valid weight has arrived for >2s while connected,
  // reset display to 0 g. Handles scales that auto-blank at zero or that
  // emit a frame variant we don't recognise yet.
  useEffect(() => {
    if (status !== "CONNECTED") return;
    const id = setInterval(() => {
      const silentFor = Date.now() - lastParseAtRef.current;
      if (silentFor > 2000) {
        setReading(prev => {
          if (prev && prev.weightGrams === 0 && prev.status === "STABLE") return prev;
          return {
            weightGrams: 0,
            weightKg: 0,
            status: "STABLE",
            rawLine: prev?.rawLine ?? "",
            timestamp: Date.now(),
          };
        });
      }
    }, 500);
    return () => clearInterval(id);
  }, [status]);

  const readLoop = useCallback(async (port: any) => {
    // @ts-ignore
    const textDecoder = new TextDecoderStream();
    port.readable.pipeTo(textDecoder.writable).catch(() => {});
    const reader = textDecoder.readable.getReader();
    readerRef.current = reader;

    let buffer = "";
    try {
      while (keepReadingRef.current) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value) continue;

        // Track bytes for diagnostics (flushed to state on a timer)
        const diag = diagRef.current;
        diag.bytes += value.length;
        diag.lastByteAt = Date.now();
        diag.dirty = true;

        buffer += value;

        // Split on any combination of CR, LF, STX (0x02) or ETX (0x03).
        // Then trim each part. Keep the last partial chunk in the buffer.
        const parts = buffer.split(/[\r\n\u0002\u0003]+/);
        for (let i = 0; i < parts.length - 1; i++) {
          const raw = parts[i];
          if (!raw) continue;
          // Expose the raw line so unknown formats can be debugged on site
          debugLog("[Scale] line:", JSON.stringify(raw));
          diag.lastRaw = raw;
          const parsed = parseLine(raw);
          if (parsed) publishReading(parsed);
        }
        buffer = parts[parts.length - 1] ?? "";

        // Fallback: some formats only send CR or no terminator at all.
        // If buffer accumulated for >300ms with no terminator, try to parse it as-is.
        if (buffer.length > 200) {
          debugLog("[Scale] flushing buffer:", JSON.stringify(buffer));
          diag.lastRaw = buffer;
          const parsed = parseLine(buffer);
          if (parsed) publishReading(parsed);
          buffer = "";
        }
      }
    } catch (err: any) {
      console.error("[Scale] Read loop error:", err);
      setError("Ligação à balança perdida. Verifique o cabo ou o Bluetooth e volte a ligar.");
      setStatus("ERROR");
      setReading(null);
      // Release the port, otherwise the next "Ligar" fails with "port already open".
      readerRef.current = null;
      const failedPort = portRef.current;
      portRef.current = null;
      try { await failedPort?.close(); } catch {}
    } finally {
      try { reader.releaseLock(); } catch {}
    }
  }, [publishReading]);

  /** Open a port and start reading. Shared by manual connect and auto-reconnect. */
  const openPort = useCallback(async (port: any) => {
    await port.open({ baudRate: 9600, dataBits: 8, stopBits: 1, parity: "none" });

    // Some Bluetooth-Serial bridges (e.g. SH-B30) do NOT start
    // forwarding bytes until DTR/RTS are asserted. Set both high.
    try {
      await port.setSignals({ dataTerminalReady: true, requestToSend: true });
    } catch (sigErr) {
      console.warn("[Scale] setSignals not supported / failed:", sigErr);
    }

    portRef.current = port;
    keepReadingRef.current = true;
    lastParseAtRef.current = Date.now();
    diagRef.current = { bytes: 0, lastByteAt: 0, lastRaw: "", dirty: false };
    setBytesReceived(0);
    setLastByteAt(0);
    setLastRaw("");
    setError(null);
    setStatus("CONNECTED");

    readLoop(port);
  }, [readLoop]);

  const connect = useCallback(async () => {
    try {
      if (!simulatorEnabled && !isSerialSupported) {
        throw new Error("Este browser não suporta ligação à balança. Use o Chrome ou o Edge, ou o modo Manual.");
      }
      setStatus("CONNECTING");
      setError(null);

      // The simulator hands over a port with the same surface as a real one,
      // so everything from here on is the production code path.
      const port = simulatorEnabled
        ? scaleSimulator.createPort()
        // @ts-ignore
        : await navigator.serial.requestPort();
      await openPort(port);
    } catch (err: any) {
      setStatus("DISCONNECTED");
      // The operator closing the port picker is not an error worth reporting.
      if (err?.name === "NotFoundError") return;
      console.error("[Scale] Connection error:", err);
      setError(err?.message || "Falha ao ligar à balança.");
    }
  }, [openPort]);

  // Auto-reconnect: if the operator already authorised exactly one port in a
  // previous session, reopen it on start-up so they don't have to pick it again.
  useEffect(() => {
    // Never grab the real scale while the simulator is on.
    if (!isSerialSupported || simulatorEnabled) return;
    let cancelled = false;
    (async () => {
      try {
        // @ts-ignore
        const ports = await navigator.serial.getPorts();
        if (cancelled || ports.length !== 1 || portRef.current) return;
        await openPort(ports[0]);
      } catch (err) {
        // Port busy or unplugged: stay disconnected, the button still works.
        console.warn("[Scale] auto-reconnect skipped:", err);
        setStatus("DISCONNECTED");
      }
    })();
    return () => { cancelled = true; };
  }, [openPort]);

  const disconnect = useCallback(async () => {
    keepReadingRef.current = false;
    if (readerRef.current) {
      try { await readerRef.current.cancel(); } catch {}
      readerRef.current = null;
    }
    if (portRef.current) {
      try { await portRef.current.close(); } catch (err) { console.error(err); }
      portRef.current = null;
    }
    setStatus("DISCONNECTED");
    setError(null);
    setReading(null);
    setLastRaw("");
    setBytesReceived(0);
    setLastByteAt(0);
  }, []);

  useEffect(() => {
    return () => {
      keepReadingRef.current = false;
      if (readerRef.current) { try { readerRef.current.cancel(); } catch {} }
      if (portRef.current) { try { portRef.current.close(); } catch {} }
    };
  }, []);

  const value: ScaleContextValue = { status, reading, error, lastRaw, bytesReceived, lastByteAt, isSupported: isSerialSupported || simulatorEnabled, isSimulated: simulatorEnabled, connect, disconnect };
  return createElement(ScaleContext.Provider, { value }, children);
}

export function useScale(): ScaleContextValue {
  const ctx = useContext(ScaleContext);
  if (!ctx) {
    throw new Error("useScale deve ser usado dentro de <ScaleProvider>");
  }
  return ctx;
}
