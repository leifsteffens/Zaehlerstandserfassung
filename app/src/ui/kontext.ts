import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Ablesepaket, Ablesung, Objekt, Zaehler } from '../kern/typen';
import type { Einheit } from '../kern/einheiten';
import type { Einstellungen } from '../daten/speicher';

export type Ansicht =
  | { art: 'start' }
  | { art: 'liste' }
  | { art: 'einheit'; wi: string }
  | { art: 'zaehler'; id: string }
  | { art: 'wechsel'; id: string; standNeu?: string }
  | { art: 'keinZugang'; id: string }
  | { art: 'neu'; wi: string }
  | { art: 'fertig'; wi: string }
  | { art: 'uebergabe' }
  | { art: 'einstellungen' };

export interface AppDaten {
  paket: Ablesepaket;
  einst: Einstellungen;
  ablesungen: Map<string, Ablesung>; // je Zähler-ID
  zaehler: Map<string, Zaehler>;
  objekte: Map<string, Objekt>;
  einheiten: Map<string, Einheit>;
  geheZu: (a: Ansicht, ohnePruefung?: boolean) => void;
  speichern: (a: Ablesung) => Promise<void>;
  setzeEinst: (e: Einstellungen) => Promise<void>;
  meldung: (text: string) => void;
  fotoSpeichern: (datei: File) => Promise<{ id: string; url: string }>;
  fotoUrl: (id: string) => Promise<string | undefined>;
  /** Nächster offener Zähler der WI nach dem genannten (danach wieder von vorn). */
  naechsterOffener: (wi: string, nach?: string) => Zaehler | undefined;
  einheitFertigPruefen: (wi: string) => void;
}

export const AppKontext = createContext<AppDaten>(null as unknown as AppDaten);
export const useApp = () => useContext(AppKontext);
