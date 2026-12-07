// Vollständigkeit je Referenz (WI und Objekt). Standort und Fotos spielen keine Rolle.
import type { Ablesung, Objekt, Zaehler } from './typen';

export type Zustand = 'offen' | 'abgelesen' | 'kein-zugang';

export function zustand(z: Zaehler, a: Ablesung | undefined): Zustand {
  if (!a) return 'offen';
  if (a.status === 'kein-zugang') return 'kein-zugang';
  if (a.wechsel) {
    const w = a.wechsel;
    // Endstand null heißt „Endstand fehlt“ und ist bewusst so erfasst.
    return w.neueNummer.trim() && a.werte[0] != null ? 'abgelesen' : 'offen';
  }
  return z.zaehlwerke.every((_, i) => a.werte[i] != null) ? 'abgelesen' : 'offen';
}

export interface Objektstand {
  referenz: string;
  soll: number;
  abgelesen: number;
  keinZugang: number;
  offen: Zaehler[];
  begonnen: boolean;
  fertig: boolean; // alles abgelesen oder „kein Zugang“
}

export function objektstand(referenz: string, zaehler: Zaehler[], ablesungen: Map<string, Ablesung>): Objektstand {
  const liste = zaehler.filter((z) => z.referenz === referenz);
  let abgelesen = 0;
  let keinZugang = 0;
  const offen: Zaehler[] = [];
  for (const z of liste) {
    const s = zustand(z, ablesungen.get(z.id));
    if (s === 'abgelesen') abgelesen++;
    else if (s === 'kein-zugang') keinZugang++;
    else offen.push(z);
  }
  const begonnen = liste.some((z) => ablesungen.has(z.id));
  return { referenz, soll: liste.length, abgelesen, keinZugang, offen, begonnen, fertig: offen.length === 0 };
}

/** Hinweis beim Verlassen eines Objekts: nur wenn begonnen und noch Zähler offen. */
export function objektHinweis(
  referenz: string,
  zaehler: Zaehler[],
  ablesungen: Map<string, Ablesung>,
): Objektstand | null {
  const s = objektstand(referenz, zaehler, ablesungen);
  return s.begonnen && !s.fertig ? s : null;
}

/**
 * Ganze Anlage: Sind alle Objekte einer WI (gleiche Gruppe) fertig, aber Zähler ohne Objekt
 * noch offen, liefert die Funktion diese Zähler.
 */
export function anlageHinweis(
  gruppe: string,
  objekte: Objekt[],
  zaehler: Zaehler[],
  ablesungen: Map<string, Ablesung>,
): { referenz: string; offen: Zaehler[] } | null {
  const inGruppe = objekte.filter((o) => o.gruppe === gruppe);
  const mitObjekt = inGruppe.filter((o) => o.objekt);
  const anlage = inGruppe.filter((o) => !o.objekt);
  if (!mitObjekt.length || !anlage.length) return null;
  if (!mitObjekt.every((o) => objektstand(o.referenz, zaehler, ablesungen).fertig)) return null;
  for (const a of anlage) {
    const s = objektstand(a.referenz, zaehler, ablesungen);
    if (!s.fertig) return { referenz: a.referenz, offen: s.offen };
  }
  return null;
}
