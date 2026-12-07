// Plausibilität (Abschnitt 8): Vergleich mit dem erwarteten Verbrauch im gleichen Zeitraum.
import type { Datum, Gradtage, Medium, Pruefung } from './typen';
import { plusTage, tageZwischen, zuTag, ausTag } from './datum';

const EPS = 1e-9;

export function abweichung(verbrauch: number, erwartet: number): number {
  return (verbrauch - erwartet) / erwartet;
}

/** Genau die Schwelle löst keinen Hinweis aus. */
export function innerhalb(abw: number, schwelle: number): boolean {
  return Math.abs(abw) <= schwelle + EPS;
}

export type Methode = 'tage' | 'gradtage';

/** Nach Gradtagen: Gas, Fernwärme, Wärmezähler für Heizung, Wärmepumpenstrom. Sonst nach Tagen. */
export function methodeFuer(medium: Medium, verbraucher: string): Methode {
  const v = verbraucher.toLowerCase();
  if (medium === 'Gas' || medium === 'Fernwärme') return 'gradtage';
  if (medium === 'Wärmemenge') return v.includes('warmwasser') ? 'tage' : 'gradtage';
  if (medium === 'Strom' && (v.includes('wärmepumpe') || v.includes('waermepumpe'))) return 'gradtage';
  return 'tage';
}

// Feste Gradtagzahlen in Promille je Monat. Juni bis August zusammen 40, verteilt auf 92 Tage.
const FEST: Record<number, number> = { 1: 170, 2: 150, 3: 130, 4: 80, 5: 40, 9: 30, 10: 80, 11: 120, 12: 160 };

function tageImMonat(j: number, m: number): number {
  return new Date(Date.UTC(j, m, 0)).getUTCDate();
}

function festProTag(j: number, m: number): number {
  if (m >= 6 && m <= 8) return 40 / 92;
  return FEST[m] / tageImMonat(j, m);
}

/** Monatssumme gemessener Gradtage; fehlt der Monat: Mittel desselben Monats der letzten fünf Jahre. */
function gemessenMonat(monate: Record<string, number>, j: number, m: number): number | null {
  const key = `${j}-${String(m).padStart(2, '0')}`;
  if (monate[key] != null) return monate[key];
  const werte: number[] = [];
  for (let k = 1; k <= 5; k++) {
    const w = monate[`${j - k}-${String(m).padStart(2, '0')}`];
    if (w != null) werte.push(w);
  }
  return werte.length ? werte.reduce((a, b) => a + b, 0) / werte.length : null;
}

/** Gradtage im Zeitraum vom Tag nach `von` bis einschließlich `bis`. Angebrochene Monate tageweise. */
export function gradtageSumme(von: Datum, bis: Datum, gt: Gradtage): number | null {
  let summe = 0;
  for (let t = zuTag(von) + 1; t <= zuTag(bis); t++) {
    const d = ausTag(t);
    const j = Number(d.slice(0, 4));
    const m = Number(d.slice(5, 7));
    if (gt.art === 'fest') {
      summe += festProTag(j, m);
    } else {
      const w = gemessenMonat(gt.monate, j, m);
      if (w == null) return null;
      summe += w / tageImMonat(j, m);
    }
  }
  return summe;
}

/** Gas-Vorjahr in kWh zuerst in m³ umrechnen. Fehlt der Umrechnungswert: nicht prüfbar (null). */
export function vorjahrInZaehlereinheit(
  wert: number | null | undefined,
  medium: Medium,
  vorjahrEinheit: string | undefined,
  kwhJeM3: number | undefined,
): number | null {
  if (wert == null) return null;
  if (medium === 'Gas' && vorjahrEinheit === 'kWh') return kwhJeM3 ? wert / kwhJeM3 : null;
  return wert;
}

export interface Erwartungseingabe {
  vorjahr: number;
  letztesDatum: Datum;
  datum: Datum;
  vorjahrBeginn?: Datum; // Standard: letztesDatum − 365 Tage
  methode: Methode;
  g?: number; // wetterunabhängiger Anteil (0 oder 0,2)
  gradtage?: Gradtage;
}

export function erwartung(e: Erwartungseingabe): { erwartet: number; tageAktuell: number } {
  const beginnVJ = e.vorjahrBeginn ?? plusTage(e.letztesDatum, -365);
  const tageAktuell = tageZwischen(e.letztesDatum, e.datum);
  const tageVJ = tageZwischen(beginnVJ, e.letztesDatum);
  const anteilTage = tageAktuell / tageVJ;
  if (e.methode === 'tage') return { erwartet: e.vorjahr * anteilTage, tageAktuell };
  const g = e.g ?? 0;
  // Für beide Zeiträume dieselbe Methode: gemessen, sonst beide mit der festen Tabelle.
  let gt: Gradtage = e.gradtage ?? { art: 'fest' };
  let gA = gradtageSumme(e.letztesDatum, e.datum, gt);
  let gV = gradtageSumme(beginnVJ, e.letztesDatum, gt);
  if (gA == null || gV == null || gV <= 0) {
    gt = { art: 'fest' };
    gA = gradtageSumme(e.letztesDatum, e.datum, gt)!;
    gV = gradtageSumme(beginnVJ, e.letztesDatum, gt)!;
  }
  return { erwartet: e.vorjahr * (g * anteilTage + (1 - g) * (gA / gV)), tageAktuell };
}

/** Vollständige Prüfung eines Verbrauchs. Sperrt nie, liefert nur den Status. */
export function pruefe(p: {
  verbrauch: number | null;
  vorjahr: number | null | undefined;
  letztesDatum: Datum;
  datum: Datum;
  vorjahrBeginn?: Datum;
  methode: Methode;
  g?: number;
  gradtage?: Gradtage;
  schwelle?: number;
}): Pruefung {
  const leer: Pruefung = { status: 'nicht pruefbar', verbrauch: p.verbrauch, erwartet: null, abweichung: null };
  if (p.verbrauch == null || p.vorjahr == null || p.vorjahr < 0) return leer;
  if (tageZwischen(p.letztesDatum, p.datum) < 30) return leer;
  const { erwartet } = erwartung({ ...p, vorjahr: p.vorjahr });
  const r = (x: number) => Math.round(x * 1000) / 1000;
  if (p.vorjahr === 0) {
    return {
      status: p.verbrauch > 0 ? 'vorjahr null' : 'ok',
      verbrauch: p.verbrauch,
      erwartet: 0,
      abweichung: null,
      methode: p.methode,
    };
  }
  const abw = abweichung(p.verbrauch, erwartet);
  return {
    status: innerhalb(abw, p.schwelle ?? 0.15) ? 'ok' : 'auffaellig',
    verbrauch: p.verbrauch,
    erwartet: r(erwartet),
    abweichung: abw,
    methode: p.methode,
  };
}
