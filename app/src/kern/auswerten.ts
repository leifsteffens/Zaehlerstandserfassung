// Verbindet Zähler, Ablesung und Paket-Einstellungen zu Verbrauch und Prüfergebnis.
import type { Ablesepaket, Ablesung, Datum, Pruefung, Zaehler } from './typen';
import { verbrauch, verbrauchWechsel, vorschlagMehrfach } from './verbrauch';
import { erwartung, methodeFuer, pruefe, vorjahrInZaehlereinheit } from './plausi';
import { tageZwischen } from './datum';

type Einstellung = Pick<Ablesepaket, 'schwelle' | 'gAnteil' | 'gradtage'>;

export function schwelleFuer(z: Zaehler, p: Einstellung): number {
  return p.schwelle?.[z.medium] ?? 0.15;
}

function gFuer(z: Zaehler, p: Einstellung): number {
  return z.warmwasserUeberHeizung ? (p.gAnteil ?? 0.2) : 0;
}

/** Erwarteter Verbrauch für ein Zählwerk bis `datum`, oder null wenn nicht prüfbar. */
export function erwartetFuer(z: Zaehler, i: number, datum: Datum, p: Einstellung): number | null {
  if (!z.pruefbar) return null;
  const vj = vorjahrInZaehlereinheit(z.vorjahr[i], z.medium, z.vorjahrEinheit, z.kwhJeM3);
  if (vj == null || vj <= 0) return null;
  if (tageZwischen(z.letztesDatum, datum) < 30) return null;
  return erwartung({
    vorjahr: vj,
    letztesDatum: z.letztesDatum,
    datum,
    vorjahrBeginn: z.vorjahrBeginn,
    methode: methodeFuer(z.medium, z.verbraucher),
    g: gFuer(z, p),
    gradtage: p.gradtage,
  }).erwartet;
}

export function verbrauchFuer(
  z: Zaehler,
  a: Pick<Ablesung, 'werte' | 'ueberlauf' | 'wechsel' | 'stellenAngenommen'>,
  i: number,
): number | null {
  const alt = z.letzterStand[i];
  const neu = a.werte[i];
  if (neu == null) return null;
  const stellen = z.stellen ?? a.stellenAngenommen;
  if (a.wechsel) {
    if (alt == null) return null;
    const w = a.wechsel;
    const r = verbrauchWechsel({
      letzterStandAlt: alt,
      endstandAlt: w.endstandAlt,
      faktorAlt: z.faktor,
      stellenAlt: stellen,
      zaehlerart: z.zaehlerart,
      nachkomma: z.nachkomma,
      anfangNeu: w.anfangNeu,
      standNeu: neu,
      faktorNeu: w.faktorNeu,
    });
    return r?.summe ?? null;
  }
  if (alt == null) return null;
  return verbrauch(alt, neu, z.faktor, z.nachkomma, stellen, a.ueberlauf[i] ?? 0);
}

export function auswerten(
  z: Zaehler,
  a: Pick<Ablesung, 'werte' | 'ueberlauf' | 'wechsel' | 'stellenAngenommen' | 'datum' | 'status'>,
  p: Einstellung,
): Pruefung[] {
  return z.zaehlwerke.map((_, i) => {
    if (a.status !== 'abgelesen') return { status: 'nicht pruefbar', verbrauch: null, erwartet: null, abweichung: null };
    const v = verbrauchFuer(z, a, i);
    if (!z.pruefbar) return { status: 'nicht pruefbar', verbrauch: v, erwartet: null, abweichung: null };
    const vj = vorjahrInZaehlereinheit(z.vorjahr[i], z.medium, z.vorjahrEinheit, z.kwhJeM3);
    const erg = pruefe({
      verbrauch: v,
      vorjahr: vj,
      letztesDatum: z.letztesDatum,
      datum: a.datum,
      vorjahrBeginn: z.vorjahrBeginn,
      methode: methodeFuer(z.medium, z.verbraucher),
      g: gFuer(z, p),
      gradtage: p.gradtage,
      schwelle: schwelleFuer(z, p),
    });
    if (erg.status === 'auffaellig' && v != null && !a.wechsel) {
      const vorschlag = vorschlagMehrfach({
        verbrauch: v,
        erwartet: erg.erwartet,
        stellen: z.stellen ?? a.stellenAngenommen,
        faktor: z.faktor,
        schwelle: schwelleFuer(z, p),
      });
      if (vorschlag != null) erg.vorschlagMehrfach = vorschlag;
    }
    return erg;
  });
}
