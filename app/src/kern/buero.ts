// Funktionen für die Büro-Seite: Zusammenführen und Versorger-Datei.
import type { Ablesung, Objekt, Zaehler } from './typen';

export interface Konflikt {
  zaehlerId: string;
  ablesungen: Ablesung[];
}

function gleicheWerte(a: Ablesung, b: Ablesung): boolean {
  return (
    a.status === b.status &&
    JSON.stringify(a.werte) === JSON.stringify(b.werte) &&
    (a.wechsel?.endstandAlt ?? null) === (b.wechsel?.endstandAlt ?? null)
  );
}

/**
 * Führt Ablesungen mehrerer Geräte zusammen. Gleiche Kennung = dieselbe Ablesung (neuester Stand gilt),
 * doppeltes Laden verdoppelt also nichts. Unterschiedliche Werte für denselben Zähler werden als
 * Konflikt gemeldet und nie still überschrieben.
 */
export function zusammenfuehren(...listen: Ablesung[][]): { ablesungen: Ablesung[]; konflikte: Konflikt[] } {
  const nachId = new Map<string, Ablesung>();
  for (const liste of listen) {
    for (const a of liste) {
      const da = nachId.get(a.id);
      if (!da || da.geaendert < a.geaendert) nachId.set(a.id, a);
    }
  }
  const ablesungen = [...nachId.values()];
  const nachZaehler = new Map<string, Ablesung[]>();
  for (const a of ablesungen) {
    const l = nachZaehler.get(a.zaehlerId) ?? [];
    l.push(a);
    nachZaehler.set(a.zaehlerId, l);
  }
  const konflikte: Konflikt[] = [];
  for (const [zaehlerId, l] of nachZaehler) {
    if (l.length > 1 && l.some((x) => !gleicheWerte(x, l[0]))) konflikte.push({ zaehlerId, ablesungen: l });
  }
  return { ablesungen, konflikte };
}

export interface VersorgerZeile {
  marktlokation: string;
  zaehlernummer: string;
  medium: string;
  zaehlwerk: string;
  adresse: string;
  stand: number | null;
  einheit: string;
  datum: string;
  grund: string;
}

/** Versorger-Datei: nur Hauptzähler. Ein Zählerwechsel ergibt drei Zeilen. */
export function versorgerZeilen(zaehler: Zaehler[], objekte: Objekt[], ablesungen: Ablesung[]): VersorgerZeile[] {
  const zNachId = new Map(zaehler.map((z) => [z.id, z]));
  const oNachRef = new Map(objekte.map((o) => [o.referenz, o]));
  const zeilen: VersorgerZeile[] = [];
  for (const a of ablesungen) {
    const z = zNachId.get(a.zaehlerId);
    if (!z || z.zaehlerart !== 'Hauptzähler' || a.status !== 'abgelesen') continue;
    const o = oNachRef.get(z.referenz);
    const basis = {
      marktlokation: z.marktlokation ?? '',
      medium: z.medium,
      adresse: o ? `${o.adresse}, ${o.plz} ${o.ort}` : '',
      einheit: z.einheit,
    };
    if (a.wechsel) {
      const w = a.wechsel;
      zeilen.push({ ...basis, zaehlernummer: z.zaehlernummer ?? '', zaehlwerk: z.zaehlwerke[0], stand: w.endstandAlt, datum: w.ausbaudatum, grund: 'Zählerwechsel Ausbau' });
      zeilen.push({ ...basis, zaehlernummer: w.neueNummer, zaehlwerk: z.zaehlwerke[0], stand: w.anfangNeu, datum: w.einbaudatum, grund: 'Zählerwechsel Einbau' });
      zeilen.push({ ...basis, zaehlernummer: w.neueNummer, zaehlwerk: z.zaehlwerke[0], stand: a.werte[0], datum: a.datum, grund: 'Turnusablesung' });
      continue;
    }
    z.zaehlwerke.forEach((zw, i) =>
      zeilen.push({ ...basis, zaehlernummer: z.zaehlernummer ?? '', zaehlwerk: zw, stand: a.werte[i], datum: a.datum, grund: 'Turnusablesung' }),
    );
  }
  return zeilen;
}
