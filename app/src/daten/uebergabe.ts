// „Ans Büro übergeben“: eine Excel-Datei im Aufbau der Masterliste und die Fotos als einzelne JPG-Dateien.
import type { Ablesepaket, Ablesung, Zaehler } from '../kern/typen';
import { fotoName } from '../kern/namen';
import { ladeFoto, type Einstellungen } from './speicher';

const PRUEFTEXT: Record<string, string> = {
  ok: 'ok',
  auffaellig: 'auffällig',
  'nicht pruefbar': 'nicht prüfbar',
  'vorjahr null': 'Vorjahr 0',
};

/**
 * Dateinamen der Fotos einer Ablesung, je Platz: [Foto], [Foto alter Zähler, Foto neuer Zähler]
 * oder bei zwei Zählwerken [Foto 1.8.0, Foto 2.8.0].
 */
export function fotoNamen(a: Ablesung, z: Zaehler | undefined): string[] {
  const basis = { referenz: a.referenz, datum: a.datum, marktlokation: z?.marktlokation, zeile: z?.zeile };
  if (a.neuerZaehler) {
    return [fotoName({ ...basis, zaehlernummer: a.neuerZaehler.nummer || null, marktlokation: a.neuerZaehler.marktlokation })];
  }
  if (a.wechsel) {
    return [
      fotoName({ ...basis, zaehlernummer: a.wechsel.altNummer || z?.zaehlernummer || null, datum: a.wechsel.ausbaudatum }),
      fotoName({ ...basis, zaehlernummer: a.wechsel.neueNummer || null }),
    ];
  }
  const zw = z?.zaehlwerke ?? [''];
  if (zw.length > 1 && a.status === 'abgelesen') {
    return zw.map((w) => fotoName({ ...basis, zaehlernummer: z?.zaehlernummer ?? null, zaehlwerk: w }));
  }
  return [fotoName({ ...basis, zaehlernummer: z?.zaehlernummer ?? null })];
}

/** Wie viele Fotos eine Ablesung haben soll. */
export function fotoPlaetze(a: Ablesung, z: Zaehler | undefined): number {
  if (a.status !== 'abgelesen') return 0;
  if (a.wechsel) return 2;
  if (!a.neuerZaehler && (z?.zaehlwerke.length ?? 1) > 1) return z!.zaehlwerke.length;
  return 1;
}

