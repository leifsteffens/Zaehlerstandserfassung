// Datenschicht: alles bleibt im IndexedDB des Geräts.
// Die Oberfläche spricht nur mit diesen Funktionen. Eine spätere Synchronisierung
// mit einem Server im Firmennetz kann hier ansetzen, ohne die Oberfläche zu ändern.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Ablesepaket, Ablesung, Foto } from '../kern/typen';

export interface Einstellungen {
  geraet: string; // zufällige Kennung dieses Geräts
  ableser?: string; // Kürzel
  nurMeine: boolean;
  zuletzt: string[]; // Referenzen, zuletzt benutzt zuerst
  stellen: Record<string, number>; // vom Ableser angegebene Stellenzahl je Zähler
  letzteUebergabe?: string;
}

interface Schema extends DBSchema {
  meta: { key: string; value: unknown };
  ablesungen: { key: string; value: Ablesung; indexes: { zaehlerId: string } };
  fotos: { key: string; value: Foto };
}

let dbVersprechen: Promise<IDBPDatabase<Schema>> | null = null;

function db() {
  dbVersprechen ??= openDB<Schema>('zaehlerablesung', 1, {
    upgrade(d) {
      d.createObjectStore('meta');
      const a = d.createObjectStore('ablesungen', { keyPath: 'id' });
      a.createIndex('zaehlerId', 'zaehlerId');
      d.createObjectStore('fotos', { keyPath: 'id' });
    },
  });
  return dbVersprechen;
}

export function neueId(): string {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export async function ladeEinstellungen(): Promise<Einstellungen> {
  const e = (await (await db()).get('meta', 'einstellungen')) as Einstellungen | undefined;
  if (e) return { ...e, stellen: e.stellen ?? {}, zuletzt: e.zuletzt ?? [], nurMeine: e.nurMeine ?? true };
  const neu: Einstellungen = { geraet: neueId().slice(0, 8), nurMeine: true, zuletzt: [], stellen: {} };
  await speichereEinstellungen(neu);
  return neu;
}

export async function speichereEinstellungen(e: Einstellungen): Promise<void> {
  await (await db()).put('meta', e, 'einstellungen');
}

export async function ladePaket(): Promise<Ablesepaket | undefined> {
  return (await (await db()).get('meta', 'paket')) as Ablesepaket | undefined;
}

export async function speicherePaket(p: Ablesepaket): Promise<void> {
  await (await db()).put('meta', p, 'paket');
}

export async function alleAblesungen(): Promise<Ablesung[]> {
  return (await db()).getAll('ablesungen');
}

export async function speichereAblesung(a: Ablesung): Promise<void> {
  await (await db()).put('ablesungen', a);
}

export async function speichereFoto(f: Foto): Promise<void> {
  await (await db()).put('fotos', f);
}

export async function ladeFoto(id: string): Promise<Foto | undefined> {
  return (await db()).get('fotos', id);
}

/** Bittet den Browser, die Daten nicht automatisch zu löschen. */
export async function dauerhaftAnfragen(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

/** Prüft das Format einer geladenen Paketdatei. */
export function pruefePaket(x: unknown): Ablesepaket {
  const p = x as Ablesepaket;
  if (!p || p.format !== 'zaehlerpaket' || !Array.isArray(p.zaehler) || !Array.isArray(p.objekte)) {
    throw new Error('Diese Datei ist keine Zählerliste für die App. Bitte nehmen Sie die Datei aus dem Büro.');
  }
  return p;
}
