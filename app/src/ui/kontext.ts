import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Ablesepaket, Ablesung, Objekt, Zaehler } from '../kern/typen';
import type { Einstellungen } from '../daten/speicher';

export type Ansicht =
  | { art: 'start' }
  | { art: 'liste' }
  | { art: 'objekt'; ref: string }
  | { art: 'zaehler'; id: string }
  | { art: 'wechsel'; id: string; standNeu?: string }
  | { art: 'keinZugang'; id: string }
  | { art: 'neu'; ref: string }
  | { art: 'fertig'; ref: string }
  | { art: 'uebergabe' }
  | { art: 'einstellungen' };

export interface AppDaten {
  paket: Ablesepaket;
  einst: Einstellungen;
  ablesungen: Map<string, Ablesung>; // je Zähler-ID
  zaehler: Map<string, Zaehler>;
  objekte: Map<string, Objekt>;
  geheZu: (a: Ansicht, ohnePruefung?: boolean) => void;
  speichern: (a: Ablesung) => Promise<void>;
  setzeEinst: (e: Einstellungen) => Promise<void>;
  meldung: (text: string) => void;
  fotoSpeichern: (datei: File) => Promise<{ id: string; url: string }>;
  fotoUrl: (id: string) => Promise<string | undefined>;
  /** Nächster offener Zähler im Objekt, ohne den genannten. */
  naechsterOffener: (ref: string, ausser?: string) => Zaehler | undefined;
  objektFertigPruefen: (ref: string) => void;
}

export const AppKontext = createContext<AppDaten>(null as unknown as AppDaten);
export const useApp = () => useContext(AppKontext);

/** Zähler eines Objekts in sinnvoller Reihenfolge (wie in der Liste). */
export function zaehlerVon(ref: string, alle: Map<string, Zaehler>): Zaehler[] {
  return [...alle.values()].filter((z) => z.referenz === ref).sort((a, b) => a.zeile - b.zeile);
}
