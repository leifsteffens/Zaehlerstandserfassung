// Wirtschaftseinheiten (WI): alle Objekte (UVE) und die Zähler der ganzen Anlage zusammen.
import type { Objekt, Zaehler } from './typen';
import { wiVon } from './vollstaendigkeit';

export interface Einheit {
  wi: string;
  /** Objekte der WI, die ganze Anlage zuerst */
  objekte: Objekt[];
  /** verschiedene Adressen in der Reihenfolge der Objekte */
  adressen: string[];
  orte: string[];
  ableser: string[];
  punkte: { lat: number; lon: number }[];
}

export function einheitenAus(objekte: Objekt[]): Map<string, Einheit> {
  const m = new Map<string, Einheit>();
  for (const o of [...objekte].sort((a, b) => a.referenz.localeCompare(b.referenz))) {
    let e = m.get(o.wi);
    if (!e) {
      e = { wi: o.wi, objekte: [], adressen: [], orte: [], ableser: [], punkte: [] };
      m.set(o.wi, e);
    }
    e.objekte.push(o);
    if (o.adresse && !e.adressen.includes(o.adresse)) e.adressen.push(o.adresse);
    if (o.ort && !e.orte.includes(o.ort)) e.orte.push(o.ort);
    for (const a of o.ableser) if (!e.ableser.includes(a)) e.ableser.push(a);
    if (o.lat != null && o.lon != null) e.punkte.push({ lat: o.lat, lon: o.lon });
  }
  return new Map([...m.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

/** Zähler einer WI in Ablese-Reihenfolge: nach Objekt, dann wie in der Liste. */
export function zaehlerDerEinheit(wi: string, alle: Iterable<Zaehler>): Zaehler[] {
  return [...alle]
    .filter((z) => wiVon(z.referenz) === wi)
    .sort((a, b) => a.referenz.localeCompare(b.referenz) || a.zeile - b.zeile);
}

/** „UVE 02“ oder „Ganze Anlage“ */
export function uveText(o: Objekt | undefined): string {
  return o?.objekt ? `UVE ${o.objekt}` : 'Ganze Anlage';
}

/** Kurzer Adresstext einer WI: die erste Adresse, dann „und N weitere Adressen“. */
export function adressenText(e: Einheit): string {
  const n = e.adressen.length - 1;
  if (n <= 0) return e.adressen[0] ?? '';
  return `${e.adressen[0]} und ${n} weitere ${n === 1 ? 'Adresse' : 'Adressen'}`;
}
