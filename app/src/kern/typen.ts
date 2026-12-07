// Datenmodell der App. Reine Typen, keine Logik.
// Die Datenschicht (src/daten) speichert diese Objekte in IndexedDB.
// Eine spätere Synchronisierung mit einem Server kann dieselben Typen verwenden.

export type Medium = 'Wasser' | 'Strom' | 'Gas' | 'Fernwärme' | 'Wärmemenge';
export type Zaehlerart = 'Hauptzähler' | 'Zwischenzähler';
export type Datum = string; // 'JJJJ-MM-TT'

/** Gradtage: entweder feste Tabelle (Promille) oder gemessene Monatssummen. */
export type Gradtage =
  | { art: 'fest' }
  | { art: 'gemessen'; station?: string; monate: Record<string, number> }; // 'JJJJ-MM' -> Summe

export interface Ableser {
  kuerzel: string;
  name: string;
}

/** Eine Referenz (WI oder WI.Objekt) mit Adresse und Standort. */
export interface Objekt {
  referenz: string; // '011.02' oder '139'
  wi: string; // '011'
  objekt: string | null; // '02' oder null = ganze Anlage
  adresse: string; // Straße und Hausnummer
  plz: string;
  ort: string;
  lat?: number;
  lon?: number;
  ableser: string[]; // Kürzel
  /** Zähler ohne Objekt werden nur mit Objekten derselben Gruppe verglichen (WI + PLZ). */
  gruppe: string;
}

export interface Wechselinfo {
  art: 'erfolgt' | 'geplant';
  text: string;
  altNummer?: string;
  ausbaudatum?: Datum;
  einbaustandNeu?: number;
  endstandAlt?: number;
}

/** Ein Zählpunkt aus der Zählerliste. Ein Eintrag je Zähler, Zählwerke als Liste. */
export interface Zaehler {
  id: string; // stabil, z. B. 'Z170' (Zeile der Masterdatei)
  zeile: number;
  referenz: string;
  zaehlernummer: string | null; // null = keine lesbare Nummer
  nummerText: string; // so wie in der Liste
  marktlokation?: string;
  /** Straße/Verbrauchsstelle dieses Zählers aus der Liste, falls vorhanden */
  verbrauchsstelle?: string;
  medium: Medium;
  zaehlerart: Zaehlerart;
  verbraucher: string;
  hinweis?: string;
  notiz?: string;
  wechselText?: string; // Spalte „alter Zähler // Wechsel 2026“
  zaehlwerke: string[]; // [''] oder ['1.8.0', '2.8.0']
  letzterStand: (number | null)[]; // je Zählwerk
  letztesDatum: Datum;
  stellen?: number;
  nachkomma: boolean;
  faktor: number;
  einheit: string; // 'm³', 'kWh', 'MWh' oder '?'
  vorjahr: (number | null)[]; // Verbrauch im Vorjahreszeitraum je Zählwerk
  vorjahrEinheit?: string; // nur Gas: 'm³' oder 'kWh'
  vorjahrBeginn?: Datum; // Standard: letztesDatum − 365 Tage
  kwhJeM3?: number;
  warmwasserUeberHeizung: boolean;
  pruefbar: boolean; // false: keine Plausibilitätsprüfung (z. B. Einheit unklar)
  wechsel?: Wechselinfo;
}

export interface Ablesepaket {
  format: 'zaehlerpaket';
  version: 1;
  erstellt: string;
  stichtag: Datum;
  uploadLink?: string;
  masterSpalten?: string[]; // Kopfzeile der Masterdatei, für die Ergebnis-Excel
  schwelle: Partial<Record<Medium, number>>; // 0.15 = 15 %
  gAnteil: number; // wetterunabhängiger Anteil bei Warmwasser über Heizung, Standard 0.2
  gradtage: Gradtage;
  ableser: Ableser[];
  objekte: Objekt[];
  zaehler: Zaehler[];
}

export type Pruefstatus = 'ok' | 'auffaellig' | 'nicht pruefbar' | 'vorjahr null';

export interface Pruefung {
  status: Pruefstatus;
  verbrauch: number | null;
  erwartet: number | null;
  abweichung: number | null; // 0.25 = +25 %
  methode?: 'tage' | 'gradtage';
  vorschlagMehrfach?: number; // Verbrauch mit einem zusätzlichen Durchlauf
}

export interface WechselErfassung {
  altNummer: string;
  endstandAlt: number | null; // null = „Endstand fehlt“
  ausbaudatum: Datum;
  neueNummer: string;
  anfangNeu: number;
  einbaudatum: Datum;
  faktorNeu: number;
  ueberlaufAlt?: boolean;
}

export interface NeuerZaehler {
  nummer: string;
  medium: Medium;
  marktlokation?: string;
}

/** Eine Ablesung auf dem Gerät. Je Zähler und Gerät gibt es eine, Korrekturen landen im Verlauf. */
export interface Ablesung {
  id: string; // eindeutig über alle Geräte
  zaehlerId: string;
  referenz: string;
  geraet: string;
  ableser: string;
  status: 'abgelesen' | 'kein-zugang';
  grund?: string;
  datum: Datum;
  werte: (number | null)[]; // je Zählwerk; beim Wechsel: Stand des neuen Zählers
  ueberlauf: number[]; // Anzahl Durchläufe je Zählwerk (0 = keiner)
  stellenAngenommen?: number; // vier Stellen angenommen oder vom Ableser angegeben
  wechsel?: WechselErfassung;
  neuerZaehler?: NeuerZaehler; // „Zähler fehlt in der Liste“
  pruefung: Pruefung[]; // je Zählwerk
  bestaetigt: boolean; // „Stimmt so“
  bemerkung?: string;
  fotos: string[]; // Foto-IDs: [Foto] oder [Foto alt, Foto neu]
  fotoFehlt: boolean;
  erstellt: string;
  geaendert: string;
  uebergeben?: string; // Zeitpunkt der letzten Übergabe dieses Stands
  verlauf: Omit<Ablesung, 'verlauf'>[];
}

export interface Foto {
  id: string;
  name: string;
  blob: Blob;
  erstellt: string;
}
