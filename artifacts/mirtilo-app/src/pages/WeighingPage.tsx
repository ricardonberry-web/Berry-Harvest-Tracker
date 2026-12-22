import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useScale } from "@/hooks/use-scale";
import { SIMULATOR_SCALE_ID, setSimulatorEnabled } from "@/lib/scale-simulator";
import { useQRScanner } from "@/hooks/use-qr-scanner";
import { useBeep } from "@/hooks/use-beep";
import {
  useListWorkers,
  useCreateWeighRecord,
  useListWeighRecords,
  useListAttendance,
  useUpdateWeighRecord,
  useDeleteWeighRecord,
  useCheckInWorker,
  getListAttendanceQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  X, Scale, AlertCircle, Trash2, CheckCircle2, Check, ArrowRight, Repeat2, Package,
  Keyboard, Usb, ZapOff, ScanLine, LogIn, Pencil, Save, AlertTriangle, Undo2,
} from "lucide-react";
import { format } from "date-fns";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { QUALITY_LABELS, isQualityIssue, type QualityIssue } from "@/lib/quality-issues";
import { QualityChipToggles, QualityBadges, toggleInSet } from "@/components/QualityChips";
import { Modal } from "@/components/Modal";
import { useConfirm } from "@/components/ConfirmProvider";
import { fmtTime, todayISO } from "@/lib/format";
import { rowActionClass } from "@/components/DataTable";
import { PageHeader } from "@/components/PageHeader";
import { Segmented } from "@/components/Segmented";
import { Avatar } from "@/components/Avatar";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { compareValues, matchesQuery } from "@/lib/search";

/** How many quick-pick workers to offer under the ID field. */
const MAX_SUGGESTIONS = 8;

type WeightMode = "scale" | "manual";

const MIN_GRAMS = 50;
const MAX_GRAMS = 10000;
const SCALE_ID = "FFN-BAXTRAN-01";
const MANUAL_SCALE_ID = "MANUAL-MANUAL";
/** Registering two boxes faster than this asks for confirmation (double-tap guard). */
const FAST_REPEAT_MS = 15_000;

const MODE_STORAGE_KEY = "mirtilo_weight_mode";

function initialWeightMode(scaleSupported: boolean): WeightMode {
  if (!scaleSupported) return "manual";
  try {
    return localStorage.getItem(MODE_STORAGE_KEY) === "manual" ? "manual" : "scale";
  } catch {
    return "scale";
  }
}

const isValidGrams = (g: number) => Number.isInteger(g) && g >= MIN_GRAMS && g <= MAX_GRAMS;

