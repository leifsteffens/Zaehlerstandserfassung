import type { Datum } from './typen';

const TAG = 86_400_000;

export function zuTag(d: Datum): number {
  const [j, m, t] = d.split('-').map(Number);
  return Date.UTC(j, m - 1, t) / TAG;
}

export function ausTag(n: number): Datum {
  return new Date(n * TAG).toISOString().slice(0, 10);
}

/** Tage im Zeitraum vom Tag nach `von` bis einschließlich `bis`. */
export function tageZwischen(von: Datum, bis: Datum): number {
  return zuTag(bis) - zuTag(von);
}

export function plusTage(d: Datum, n: number): Datum {
  return ausTag(zuTag(d) + n);
}

export function heute(): Datum {
  const d = new Date();
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function deutsch(d: Datum): string {
  const [j, m, t] = d.split('-');
  return `${t}.${m}.${j}`;
}
