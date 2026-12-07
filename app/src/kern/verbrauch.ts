// Verbrauch, Überlauf und Zählerwechsel (Abschnitte 6 und 7 des Auftrags).
import type { Zaehlerart } from './typen';
import { abweichung, innerhalb } from './plausi';

/** Gerechnet wird mit den Ziffern vor dem Komma, außer bei „Nachkommastellen ablesen“. */
export function rechenStand(stand: number, nachkomma: boolean): number {
  return nachkomma ? stand : Math.floor(stand + 1e-9);
}

function runden(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

/** Verbrauch zwischen zwei Ständen, optional mit Überläufen. */
export function verbrauch(
  alt: number,
  neu: number,
  faktor = 1,
  nachkomma = false,
  stellen?: number,
  durchlaeufe = 0,
): number {
  const a = rechenStand(alt, nachkomma);
  const n = rechenStand(neu, nachkomma);
  const spanne = durchlaeufe > 0 ? durchlaeufe * 10 ** (stellen ?? 0) : 0;
  return runden((spanne + n - a) * faktor);
}

/**
 * Stellenzahl für die Überlauf-Rechnung.
 * Bekannt: aus der Liste. Sonst bei Zwischenzählern mit altem Stand bis 9999: vier Stellen (angenommen).
 */
export function stellenFuer(
  stellen: number | undefined,
  zaehlerart: Zaehlerart,
  alt: number,
): { stellen?: number; angenommen: boolean } {
  if (stellen) return { stellen, angenommen: false };
  if (zaehlerart === 'Zwischenzähler' && alt <= 9999) return { stellen: 4, angenommen: true };
  return { angenommen: false };
}

export type Rueckgang =
  | { art: 'kein' } // neuer Stand nicht niedriger
  | { art: 'auto'; verbrauch: number; stellen: number; angenommen: boolean }
  | { art: 'frage'; stellen?: number; angenommen: boolean; ueberlaufVerbrauch?: number };

/**
 * Entscheidet, was bei einem niedrigeren neuen Stand passiert.
 * Automatisch nur, wenn die Stellenzahl bekannt ist und der Überlauf-Verbrauch
 * höchstens `schwelle` neben dem erwarteten Verbrauch liegt.
 */
export function pruefeRueckgang(p: {
  alt: number;
  neu: number;
  faktor?: number;
  nachkomma?: boolean;
  stellen?: number;
  zaehlerart: Zaehlerart;
  erwartet?: number | null;
  schwelle?: number;
}): Rueckgang {
  const faktor = p.faktor ?? 1;
  const nachkomma = p.nachkomma ?? false;
  if (rechenStand(p.neu, nachkomma) >= rechenStand(p.alt, nachkomma)) return { art: 'kein' };
  const s = stellenFuer(p.stellen, p.zaehlerart, rechenStand(p.alt, nachkomma));
  if (!s.stellen) return { art: 'frage', angenommen: false };
  const v = verbrauch(p.alt, p.neu, faktor, nachkomma, s.stellen, 1);
  if (v >= 0 && p.erwartet != null && p.erwartet > 0 && innerhalb(abweichung(v, p.erwartet), p.schwelle ?? 0.15)) {
    return { art: 'auto', verbrauch: v, stellen: s.stellen, angenommen: s.angenommen };
  }
  return { art: 'frage', stellen: s.stellen, angenommen: s.angenommen, ueberlaufVerbrauch: v };
}

/**
 * Mehrfacher Überlauf: Liegt der Verbrauch außerhalb der Schwelle und brächte genau ein
 * zusätzlicher Durchlauf ihn in den Rahmen, wird dieser Wert vorgeschlagen. Nie automatisch.
 */
export function vorschlagMehrfach(p: {
  verbrauch: number;
  erwartet?: number | null;
  stellen?: number;
  faktor?: number;
  schwelle?: number;
}): number | undefined {
  if (!p.stellen || p.erwartet == null || p.erwartet <= 0) return undefined;
  const schwelle = p.schwelle ?? 0.15;
  if (innerhalb(abweichung(p.verbrauch, p.erwartet), schwelle)) return undefined;
  const mit = runden(p.verbrauch + 10 ** p.stellen * (p.faktor ?? 1));
  return innerhalb(abweichung(mit, p.erwartet), schwelle) ? mit : undefined;
}

/**
 * Verbrauch über einen Zählerwechsel:
 * (Endstand alt − letzter Stand alt) × Faktor alt + (Stand neu − Anfangsstand neu) × Faktor neu.
 * Endstand fehlt → kein Verbrauch (null). Liegt der Endstand unter dem letzten Stand,
 * gilt die Überlauf-Regel; ohne Stellenzahl ebenfalls null (Rückfrage nötig).
 */
export function verbrauchWechsel(p: {
  letzterStandAlt: number;
  endstandAlt: number | null;
  faktorAlt?: number;
  stellenAlt?: number;
  zaehlerart?: Zaehlerart;
  nachkomma?: boolean;
  anfangNeu: number;
  standNeu: number;
  faktorNeu?: number;
}): { alt: number; neu: number; summe: number; ueberlaufAlt: boolean } | null {
  if (p.endstandAlt == null) return null;
  const nk = p.nachkomma ?? false;
  let ueberlaufAlt = false;
  let alt: number;
  if (rechenStand(p.endstandAlt, nk) < rechenStand(p.letzterStandAlt, nk)) {
    const s = stellenFuer(p.stellenAlt, p.zaehlerart ?? 'Hauptzähler', rechenStand(p.letzterStandAlt, nk));
    if (!s.stellen) return null;
    alt = verbrauch(p.letzterStandAlt, p.endstandAlt, p.faktorAlt ?? 1, nk, s.stellen, 1);
    ueberlaufAlt = true;
  } else {
    alt = verbrauch(p.letzterStandAlt, p.endstandAlt, p.faktorAlt ?? 1, nk);
  }
  const neu = verbrauch(p.anfangNeu, p.standNeu, p.faktorNeu ?? 1, nk);
  return { alt, neu, summe: runden(alt + neu), ueberlaufAlt };
}
