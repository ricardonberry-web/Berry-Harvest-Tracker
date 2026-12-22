/**
 * Demonstration data for the showcase page. Nothing here comes from a real
 * farm: the names are the app's seed workers plus two invented ones.
 */
export type DemoWorker = {
  id: string;
  name: string;
  kg: number;
  boxes: number;
  hours: number;
  issues: number;
  checkIn: string;
  /** null = still in the field */
  checkOut: string | null;
};

export const WORKERS: DemoWorker[] = [
  { id: "W001", name: "Maria Silva", kg: 86.4, boxes: 34, hours: 7.5, issues: 1, checkIn: "07:05", checkOut: "15:05" },
  { id: "W002", name: "João Costa", kg: 78.9, boxes: 30, hours: 6.5, issues: 3, checkIn: "07:30", checkOut: "14:30" },
  { id: "W003", name: "Ana Pereira", kg: 92.1, boxes: 37, hours: 8.0, issues: 0, checkIn: "07:00", checkOut: "15:30" },
  { id: "W004", name: "Carlos Matos", kg: 64.3, boxes: 26, hours: 5.0, issues: 2, checkIn: "09:00", checkOut: "14:00" },
  { id: "W005", name: "Rita Fonseca", kg: 71.8, boxes: 29, hours: 7.0, issues: 1, checkIn: "08:00", checkOut: "15:30" },
  { id: "W006", name: "Tiago Lopes", kg: 58.6, boxes: 22, hours: 6.0, issues: 4, checkIn: "10:30", checkOut: null },
];

/** Team kg weighed in each hour of the demo day (sums to the workers' total). */
export const HOURLY: { hour: number; kg: number }[] = [
  { hour: 7, kg: 18.2 },
  { hour: 8, kg: 41.0 },
  { hour: 9, kg: 56.3 },
  { hour: 10, kg: 63.1 },
  { hour: 11, kg: 58.4 },
  { hour: 12, kg: 22.0 },
  { hour: 13, kg: 49.2 },
  { hour: 14, kg: 57.0 },
  { hour: 15, kg: 47.6 },
  { hour: 16, kg: 27.8 },
  { hour: 17, kg: 11.5 },
];

export const QUALITY: { key: string; label: string; count: number; chip: string }[] = [
  { key: "CALIBRE", label: "Calibre", count: 4, chip: "bg-blue-100 text-blue-800 border-blue-300" },
  { key: "PENDUNCULOS", label: "Pedúnculos", count: 3, chip: "bg-amber-100 text-amber-800 border-amber-300" },
  { key: "VERDE", label: "Verde", count: 2, chip: "bg-emerald-100 text-emerald-800 border-emerald-300" },
  { key: "MOLE", label: "Mole", count: 1, chip: "bg-orange-100 text-orange-800 border-orange-300" },
  { key: "OUTROS", label: "Outros", count: 1, chip: "bg-slate-200 text-slate-800 border-slate-300" },
];

export const TOTAL_KG = WORKERS.reduce((sum, w) => sum + w.kg, 0);
export const TOTAL_BOXES = WORKERS.reduce((sum, w) => sum + w.boxes, 0);
export const TOTAL_HOURS = WORKERS.reduce((sum, w) => sum + w.hours, 0);

export function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** pt-PT number with a fixed number of decimals (decimal comma). */
export function fmt(value: number, decimals = 1): string {
  return value.toLocaleString("pt-PT", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