function zeitstempel(): string {
  const d = new Date();
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}`;
}

const MASTER_STANDARD = [
  'WI', 'Objekt', 'Techniker', 'Zähler Art', 'Straße/\nVerbrauchsstelle', 'Art der Versorgung',
  'Aktuelles Vertragskonto Versorger', 'Verbraucher Angabe', 'Hinweis', 'Zähler', 'alter Zähler \n// \nWechsel 2026',
  'Marktlokation', 'Zählerstand \n31.12.25', 'Verbrauch 2025\nZW =\nZählerwechsel', 'Zählerstand \n31.12.2026',
  'Datum \nder\n Ablesung 2026', 'Notiz',
];

const NEUE_SPALTEN = [
  'Referenz', 'Ablesestatus', 'Stichtag', 'Verbrauch', 'Einheit', 'erwarteter Verbrauch', 'Abweichung in %',
  'Prüfstatus', 'Überlauf', 'Zählerwechsel', 'alte Zählernummer', 'Endstand alt', 'Ausbaudatum',
  'neue Zählernummer', 'Anfangsstand neu', 'Einbaudatum', 'Foto 1', 'Foto 2', 'Bemerkung', 'abgelesen von',
];

const zahlText = (x: number | null | undefined) => (x == null ? '' : String(x).replace('.', ','));

/** Mehrere Zählwerke wie in der Masterdatei als Text untereinander, sonst die Zahl. */
function werteZelle(werte: (number | null | undefined)[]): number | string | null {
  if (werte.length <= 1) return werte[0] ?? null;
  if (werte.every((w) => w == null)) return null;
  return werte.map(zahlText).join('\n-------\n');
}

function alsDatum(d: string | undefined): Date | null {
  if (!d) return null;
  const [j, m, t] = d.split('-').map(Number);
  return new Date(Date.UTC(j, m - 1, t));
}

/**
 * Ergebnis-Excel im Aufbau der Masterdatei: gleiche Spalten, gleiche Reihenfolge,
 * jeder Zähler in derselben Zeile wie in der Masterdatei. Dahinter die neuen Spalten.
 */
async function excelErstellen(paket: Ablesepaket, e: Einstellungen, ablesungen: Ablesung[], namen: Map<string, (string | null)[]>): Promise<Uint8Array> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Tabelle1');
  const master = paket.masterSpalten?.length ? paket.masterSpalten : MASTER_STANDARD;
  const kopf = ws.addRow([...master, ...NEUE_SPALTEN]);
  kopf.font = { bold: true };
  kopf.alignment = { wrapText: true, vertical: 'top' };
  const oNachRef = new Map(paket.objekte.map((o) => [o.referenz, o]));
  const aNachZaehler = new Map(ablesungen.map((a) => [a.zaehlerId, a]));
  const stichtag = alsDatum(paket.stichtag);
  const n = master.length;
  // Spalten, die immer Text bleiben: WI, Objekt, Zähler, alter Zähler, Marktlokation, Referenz, alte/neue Nummer
  const textSpalten = [1, 2, 10, 11, 12, n + 1, n + 11, n + 14];
  const datumSpalten = [16, n + 3, n + 13, n + 16];

  function neueWerte(a: Ablesung | undefined, einheit: string, plaetze: number): unknown[] {
    if (!a) return [null, 'offen', stichtag, ...Array(NEUE_SPALTEN.length - 3).fill(null)];
    const f = namen.get(a.id) ?? [];
    const p = a.pruefung;
    const mehr = p.length > 1;
    const status = a.status === 'kein-zugang' ? `kein Zugang${a.grund ? ': ' + a.grund : ''}` : a.neuerZaehler ? 'abgelesen, fehlte in der Liste' : 'abgelesen';
    const pruefText = p.map((x) => (x.status === 'auffaellig' ? (a.bestaetigt ? 'auffällig, bestätigt' : 'auffällig') : PRUEFTEXT[x.status]));
    return [
      null, // Referenz wird unten gesetzt
      status,
      stichtag,
      a.status === 'abgelesen' ? werteZelle(p.map((x) => x.verbrauch)) : null,
      einheit,
      werteZelle(p.map((x) => (x.erwartet != null ? Math.round(x.erwartet) : null))),
      werteZelle(p.map((x) => (x.abweichung != null ? Math.round(x.abweichung * 1000) / 10 : null))),
      a.status === 'abgelesen' ? (mehr ? pruefText.join('\n') : (pruefText[0] ?? 'nicht prüfbar')) : '',
      a.ueberlauf.some((u) => u > 0)
        ? `ja${a.stellenAngenommen ? `, ${a.stellenAngenommen} Stellen angenommen` : ''}`
        : '',
      a.wechsel ? 'ja' : '',
      a.wechsel?.altNummer ?? '',
      a.wechsel ? (a.wechsel.endstandAlt ?? 'Endstand fehlt') : null,
      alsDatum(a.wechsel?.ausbaudatum),
      a.wechsel?.neueNummer ?? '',
      a.wechsel?.anfangNeu ?? null,
      alsDatum(a.wechsel?.einbaudatum),
      f[0] ?? (plaetze >= 1 ? 'Foto fehlt' : ''),
      f[1] ?? (plaetze >= 2 ? 'Foto fehlt' : ''),
      a.bemerkung ?? '',
      `${a.ableser} (Gerät ${a.geraet})`,
    ];
  }

  function zeileFormatieren(row: import('exceljs').Row) {
    for (const c of textSpalten) {
      const cell = row.getCell(c);
      if (cell.value != null && typeof cell.value !== 'string') cell.value = String(cell.value);
      cell.numFmt = '@';
    }
    for (const c of datumSpalten) row.getCell(c).numFmt = 'dd.mm.yyyy';
    row.alignment = { wrapText: true, vertical: 'top' };
  }

  for (const z of [...paket.zaehler].sort((x, y) => x.zeile - y.zeile)) {
    const o = oNachRef.get(z.referenz);
    const a = aNachZaehler.get(z.id);
    const abgelesen = a?.status === 'abgelesen';
    const werte: unknown[] = [
      o?.wi ?? z.referenz.slice(0, 3),
      o?.objekt ?? '',
      o?.ableser.join(' // ') ?? '',
      z.zaehlerart,
      o?.adresse ?? '',
      z.medium,
      '', // Vertragskonto: nicht in der bereinigten Liste
      z.verbraucher,
      z.hinweis ?? '',
      z.nummerText,
      z.wechselText ?? '',
      z.marktlokation ?? '',
      werteZelle(z.letzterStand),
      werteZelle(z.vorjahr),
      abgelesen ? werteZelle(a!.werte) : null,
      abgelesen ? alsDatum(a!.datum) : null,
      z.notiz ?? '',
    ];
    while (werte.length < n) werte.push(null);
    const neu = neueWerte(a, z.einheit, a ? fotoPlaetze(a, z) : 0);
    neu[0] = z.referenz;
    // gleiche Zeilennummer wie in der Masterdatei
    const row = ws.getRow(z.zeile);
    row.values = [...werte.slice(0, n), ...neu] as never;
    zeileFormatieren(row);
  }

  // Zähler, die in der Liste fehlten: unten anhängen
  let naechste = Math.max(1, ...paket.zaehler.map((z) => z.zeile)) + 1;
  for (const a of ablesungen.filter((x) => x.neuerZaehler)) {
    const o = oNachRef.get(a.referenz);
    const nz = a.neuerZaehler!;
    const werte: unknown[] = [
      o?.wi ?? a.referenz.slice(0, 3), o?.objekt ?? '', a.ableser, '', o?.adresse ?? '', nz.medium, '',
      'Zähler fehlte in der Liste', '', nz.nummer, '', nz.marktlokation ?? '', null, null, a.werte[0] ?? null,
      alsDatum(a.datum), a.bemerkung ?? '',
    ];
    while (werte.length < n) werte.push(null);
    const neu = neueWerte(a, '', fotoPlaetze(a, undefined));
    neu[0] = a.referenz;
    const row = ws.getRow(naechste++);
    row.values = [...werte.slice(0, n), ...neu] as never;
    zeileFormatieren(row);
  }

  const breiten = [6, 7, 10, 14, 28, 12, 14, 24, 30, 18, 18, 14, 12, 12, 12, 12, 24];
  ws.columns.forEach((c, i) => (c.width = breiten[i] ?? 16));
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: n + NEUE_SPALTEN.length } };
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

export interface Uebergabe {
  excel: File;
  fotos: File[];
  /** Größe aller Dateien zusammen in Byte */
  groesse: number;
}

/** Ablesungen, die seit der letzten Übergabe neu sind oder geändert wurden. */
export const istNeu = (a: Ablesung) => !a.uebergeben || a.uebergeben < a.geaendert;

/**
 * Erstellt die Dateien für das Büro. Die Excel-Datei enthält immer alle Ablesungen dieses Geräts.
 * Fotos kommen nur von den neuen Ablesungen mit, mit `alleFotos` von allen.
 */
export async function uebergabeErstellen(
  paket: Ablesepaket,
  e: Einstellungen,
  ablesungen: Ablesung[],
  alleFotos = false,
): Promise<Uebergabe> {
  const zNachId = new Map(paket.zaehler.map((z) => [z.id, z]));
  const fotos: File[] = [];
  const vergeben = new Set<string>();
  /** Dateinamen je Ablesung, je Platz (null = kein Foto auf diesem Platz) */
  const namen = new Map<string, (string | null)[]>();
  // Feste Reihenfolge, damit ein Foto bei jeder Übergabe denselben Namen bekommt
  const sortiert = [...ablesungen].sort((a, b) => (a.erstellt < b.erstellt ? -1 : a.erstellt > b.erstellt ? 1 : a.id < b.id ? -1 : 1));
  for (const a of sortiert) {
    const soll = fotoNamen(a, zNachId.get(a.zaehlerId));
    const mitgeben = alleFotos || istNeu(a);
    const liste: (string | null)[] = [];
    for (let i = 0; i < a.fotos.length; i++) {
      liste[i] = null;
      if (!a.fotos[i]) continue;
      const foto = mitgeben ? await ladeFoto(a.fotos[i]) : undefined;
      if (mitgeben && !foto) continue;
      const basis = soll[i] ?? soll[soll.length - 1];
      let name = basis;
      for (let k = 2; vergeben.has(name); k++) name = basis.replace(/\.jpg$/, `_${k}.jpg`);
      vergeben.add(name);
      liste[i] = name;
      if (foto) fotos.push(new File([foto.blob], name, { type: 'image/jpeg' }));
    }
    namen.set(a.id, liste);
  }
  const stempel = `${e.ableser ?? 'ohne-Name'}_${zeitstempel()}`;
  const daten = await excelErstellen(paket, e, ablesungen, namen);
  const excel = new File([daten as Uint8Array<ArrayBuffer>], `Zaehlerablesung_${stempel}.xlsx`, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  return { excel, fotos, groesse: fotos.reduce((s, f) => s + f.size, excel.size) };
}

/** Dateien in Pakete zu höchstens `anzahl` Dateien teilen. */
export function inTeile<T>(liste: T[], anzahl: number): T[][] {
  const teile: T[][] = [];
  for (let i = 0; i < liste.length; i += anzahl) teile.push(liste.slice(i, i + anzahl));
  return teile;
}

/**
 * Teilen-Menü öffnen, ohne Teilen-Menü (Computer) herunterladen.
 * 'fehler': Das Teilen-Menü hat die Dateien nicht angenommen, z. B. weil es zu viele auf einmal sind.
 */
export async function dateienWeitergeben(dateien: File[]): Promise<'geteilt' | 'heruntergeladen' | 'abgebrochen' | 'fehler'> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare && nav.share && nav.canShare({ files: dateien })) {
    try {
      await nav.share({ files: dateien });
      return 'geteilt';
    } catch (err) {
      return (err as DOMException).name === 'AbortError' ? 'abgebrochen' : 'fehler';
    }
  }
  for (const datei of dateien) {
    const url = URL.createObjectURL(datei);
    const a = document.createElement('a');
    a.href = url;
    a.download = datei.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    await new Promise((r) => setTimeout(r, 400));
  }
  return 'heruntergeladen';
}