export default function WeighingPage() {
  const {
    status: scaleStatus, reading, lastRaw, bytesReceived, lastByteAt,
    isSupported: scaleSupported, isSimulated: scaleSimulated, connect: connectScale,
  } = useScale();
  const queryClient = useQueryClient();
  const beep = useBeep();
  const { toast } = useToast();
  const confirm = useConfirm();

  // ── Worker identification ──
  const [activeWorkerId, setActiveWorkerId] = useState<string | null>(null);
  const [manualIdInput, setManualIdInput] = useState("");
  const [showScanner, setShowScanner] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const lastRecordTimeRef = useRef<number>(0);
  const scanInputRef = useRef<HTMLInputElement>(null);

  // ── Weight mode ──
  const [weightMode, setWeightModeState] = useState<WeightMode>(() => initialWeightMode(scaleSupported));
  const setWeightMode = (mode: WeightMode) => {
    setWeightModeState(mode);
    try { localStorage.setItem(MODE_STORAGE_KEY, mode); } catch { /* ignore */ }
  };
  const [manualGrams, setManualGrams] = useState("");
  const manualGramsValue = parseInt(manualGrams, 10);

  const { data: workers = [] } = useListWorkers();
  const { data: attendance = [], isSuccess: attendanceLoaded } = useListAttendance(undefined, {
    query: { refetchInterval: 30_000 } as any,
  });

  const checkedInIds = useMemo(
    () => new Set(attendance.filter(a => a.checkInAt && !a.checkOutAt).map(a => a.workerId)),
    [attendance],
  );

  const activeWorker = workers.find(w => w.id === activeWorkerId);
  const activeWorkerCheckedIn = activeWorkerId ? checkedInIds.has(activeWorkerId) : false;
  // Only warn once attendance has actually loaded, so the red banner does not
  // flash for a worker who is checked in.
  const showNotCheckedIn = !!activeWorkerId && attendanceLoaded && !activeWorkerCheckedIn;
  const activeCheckInAt = activeWorkerId
    ? attendance.find(a => a.workerId === activeWorkerId && a.checkInAt && !a.checkOutAt)?.checkInAt ?? null
    : null;

  // Quick pick: whoever is in the field, or (while typing) whoever matches by
  // name or ID. One tap replaces finding the badge or remembering the ID.
  const { suggestions, moreSuggestions } = useMemo(() => {
    const query = manualIdInput.trim();
    const pool = workers
      .filter(w => w.active && (query ? matchesQuery(query, w.name, w.id) : checkedInIds.has(w.id)))
      .sort((a, b) => compareValues(a.name, b.name, "asc"));
    return { suggestions: pool.slice(0, MAX_SUGGESTIONS), moreSuggestions: Math.max(0, pool.length - MAX_SUGGESTIONS) };
  }, [workers, manualIdInput, checkedInIds]);

  const { data: todayRecords = [], refetch: refetchRecords } = useListWeighRecords(
    { workerId: activeWorkerId || undefined, date: todayISO(), limit: 50 },
    { query: { enabled: !!activeWorkerId } as any },
  );

  const createRecord = useCreateWeighRecord();
  const checkInWorker = useCheckInWorker();

  // ── One-tap check-in for a worker who has no open shift today ──
  const handleCheckInNow = async () => {
    if (!activeWorkerId) return;
    try {
      await checkInWorker.mutateAsync({ data: { workerId: activeWorkerId } });
      await queryClient.invalidateQueries({ queryKey: getListAttendanceQueryKey() });
      beep("success");
      toast({ title: "Entrada registada", description: `${activeWorker?.name ?? activeWorkerId} pode pesar.` });
    } catch (err) {
      beep("error");
      const e = err as { data?: { error?: string } | null };
      toast({ title: "Erro ao registar entrada", description: e?.data?.error ?? "Tente de novo.", variant: "destructive" });
    }
  };

  // ── Undo for the box that was just registered ──
  const [lastRegistered, setLastRegistered] = useState<{
    id: number;
    workerName: string;
    grams: number;
  } | null>(null);

  const handleUndoLast = async () => {
    if (!lastRegistered) return;
    try {
      await deleteRecord.mutateAsync({ id: lastRegistered.id });
      beep("warning");
      toast({ title: "Pesagem anulada", description: `${lastRegistered.grams} g de ${lastRegistered.workerName} foi removida.` });
      setLastRegistered(null);
      lastRecordTimeRef.current = 0;
      await refetchRecords();
    } catch {
      beep("error");
      toast({ title: "Erro ao anular", description: "Tente de novo ou apague no Ranking.", variant: "destructive" });
    }
  };
  const updateRecord = useUpdateWeighRecord();
  const deleteRecord = useDeleteWeighRecord();

  // ── Quality issues for the next box ──
  const [pendingIssues, setPendingIssues] = useState<Set<QualityIssue>>(new Set());
  const toggleIssue = (k: QualityIssue) => setPendingIssues(prev => toggleInSet(prev, k));

  // ── Edit/delete state for the records list ──
  const [editingRecord, setEditingRecord] = useState<{
    id: number;
    weightGrams: number;
    qualityIssues: QualityIssue[];
  } | null>(null);
  const [editGramsInput, setEditGramsInput] = useState("");
  const [editIssues, setEditIssues] = useState<Set<QualityIssue>>(new Set());

  const openEdit = (id: number, weightGrams: number, qualityIssues: string[] | undefined | null) => {
    const issues = (qualityIssues ?? []).filter(isQualityIssue);
    setEditingRecord({ id, weightGrams, qualityIssues: issues });
    setEditGramsInput(String(Math.round(weightGrams)));
    setEditIssues(new Set(issues));
  };
  const closeEdit = () => {
    setEditingRecord(null);
    setEditGramsInput("");
    setEditIssues(new Set());
  };
  const submitEdit = async () => {
    if (!editingRecord) return;
    const g = parseInt(editGramsInput, 10);
    if (!isValidGrams(g)) {
      beep("error");
      toast({
        title: "Peso inválido",
        description: `O valor tem de estar entre ${MIN_GRAMS} e ${MAX_GRAMS} g.`,
        variant: "destructive",
      });
      return;
    }
    try {
      await updateRecord.mutateAsync({
        id: editingRecord.id,
        data: { weightGrams: g, qualityIssues: Array.from(editIssues) },
      });
      beep("success");
      await refetchRecords();
      closeEdit();
      toast({ title: "Pesagem corrigida", description: `Novo valor: ${g} g.` });
    } catch {
      beep("error");
      toast({ title: "Erro ao guardar", description: "Tente novamente.", variant: "destructive" });
    }
  };

  const handleDeleteRecord = async (id: number) => {
    const ok = await confirm({
      title: "Apagar esta pesagem?",
      description: "Esta acção não pode ser desfeita.",
      confirmLabel: "Apagar",
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteRecord.mutateAsync({ id });
      beep("success");
      await refetchRecords();
      toast({ title: "Pesagem apagada" });
    } catch {
      beep("error");
      toast({ title: "Erro ao apagar", variant: "destructive" });
    }
  };

  // ── QR Scanner ──
  const startScannerRef = useRef<() => void>(() => {});

  const showScannerRef = useRef(false);
  useEffect(() => { showScannerRef.current = showScanner; }, [showScanner]);

  /**
   * Resolve a scanned or typed ID to a worker and make them active.
   * Shared by the camera scanner, the HID gun and the manual input.
   * Returns whether a worker was selected.
   */
  const identifyWorker = useCallback((rawId: string, notFoundTitle: string): boolean => {
    const id = rawId.trim().toUpperCase();
    const worker = workers.find(w => w.id === id);
    if (!worker) {
      beep("error");
      toast({
        title: notFoundTitle,
        description: `"${id}" não corresponde a nenhum trabalhador.`,
        variant: "destructive",
      });
      return false;
    }
    if (!worker.active) {
      beep("error");
      toast({
        title: "Trabalhador inativo",
        description: `${worker.name} (${worker.id}) está inativo. Reative-o em Equipa.`,
        variant: "destructive",
      });
      return false;
    }
    beep("success");
    setActiveWorkerId(worker.id);
    setPendingIssues(new Set());
    setManualIdInput("");
    toast({ title: "Trabalhador identificado", description: `${worker.name} (${worker.id})` });
    return true;
  }, [workers, beep, toast]);

  const handleQRScan = useCallback((code: string) => {
    if (identifyWorker(code, "QR não reconhecido")) {
      setShowScanner(false);
      return;
    }
    // Keep the camera scanning after a bad read, unless it was closed meanwhile.
    if (!showScannerRef.current) return;
    setTimeout(() => {
      if (showScannerRef.current) startScannerRef.current();
    }, 1500);
  }, [identifyWorker]);

  const { videoRef: qrVideoRef, canvasRef: qrCanvasRef, isScanning, error: scannerError, startScanner, stopScanner } =
    useQRScanner(handleQRScan);

  useEffect(() => { startScannerRef.current = startScanner; }, [startScanner]);

  useEffect(() => {
    if (showScanner) {
      startScanner();
    } else {
      stopScanner();
    }
    return () => stopScanner();
  }, [showScanner]);

  // Auto-focus scan input when no worker selected
  useEffect(() => {
    if (!activeWorkerId) {
      setTimeout(() => scanInputRef.current?.focus(), 100);
    }
  }, [activeWorkerId]);

  // ── Global HID barcode/QR scanner buffer (e.g. Iatech BCST-35) ──
  // The scanner emits scanned codes as ultra-fast keystrokes ending in Enter.
  // We capture them anywhere on the page so the operator can scan a new badge
  // even while a worker is already selected (switches worker on the fly).
  // Skips real text inputs/textareas so manual typing in edit fields still works.
  useEffect(() => {
    let buffer = "";
    let lastKeyAt = 0;
    const FAST_KEY_MS = 60; // human typing rarely beats ~80ms between keys
    const MIN_CODE_LEN = 3;

    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isManualScanInput = target === scanInputRef.current;
      const isOtherTextField =
        (tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) &&
        !isManualScanInput;
      // Let normal typing inputs handle themselves (weight edit, name edit, etc.)
      if (isOtherTextField) return;

      // Don't intercept scans while a blocking modal/dialog is open
      // (checklist, edit pesagem, confirm dialogs, etc.). Switching the active
      // worker behind a modal would be invisible and confusing to the operator.
      const modalOpen =
        typeof document !== "undefined" &&
        document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]');
      if (modalOpen && !isManualScanInput) {
        buffer = "";
        return;
      }

      const now = performance.now();
      const gap = now - lastKeyAt;
      lastKeyAt = now;

      if (e.key === "Enter") {
        const code = buffer.trim();
        buffer = "";
        if (code.length >= MIN_CODE_LEN) {
          // Manual input handles its own submit; don't double-process
          if (isManualScanInput) return;
          e.preventDefault();
          handleQRScan(code);
        }
        return;
      }

      // Reset buffer if previous keystroke was too slow (= human typing, not scan)
      if (gap > FAST_KEY_MS && buffer.length > 0) buffer = "";

      if (e.key.length === 1) {
        buffer += e.key;
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleQRScan]);

  // ── Manual ID submit ──
  const handleManualIdSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const typed = manualIdInput.trim();
    if (!typed) return;
    // A name that narrows to one person is as good as their ID.
    const isKnownId = workers.some(w => w.id === typed.toUpperCase());
    if (!isKnownId && suggestions.length === 1) {
      identifyWorker(suggestions[0].id, "ID não encontrado");
      return;
    }
    identifyWorker(typed, "ID não encontrado");
  };

  // ── Weight resolution ──
  const getWeightToRegister = (): { grams: number; source: WeightMode } | null => {
    if (weightMode === "scale") {
      if (reading?.status === "STABLE" && reading.weightGrams >= MIN_GRAMS && reading.weightGrams <= MAX_GRAMS)
        return { grams: reading.weightGrams, source: "scale" };
      return null;
    }
    return isValidGrams(manualGramsValue) ? { grams: manualGramsValue, source: "manual" } : null;
  };

  const handleWeigh = async () => {
    if (!activeWorkerId || isProcessing) return;
    if (!activeWorkerCheckedIn) {
      beep("error");
      toast({
        title: "Sem entrada para hoje",
        description: "Registe a entrada do trabalhador no separador Entradas/Saídas antes de pesar.",
        variant: "destructive",
      });
      return;
    }
    const weight = getWeightToRegister();
    if (!weight) return;

    if (Date.now() - lastRecordTimeRef.current < FAST_REPEAT_MS) {
      beep("warning");
      const ok = await confirm({
        title: "Pesagem muito rápida",
        description: `Registou uma caixa há menos de ${FAST_REPEAT_MS / 1000} segundos. Quer mesmo registar outra de ${weight.grams} g?`,
        confirmLabel: "Registar",
      });
      if (!ok) return;
    }

    setIsProcessing(true);
    try {
      const scaleId =
        weight.source === "manual" ? MANUAL_SCALE_ID : scaleSimulated ? SIMULATOR_SCALE_ID : SCALE_ID;
      const rawLine =
        weight.source === "scale" ? (reading?.rawLine ?? "") : `${scaleId}:${weight.grams}g`;

      const issues = Array.from(pendingIssues);
      const created = await createRecord.mutateAsync({
        data: {
          workerId: activeWorkerId,
          weightGrams: weight.grams,
          unit: "g",
          scaleId,
          rawLine,
          timestamp: new Date().toISOString(),
          qualityIssues: issues,
        },
      });
      beep("success");
      lastRecordTimeRef.current = Date.now();
      setLastRegistered({
        id: created.id,
        workerName: activeWorker?.name ?? activeWorkerId,
        grams: weight.grams,
      });
      await refetchRecords();

      // Reset workflow for the next worker / next box
      setManualGrams("");
      setActiveWorkerId(null);
      setPendingIssues(new Set());
      toast({
        title: "Caixa registada",
        description: issues.length
          ? `${weight.grams} g · ocorrências: ${issues.map(i => QUALITY_LABELS[i]).join(", ")}.`
          : `${weight.grams} g — pronto para o próximo trabalhador.`,
      });
    } catch (err: unknown) {
      beep("error");
      // ApiError from the generated client exposes `status` and the parsed body in `data`.
      const e = err as { status?: number; data?: { error?: string } | null };
      const msg =
        e?.status === 403
          ? (e.data?.error ?? "Trabalhador sem entrada para hoje.")
          : "Verifique a ligação e tente de novo.";
      toast({ title: "Erro ao registar", description: msg, variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

  const weight = getWeightToRegister();
  const canWeigh = !!activeWorkerId && activeWorkerCheckedIn && !!weight && !isProcessing;
  const isOverload = reading?.status === "OVERLOAD";

  // ── Where the operator is in the three-step flow ──
  const step: 1 | 2 | 3 = !activeWorkerId || !activeWorkerCheckedIn ? 1 : !weight ? 2 : 3;
  const guidance =
    !activeWorkerId ? "Leia o cartão ou escolha quem vai pesar"
    : !activeWorkerCheckedIn ? "Falta registar a entrada deste trabalhador"
    : !weight ? (weightMode === "manual" ? "Introduza o peso da caixa" : "Coloque a caixa na balança e aguarde")
    : "Tudo pronto — registe a caixa";
  const todayTotalKg = todayRecords.reduce((acc, r) => acc + r.weightGrams, 0) / 1000;

  return (
    <>
      <div className="p-3 sm:p-4 max-w-5xl mx-auto space-y-3">
        <PageHeader
          icon={Scale}
          title="Pesagem"
          subtitle={<span key={guidance} className="anim-fade inline-block">{guidance}</span>}
          aside={<Stepper step={step} />}
          className="anim-rise"
        />

        {/* Phones: one column in task order. Tablets and up: who (left) · how much (right). */}
        <div className="flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start">
        <div className="contents md:flex md:flex-col md:gap-3 md:min-w-0">

        {/* ══════ WORKER IDENTIFICATION ══════ */}
        <section className="order-1 md:order-none surface overflow-hidden anim-rise" style={{ animationDelay: "60ms" }} aria-label="Trabalhador">
          {!activeWorkerId ? (
            <div className="p-3 sm:p-4">
              {!showScanner ? (
                <div className="space-y-3">
                  <button
                    onClick={() => setShowScanner(true)}
                    className="press group w-full flex items-center gap-3 p-3 text-left rounded-xl border border-primary/25 bg-primary/[0.06] hover:bg-primary/10 hover:border-primary/40"
                  >
                    <span className="shrink-0 flex items-center justify-center w-12 h-12 rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/30 transition-transform duration-300 group-hover:scale-105">
                      <ScanLine className="w-6 h-6" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-display font-bold text-lg leading-tight text-primary">Ler QR Code</span>
                      <span className="block text-[13px] text-muted-foreground truncate">Aponte a câmara para o cartão</span>
                    </span>
                    <ArrowRight className="w-5 h-5 text-primary/60 shrink-0 transition-transform duration-300 group-hover:translate-x-1" />
                  </button>

                  <form onSubmit={handleManualIdSubmit} className="flex gap-2">
                    <input
                      ref={scanInputRef}
                      type="text"
                      placeholder="Nome, ID ou leitura da pistola"
                      aria-label="Nome ou ID do trabalhador, ou leitura da pistola QR"
                      value={manualIdInput}
                      onChange={(e) => setManualIdInput(e.target.value.toUpperCase())}
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      className="flex-1 min-w-0 h-12 bg-background border-2 border-border rounded-xl px-3.5 font-mono uppercase placeholder:normal-case placeholder:font-sans placeholder:text-[15px] focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition-[border-color,box-shadow] text-lg"
                      data-testid="input-worker-id"
                      autoFocus
                    />
                    <button
                      type="submit"
                      disabled={!manualIdInput.trim()}
                      className="press h-12 px-5 bg-primary text-primary-foreground font-bold rounded-xl shadow-md shadow-primary/25 hover:shadow-lg hover:shadow-primary/30 disabled:opacity-40 disabled:shadow-none"
                      data-testid="button-submit-manual-id"
                    >
                      OK
                    </button>
                  </form>

                  {/* Quick pick */}
                  <div data-testid="worker-quick-pick">
                    <p className="flex items-center gap-1.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {manualIdInput.trim() ? "Correspondências" : (
                        <><span className="w-1.5 h-1.5 rounded-full bg-success" /> No terreno agora</>
                      )}
                      {suggestions.length > 0 && <span className="font-medium normal-case tracking-normal">· toque para escolher</span>}
                    </p>
                    {suggestions.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {suggestions.map(w => (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => identifyWorker(w.id, "ID não encontrado")}
                            className="press anim-pop inline-flex items-center gap-2 h-10 pl-1 pr-3 rounded-full bg-card border border-border hover:border-primary/50 hover:bg-primary/[0.06] max-w-full"
                            data-testid={`quick-pick-${w.id}`}
                          >
                            <Avatar name={w.name} id={w.id} />
                            <span className="truncate text-sm font-bold">{w.name}</span>
                            <span className="text-[11px] font-mono text-muted-foreground">{w.id}</span>
                          </button>
                        ))}
                        {moreSuggestions > 0 && (
                          <span className="inline-flex items-center h-10 px-2 text-xs font-bold text-muted-foreground">
                            +{moreSuggestions} — escreva para filtrar
                          </span>
                        )}
                      </div>
                    ) : manualIdInput.trim() ? (
                      <p className="text-sm text-muted-foreground">Ninguém com esse nome ou ID.</p>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Ainda ninguém deu entrada hoje.{" "}
                        <Link href="/attendance" className="font-bold text-primary hover:underline">Registar entradas</Link>
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2 anim-fade">
                  <div className="relative rounded-xl overflow-hidden bg-black aspect-[4/3]">
                    <video
                      ref={qrVideoRef}
                      className="absolute inset-0 w-full h-full object-cover"
                      playsInline
                      muted
                    />
                    <canvas ref={qrCanvasRef} className="hidden" />

                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="relative w-56 h-56 max-w-[70%] max-h-[80%]">
                        <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-white rounded-tl-lg" />
                        <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-white rounded-tr-lg" />
                        <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-white rounded-bl-lg" />
                        <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-white rounded-br-lg" />
                        {isScanning && (
                          <div className="scan-line absolute left-2 right-2 h-0.5 bg-primary shadow-[0_0_8px_2px_hsl(var(--primary)/0.8)]" />
                        )}
                      </div>
                    </div>

                    <div className="absolute top-3 left-0 right-0 flex justify-center">
                      <span className={`px-4 py-1.5 rounded-full text-xs font-bold backdrop-blur-sm ${
                        isScanning ? "bg-success/80 text-white" : "bg-black/60 text-white"
                      }`}>
                        {isScanning ? "A procurar QR Code…" : "A iniciar câmara…"}
                      </span>
                    </div>

                    <button
                      onClick={() => setShowScanner(false)}
                      className="press absolute top-3 right-3 bg-black/50 text-white p-2.5 rounded-full backdrop-blur-sm z-10"
                      aria-label="Fechar câmara"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {scannerError && (
                    <p className="text-center text-sm text-destructive font-medium">{scannerError}</p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div key={activeWorkerId} className="anim-fade relative overflow-hidden bg-gradient-to-br from-[#5b55f5] to-[#2a2399] text-primary-foreground">
              <div aria-hidden className="absolute -right-10 -top-16 w-48 h-48 rounded-full bg-white/10" />
              <div className="relative flex items-center gap-3 p-3 sm:p-4">
                <Avatar name={activeWorker?.name ?? activeWorkerId} id={activeWorkerId} className="anim-pop w-12 h-12 text-base !bg-white/15 !text-white ring-2 ring-white/25" />
                <div className="min-w-0 flex-1">
                  <h2 className="text-xl sm:text-2xl leading-tight font-display font-bold truncate">{activeWorker?.name || activeWorkerId}</h2>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[13px] text-primary-foreground/80">
                    <span className="font-mono font-bold bg-black/20 px-2 py-0.5 rounded-full border border-white/10">{activeWorkerId}</span>
                    {activeCheckInAt && <span>entrada às {fmtTime(activeCheckInAt)}</span>}
                  </p>
                </div>
                <button
                  onClick={() => { setActiveWorkerId(null); setPendingIssues(new Set()); }}
                  className="press shrink-0 inline-flex items-center gap-1.5 h-10 px-3 rounded-full bg-white/10 hover:bg-white/20 text-sm font-bold transition-colors"
                  aria-label="Trocar de trabalhador"
                  title="Trocar de trabalhador"
                >
                  <Repeat2 className="w-4 h-4" /> <span className="hidden sm:inline">Trocar</span>
                </button>
              </div>
              <div className="relative grid grid-cols-2 divide-x divide-white/15 border-t border-white/15 bg-black/10 text-center">
                <div className="px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-primary-foreground/70">Caixas hoje</p>
                  <p className="text-xl leading-tight font-display font-bold"><AnimatedNumber value={todayRecords.length} /></p>
                </div>
                <div className="px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-primary-foreground/70">Total acumulado</p>
                  <p className="text-xl leading-tight font-display font-bold"><AnimatedNumber value={todayTotalKg} format={v => `${v.toFixed(2)} kg`} /></p>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* ══════ ATTENDANCE WARNING ══════ */}
        {showNotCheckedIn && (
          <div className="order-2 md:order-none anim-rise bg-destructive/[0.07] border border-destructive/30 rounded-2xl p-3 flex items-start gap-3" role="alert">
            <span className="shrink-0 flex items-center justify-center w-10 h-10 rounded-xl bg-destructive/15 text-destructive">
              <AlertCircle className="w-5 h-5" />
            </span>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-destructive leading-tight">Sem entrada registada para hoje</p>
              <p className="text-[13px] text-destructive/80 mt-0.5">
                Ainda não deu entrada hoje (ou já deu saída). Registe a entrada para poder pesar.
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-2.5">
                <button
                  onClick={handleCheckInNow}
                  disabled={checkInWorker.isPending}
                  className="press inline-flex items-center gap-2 h-11 bg-success text-success-foreground px-4 rounded-xl font-bold shadow-md shadow-success/25 hover:brightness-105 disabled:opacity-50"
                  data-testid="button-check-in-now"
                >
                  <LogIn className="w-5 h-5" />
                  {checkInWorker.isPending ? "A registar…" : "Dar entrada agora"}
                </button>
                <Link href="/attendance" className="text-sm font-bold text-destructive underline underline-offset-2">
                  Abrir Entradas/Saídas
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* ══════ UNDO LAST BOX ══════ */}
        {lastRegistered && !activeWorkerId && (
          <div
            key={lastRegistered.id}
            className="order-3 md:order-none anim-rise bg-success/10 border border-success/30 rounded-2xl p-3 flex items-center gap-3"
            data-testid="last-registered"
          >
            <span className="anim-pop shrink-0 flex items-center justify-center w-10 h-10 rounded-full bg-success text-success-foreground shadow-md shadow-success/30">
              <svg viewBox="0 0 24 24" className="draw-check w-5 h-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-success">Última caixa registada</p>
              <p className="font-bold text-foreground truncate leading-tight">
                {lastRegistered.workerName} · <span className="font-mono">{lastRegistered.grams} g</span>
              </p>
            </div>
            <button
              onClick={handleUndoLast}
              disabled={deleteRecord.isPending}
              className="press shrink-0 inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-card border border-border font-bold text-sm text-foreground hover:bg-muted transition-colors disabled:opacity-50"
              data-testid="button-undo-last"
            >
              <Undo2 className="w-4 h-4" /> Anular
            </button>
          </div>
        )}

        {/* ══════ TODAY'S HISTORY ══════ */}
        {activeWorkerId && (
          <section className="order-7 md:order-none surface p-3 anim-rise" aria-label="Registos de hoje">
            <h3 className="flex items-center gap-2 mb-2 text-sm font-bold text-foreground">
              <Package className="w-4 h-4 text-primary" /> Registos de hoje
              <span className="ml-auto text-xs font-medium text-muted-foreground">
                {todayRecords.length} {todayRecords.length === 1 ? "caixa" : "caixas"}
              </span>
            </h3>

            {todayRecords.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground border border-dashed border-border rounded-xl">
                Ainda sem caixas hoje — a primeira aparece aqui.
              </p>
            ) : (
              <ul className="border border-border/70 rounded-xl overflow-hidden divide-y divide-border/60 max-h-[19rem] overflow-y-auto">
                {todayRecords.map((record) => {
                  const wasEdited = !!record.editedAt;
                  const isManual = !!record.scaleId?.includes("MANUAL");
                  const isSimulated = record.scaleId === SIMULATOR_SCALE_ID;
                  return (
                    <li
                      key={record.id}
                      className={`animate-in fade-in-0 slide-in-from-top-2 duration-300 flex items-center gap-2 pl-3 pr-1 py-0.5 ${
                        wasEdited ? "bg-warning/10" : "bg-background"
                      }`}
                      data-testid={`record-row-${record.id}`}
                    >
                      <span className="font-mono text-sm text-muted-foreground tabular-nums shrink-0">
                        {format(new Date(record.timestamp), "HH:mm")}
                      </span>
                      <span className="font-mono text-lg font-bold text-foreground tabular-nums shrink-0">
                        {record.weightGrams}<span className="text-xs font-medium text-muted-foreground ml-0.5">g</span>
                      </span>
                      <span className="flex flex-wrap items-center gap-1 min-w-0 flex-1" data-testid={`record-issues-${record.id}`}>
                        <QualityBadges issues={record.qualityIssues} />
                      </span>
                      {wasEdited ? (
                        <span
                          className="shrink-0 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded text-warning-foreground bg-warning/25"
                          title={`Editado às ${format(new Date(record.editedAt as string), "HH:mm")}`}
                        >
                          ✎ {format(new Date(record.editedAt as string), "HH:mm")}
                        </span>
                      ) : (
                        <span className={`shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          isManual ? "text-warning-foreground bg-warning/20" : "text-success bg-success/15"
                        }`}>
                          {isManual ? "manual" : isSimulated ? "simulador" : "balança"}
                        </span>
                      )}
                      <span className="shrink-0 flex">
                        <button
                          onClick={() => openEdit(record.id, record.weightGrams, record.qualityIssues as string[] | undefined)}
                          className={`${rowActionClass} text-muted-foreground hover:text-primary hover:bg-primary/10`}
                          data-testid={`button-edit-record-${record.id}`}
                          title="Editar peso"
                          aria-label="Editar peso"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteRecord(record.id)}
                          className={`${rowActionClass} text-muted-foreground hover:text-destructive hover:bg-destructive/10`}
                          data-testid={`button-delete-record-${record.id}`}
                          title="Apagar"
                          aria-label="Apagar pesagem"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
        </div>

        <div className="contents md:flex md:flex-col md:gap-3 md:min-w-0 md:sticky md:top-[4.25rem]">

        {/* ══════ WEIGHT ══════ */}
        <section className="order-4 md:order-none surface overflow-hidden anim-rise" style={{ animationDelay: "120ms" }} aria-label="Peso">
          <div className="flex items-center justify-between gap-3 px-3 py-2 border-b border-border/60">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Scale className="w-4 h-4" /> Peso da caixa
            </h2>
            <Segmented<WeightMode>
              label="Origem do peso"
              size="sm"
              className="w-52 max-w-[60%]"
              value={weightMode}
              onChange={setWeightMode}
              testIdPrefix="weight-mode"
              options={[
                { value: "scale", label: "Balança", icon: <Usb className="w-3.5 h-3.5" /> },
                { value: "manual", label: "Manual", icon: <Keyboard className="w-3.5 h-3.5" /> },
              ]}
            />
          </div>

          <div key={weightMode} className="p-3 sm:p-4 anim-fade">
            {/* ── SCALE ── */}
            {weightMode === "scale" && (
              <div className="text-center">
                {scaleStatus === "DISCONNECTED" && (
                  <div className="flex flex-col items-center gap-2 py-3 text-muted-foreground">
                    <span className="flex items-center justify-center w-14 h-14 rounded-2xl bg-muted">
                      <ZapOff className="w-7 h-7 opacity-50" />
                    </span>
                    <p className="font-bold text-foreground leading-tight">Balança desligada</p>
                    {scaleSupported ? (
                      <>
                        <p className="text-[13px] max-w-xs">
                          {scaleSimulated
                            ? "Simulador activo: ligue e use o painel para definir o peso."
                            : "Ligue o cabo USB e escolha a porta, ou introduza o peso à mão."}
                        </p>
                        <div className="flex flex-wrap justify-center gap-2 mt-1">
                          <button
                            onClick={connectScale}
                            className="press inline-flex items-center gap-2 h-11 px-4 bg-primary text-primary-foreground font-bold rounded-xl shadow-md shadow-primary/25"
                            data-testid="button-connect-scale-inline"
                          >
                            <Usb className="w-4 h-4" /> {scaleSimulated ? "Ligar balança simulada" : "Ligar balança FFN Baxtran"}
                          </button>
                          <button
                            onClick={() => setWeightMode("manual")}
                            className="press inline-flex items-center gap-2 h-11 px-4 bg-muted text-foreground font-bold rounded-xl hover:bg-muted/70"
                          >
                            <Keyboard className="w-4 h-4" /> Manual
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="text-[13px] max-w-xs">
                          Este browser não suporta a ligação à balança. Use o Chrome no tablet, ou introduza o peso à mão.
                        </p>
                        <button
                          onClick={() => setWeightMode("manual")}
                          className="press mt-1 inline-flex items-center gap-2 h-11 px-4 bg-primary text-primary-foreground font-bold rounded-xl shadow-md shadow-primary/25"
                        >
                          <Keyboard className="w-4 h-4" /> Usar modo Manual
                        </button>
                      </>
                    )}
                    {import.meta.env.DEV && !scaleSimulated && (
                      <button
                        onClick={() => setSimulatorEnabled(true)}
                        className="text-[13px] font-semibold text-primary underline underline-offset-4"
                        data-testid="button-enable-simulator"
                      >
                        Testar com balança simulada
                      </button>
                    )}
                  </div>
                )}
                {scaleStatus !== "DISCONNECTED" && (
                  <>
                    <div className="flex justify-end items-center h-6">
                      {reading?.status === "STABLE" ? (
                        <span className="anim-pop bg-success/15 text-success px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> ESTÁVEL
                        </span>
                      ) : !isOverload && (
                        <span className="bg-muted text-muted-foreground px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-warning animate-pulse" /> A ESTABILIZAR
                        </span>
                      )}
                    </div>
                    {isOverload ? (
                      <div className="py-4 flex flex-col items-center text-destructive animate-pulse">
                        <AlertCircle className="w-12 h-12 mb-2" />
                        <div className="text-4xl font-display font-black tracking-tight">OVERLOAD</div>
                        <p className="mt-1 font-medium">Retire peso da balança!</p>
                      </div>
                    ) : (
                      <div className="py-1">
                        <div className={`text-7xl sm:text-8xl leading-none font-display font-black tracking-tighter tabular-nums transition-colors duration-300 ${
                          reading?.status === "STABLE" ? "text-foreground" : "text-muted-foreground/70"
                        }`}>
                          {reading ? reading.weightGrams : "0"}
                          <span className="text-3xl text-muted-foreground ml-1">g</span>
                        </div>
                      </div>
                    )}
                    <ScaleDiagnostics
                      bytesReceived={bytesReceived}
                      lastByteAt={lastByteAt}
                      lastRaw={lastRaw}
                    />

                  </>
                )}
              </div>
            )}

            {/* ── MANUAL ── */}
            {weightMode === "manual" && (
              <form className="space-y-2" onSubmit={e => { e.preventDefault(); void handleWeigh(); }}>
                <div className="relative">
                  <input
                    type="number"
                    inputMode="numeric"
                    placeholder="0"
                    min={MIN_GRAMS}
                    max={MAX_GRAMS}
                    value={manualGrams}
                    onChange={(e) => setManualGrams(e.target.value)}
                    aria-label="Peso em gramas"
                    data-testid="input-manual-grams"
                    className="w-full text-center text-6xl leading-none font-display font-black tabular-nums bg-background border-2 border-border rounded-2xl px-12 py-4 placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition-[border-color,box-shadow]"
                  />
                  <span className="absolute right-4 bottom-4 text-2xl font-display font-bold text-muted-foreground pointer-events-none">g</span>
                </div>
                <p
                  className={`text-center text-[13px] font-medium px-3 py-1.5 rounded-lg transition-colors ${
                    !manualGrams ? "text-muted-foreground"
                      : isValidGrams(manualGramsValue) ? "bg-success/10 text-success"
                      : "bg-destructive/10 text-destructive"
                  }`}
                  aria-live="polite"
                >
                  {!manualGrams ? `Peso em gramas, entre ${MIN_GRAMS} e ${MAX_GRAMS}` :
                   manualGramsValue < MIN_GRAMS ? `Peso muito baixo (mín. ${MIN_GRAMS} g)` :
                   manualGramsValue > MAX_GRAMS ? `Peso muito alto (máx. ${MAX_GRAMS} g)` :
                   isValidGrams(manualGramsValue) ? `✓ ${(manualGramsValue / 1000).toFixed(3)} kg` :
                   "Peso inválido"}
                </p>
              </form>
            )}
          </div>
        </section>

        {/* ══════ QUALITY ISSUES (compact, optional) ══════ */}
        {activeWorkerId && activeWorkerCheckedIn && (
          <div
            className="order-5 md:order-none anim-rise surface !rounded-xl px-3 py-2 flex items-center gap-2 flex-wrap"
            data-testid="quality-chip-row"
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1 shrink-0">
              <AlertTriangle className="w-3 h-3" />
              Reportar
            </span>
            <div className="flex flex-wrap gap-1.5">
              <QualityChipToggles selected={pendingIssues} onToggle={toggleIssue} />
              {pendingIssues.size > 0 && (
                <button
                  type="button"
                  onClick={() => setPendingIssues(new Set())}
                  className="text-[11px] text-muted-foreground hover:text-foreground underline ml-1"
                  data-testid="quality-chip-clear"
                >
                  limpar
                </button>
              )}
            </div>
          </div>
        )}

        {/* ══════ REGISTER BUTTON ══════ */}
        {/* Sticky above the bottom nav on phones: always reachable without scrolling. */}
        <button
          onClick={handleWeigh}
          disabled={!canWeigh}
          data-testid="button-register"
          className={`order-6 md:order-none press ${activeWorkerId ? "sticky bottom-[5.25rem] z-20 md:static" : ""} w-full h-[4.5rem] px-4 rounded-2xl flex items-center justify-center gap-3 font-display font-black text-xl sm:text-2xl ${
            canWeigh
              ? "bg-gradient-to-b from-[hsl(142_71%_47%)] to-[hsl(142_72%_38%)] text-success-foreground anim-glow hover:brightness-105"
              : "bg-muted text-muted-foreground/80 cursor-not-allowed border border-border/70"
          }`}
        >
          {canWeigh && (
            <span className="anim-pop flex items-center justify-center w-9 h-9 rounded-full bg-white/20">
              <Check className="w-5 h-5" strokeWidth={3} />
            </span>
          )}
          <span className="truncate">
            {isProcessing ? "A REGISTAR…" :
             !activeWorkerId ? "IDENTIFICAR TRABALHADOR" :
             !activeWorkerCheckedIn ? "SEM ENTRADA PARA HOJE" :
             !weight ? (weightMode === "manual" ? "INTRODUZIR PESO" : "AGUARDAR LEITURA") :
             `REGISTAR  ${weight.grams} g`}
          </span>
        </button>
        </div>
        </div>
      </div>

      {/* ══════ EDIT RECORD MODAL ══════ */}
        {editingRecord && (
          <Modal onClose={closeEdit} aria-labelledby="edit-record-title" className="overflow-hidden">
              <div className="bg-warning p-5 text-warning-foreground flex items-center gap-3">
                <Pencil className="w-6 h-6" />
                <div>
                  <h3 id="edit-record-title" className="text-xl font-display font-bold">Corrigir Pesagem</h3>
                  <p className="text-warning-foreground/80 text-sm">Valor original: {editingRecord.weightGrams} g</p>
                </div>
              </div>

              <div className="p-6 space-y-4">
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Novo peso (gramas)</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={editGramsInput}
                    onChange={(e) => setEditGramsInput(e.target.value)}
                    autoFocus
                    min={MIN_GRAMS}
                    max={MAX_GRAMS}
                    className="mt-2 w-full bg-background border-2 border-border rounded-xl px-4 py-3 font-mono text-2xl text-center focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                    data-testid="input-edit-grams"
                  />
                  <p className="mt-2 text-xs text-muted-foreground text-center">
                    Permitido entre {MIN_GRAMS} g e {MAX_GRAMS} g
                  </p>
                </label>

                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" /> Ocorrências de qualidade
                  </span>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <QualityChipToggles
                      selected={editIssues}
                      onToggle={k => setEditIssues(prev => toggleInSet(prev, k))}
                      testIdPrefix="edit-quality-chip"
                    />
                  </div>
                </div>

                <p className="text-xs text-muted-foreground text-center">
                  O registo ficará marcado como <span className="font-bold text-warning-foreground">editado</span> e o valor anterior <strong>não</strong> é mantido.
                </p>
              </div>

              <div className="p-4 bg-muted/30 border-t border-border flex gap-2">
                <button
                  onClick={closeEdit}
                  className="flex-1 py-3 rounded-xl font-bold bg-muted hover:bg-muted/70 text-foreground transition-colors"
                  data-testid="button-cancel-edit"
                >
                  Cancelar
                </button>
                <button
                  onClick={submitEdit}
                  disabled={updateRecord.isPending}
                  className="flex-1 py-3 rounded-xl font-bold bg-warning text-warning-foreground hover:bg-warning/85 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  data-testid="button-save-edit"
                >
                  <Save className="w-4 h-4" />
                  {updateRecord.isPending ? "A guardar…" : "Guardar"}
                </button>
              </div>
          </Modal>
        )}
    </>
  );
}

function ScaleDiagnostics({
  bytesReceived,
  lastByteAt,
  lastRaw,
}: {
  bytesReceived: number;
  lastByteAt: number;
  lastRaw: string;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const silentForMs = lastByteAt > 0 ? now - lastByteAt : -1;
  const dotColour =
    bytesReceived === 0
      ? "bg-destructive animate-pulse"
      : silentForMs > 3000
        ? "bg-warning"
        : "bg-success animate-pulse";

  return (
    <div className="mt-3 px-3 py-2 bg-muted/40 rounded-lg text-left space-y-1.5" data-testid="scale-diagnostics">
      <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${dotColour}`} />
          Diagnóstico cabo
        </span>
        <span className="font-mono normal-case font-medium" data-testid="text-bytes-counter">
          {bytesReceived} bytes
        </span>
      </div>

      {bytesReceived === 0 ? (
        <p className="text-[11px] text-destructive font-medium leading-snug">
          Sem dados a chegar do adaptador. Verifique:
          <br />• A balança está em modo "stream contínuo"
          <br />• Baudrate do SH-B30 = 9600, 8N1 (DIP-switches)
          <br />• Cabo RS-232 entre balança e adaptador (TX/RX)
          <br />• Tente a outra porta COM se o Windows criou duas
        </p>
      ) : (
        <div className="text-[10px] font-mono text-muted-foreground break-all" data-testid="text-scale-raw">
          <span className="opacity-60 mr-1">RX:</span>
          {lastRaw || <span className="italic opacity-50">a aguardar fim de linha…</span>}
        </div>
      )}
    </div>
  );
}

const STEPS = ["Trabalhador", "Peso", "Registar"] as const;

/** Three-step progress for the weighing flow, shown in the page header. */
function Stepper({ step }: { step: 1 | 2 | 3 }) {
  return (
    <ol className="flex items-center gap-1.5" aria-label={`Passo ${step} de 3: ${STEPS[step - 1]}`}>
      {STEPS.map((label, i) => {
        const n = i + 1;
        const done = n < step;
        const current = n === step;
        return (
          <li key={label} className={`flex items-center gap-1.5 md:flex-none ${n < 3 ? "flex-1" : ""}`} aria-current={current ? "step" : undefined}>
            <span
              className={`flex items-center gap-1.5 h-8 pl-1 pr-2 sm:pr-2.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors duration-300 ${
                current ? "bg-primary text-primary-foreground shadow-sm shadow-primary/30"
                  : done ? "bg-success/12 text-success"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              <span
                className={`flex items-center justify-center w-6 h-6 rounded-full text-[11px] transition-colors duration-300 ${
                  current ? "bg-white/20" : done ? "bg-success text-success-foreground" : "bg-card"
                }`}
              >
                {done ? <Check key="done" className="anim-pop w-3.5 h-3.5" strokeWidth={3} /> : n}
              </span>
              {label}
            </span>
            {n < 3 && (
              <span className="relative flex-1 min-w-2 md:flex-none md:w-5 h-0.5 rounded-full bg-border overflow-hidden">
                <span className={`absolute inset-0 bg-success origin-left transition-transform duration-500 ${done ? "scale-x-100" : "scale-x-0"}`} />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
