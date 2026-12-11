// Wiederverwendbare Bausteine: Ziffernblock, Dialog, Foto-Knöpfe, Zählerkopf.
import { createContext } from 'preact';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import type { Objekt, Zaehler } from '../kern/typen';
import { uveText } from '../kern/einheiten';
import { useApp } from './kontext';
import { nummerTeilen } from '../kern/namen';
import { deutsch } from '../kern/datum';
import { Bild, Info, Kamera, Lampe, MediumSymbol, Ort, Warnung } from './symbole';
import { lichtAn, lichtAus, lichtBeobachten, lichtIstAn } from '../daten/licht';

// ---------- Zahlen ----------

export function standText(x: number | null | undefined): string {
  if (x == null) return '–';
  return String(x).replace('.', ',');
}

export function mengeText(x: number | null | undefined, einheit = ''): string {
  if (x == null) return '–';
  const t = x.toLocaleString('de-DE', { maximumFractionDigits: 2 });
  return einheit && einheit !== '?' ? `${t} ${einheit}` : t;
}

/** Eingabetext des Ziffernblocks in eine Zahl umwandeln. */
export function eingabeZahl(s: string): number | null {
  if (!s) return null;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

// ---------- Ziffernblock ----------

/** Höchstens so viele Ziffern nach dem Komma */
export const NACHKOMMA_MAX = 3;

/** Hinweis unter dem Eingabefeld: Nachkommastellen gehen bei jedem Zähler. */
export function kommaHinweis(nachkomma: boolean): string {
  return nachkomma ? 'Bitte mit Nachkommastellen ablesen.' : 'Nachkommastellen können Sie nach dem Komma eingeben.';
}

export function Ziffernblock({ wert, setze }: { wert: string; setze: (s: string) => void }) {
  const taste = (t: string) => {
    if (t === 'weg') return setze(wert.slice(0, -1));
    if (t === ',') {
      if (wert.includes(',')) return;
      return setze((wert || '0') + ',');
    }
    if (wert.replace(',', '').length >= 12) return;
    const nachKomma = wert.includes(',') ? wert.split(',')[1].length : -1;
    if (nachKomma >= NACHKOMMA_MAX) return;
    setze(wert === '0' ? t : wert + t);
  };
  const tasten = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'weg'];
  return (
    <div class="ziffernblock" role="group" aria-label="Ziffernblock">
      {tasten.map((t) => (
        <button
          type="button"
          key={t}
          class={`taste ${t.length > 1 ? 'taste-klein' : ''}`}
          onClick={() => taste(t)}
          aria-label={t === 'weg' ? 'Letzte Ziffer löschen' : t === ',' ? 'Komma' : t}
        >
          {t === 'weg' ? '⌫' : t}
        </button>
      ))}
    </div>
  );
}

/** Große Anzeige eines eingegebenen Stands; antippen macht sie aktiv (bei zwei Zählwerken). */
export function Standfeld(p: { titel: string; wert: string; aktiv: boolean; onClick?: () => void; hinweis?: string }) {
  return (
    <button
      type="button"
      class={`standfeld ${p.aktiv ? 'aktiv' : ''}`}
      onClick={p.onClick}
      aria-pressed={p.aktiv}
      aria-label={`${p.titel}: ${p.wert || 'noch leer'}`}
    >
      <span class="standfeld-titel">{p.titel}</span>
      <span class="standfeld-wert" aria-hidden="true">
        {p.wert || <span class="platzhalter">_ _ _ _</span>}
      </span>
      {p.hinweis && <span class="standfeld-hinweis">{p.hinweis}</span>}
    </button>
  );
}

// ---------- Dialog mit Antwort als Promise ----------

export interface Knopf {
  wert: string;
  text: string;
  art?: 'haupt' | 'neben' | 'warn';
  fuer?: string; // ID eines Datei-Eingabefelds: Knopf öffnet direkt Kamera bzw. Mediathek
}

export interface Frage {
  titel: string;
  text?: preact.ComponentChildren;
  symbol?: 'warnung' | 'info';
  knoepfe: Knopf[];
  bemerkung?: boolean; // freiwilliges Textfeld
}

export type Antwort = { wert: string; bemerkung?: string };
type Fragen = (f: Frage) => Promise<Antwort>;
export const FrageKontext = createContext<Fragen>(async () => ({ wert: '' }));
export const useFrage = () => useContext(FrageKontext);

export function Dialog({ frage, antworten }: { frage: Frage; antworten: (a: Antwort) => void }) {
  const titel = useRef<HTMLHeadingElement>(null);
  const [bemerkung, setBemerkung] = useState('');
  useEffect(() => titel.current?.focus(), [frage]);
  return (
    <div class="dialog-hintergrund">
      <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dialog-titel">
        <h2 id="dialog-titel" ref={titel} tabIndex={-1} class="dialog-titel">
          {frage.symbol === 'warnung' && <Warnung groesse={36} />}
          {frage.symbol === 'info' && <Info groesse={36} />}
          <span>{frage.titel}</span>
        </h2>
        {frage.text && <div class="dialog-text">{frage.text}</div>}
        {frage.bemerkung && (
          <label class="feld">
            <span>Bemerkung (freiwillig)</span>
            <textarea rows={2} value={bemerkung} onInput={(e) => setBemerkung((e.target as HTMLTextAreaElement).value)} />
          </label>
        )}
        <div class="dialog-knoepfe">
          {frage.knoepfe.map((k) =>
            k.fuer ? (
              <label
                key={k.wert}
                for={k.fuer}
                class={`knopf ${k.art ?? 'neben'}`}
                // erst nach dem Öffnen der Kamera schließen, sonst verschwindet das Feld vorher
                onClick={() => window.setTimeout(() => antworten({ wert: k.wert, bemerkung }), 0)}
              >
                {k.text}
              </label>
            ) : (
              <button type="button" key={k.wert} class={`knopf ${k.art ?? 'neben'}`} onClick={() => antworten({ wert: k.wert, bemerkung })}>
                {k.text}
              </button>
            ),
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- Foto ----------

export function FotoKnoepfe(p: {
  vorschau?: string;
  beiDatei: (f: File) => void;
  titel?: string;
  /** Überschrift über den Knöpfen, z. B. „Foto 1.8.0 (Bezug)“, wenn es mehrere Fotos gibt */
  ueberschrift?: string;
  kameraId?: string;
  mediathekId?: string;
}) {
  const kamera = useRef<HTMLInputElement>(null);
  const mediathek = useRef<HTMLInputElement>(null);
  const gewaehlt = (e: Event) => {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    if (f) p.beiDatei(f);
    input.value = '';
  };
  return (
    <div class="foto-bereich">
      {p.ueberschrift && <p class="foto-titel">{p.ueberschrift}</p>}
      {p.vorschau && (
        <div class="foto-vorschau">
          <img src={p.vorschau} alt={`${p.ueberschrift ?? p.titel ?? 'Foto'} ist aufgenommen`} />
          <span class="foto-ok">Foto ist da</span>
        </div>
      )}
      <div class="foto-knoepfe">
        <button type="button" class={`knopf ${p.vorschau ? 'neben' : 'haupt'}`} onClick={() => kamera.current?.click()}>
          <Kamera /> {p.vorschau ? 'Neues Foto' : (p.titel ?? 'Foto aufnehmen')}
        </button>
        <button type="button" class="knopf neben" onClick={() => mediathek.current?.click()}>
          <Bild /> Aus Mediathek
        </button>
      </div>
      <input ref={kamera} id={p.kameraId} type="file" accept="image/*" capture="environment" hidden onChange={gewaehlt} data-test="kamera" />
      <input ref={mediathek} id={p.mediathekId} type="file" accept="image/*" hidden onChange={gewaehlt} data-test="mediathek" />
    </div>
  );
}

// ---------- Taschenlampe ----------

const istIpad = () => /iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Knopf „Licht“: schaltet die Taschenlampe ein, wo das Gerät es erlaubt, sonst kurze Anleitung. */
export function LichtKnopf() {
  const fragen = useFrage();
  const [an, setAn] = useState(lichtIstAn());
  const [laeuft, setLaeuft] = useState(false);
  useEffect(() => lichtBeobachten(() => setAn(lichtIstAn())), []);

  async function druecken() {
    if (an) return lichtAus();
    setLaeuft(true);
    const r = await lichtAn();
    setLaeuft(false);
    if (r === 'an') return;
    const ipad = istIpad();
    await fragen({
      titel: r === 'verweigert' ? 'Die App darf die Kamera nicht benutzen.' : 'Bitte schalten Sie die Taschenlampe am Gerät ein.',
      symbol: 'info',
      text: (
        <>
          {r === 'verweigert' && <p>Das Licht gehört zur Kamera. Ohne Kamera kann die App es nicht einschalten.</p>}
          {r === 'geht-nicht' && <p>Das {ipad ? 'iPad' : 'iPhone'} erlaubt der App nicht, das Licht selbst einzuschalten.</p>}
          {r === 'fehler' && <p>Das Licht ließ sich gerade nicht einschalten.</p>}
          <p>
            <strong>So geht es:</strong> Wischen Sie von der oberen rechten Ecke nach unten und tippen Sie auf das Taschenlampen-Symbol.{' '}
            {ipad ? 'Eine Taschenlampe haben nur iPads mit Blitzlicht (iPad Pro).' : 'Bei iPhones mit Home-Taste wischen Sie von unten nach oben.'}
          </p>
          <p>Zum Ausschalten tippen Sie dort noch einmal auf das Symbol.</p>
        </>
      ),
      knoepfe: [{ wert: 'ok', text: 'Verstanden', art: 'haupt' }],
    });
  }

  return (
    <button type="button" class={`licht-knopf ${an ? 'an' : ''}`} aria-pressed={an} onClick={druecken} disabled={laeuft}>
      <Lampe groesse={28} />
      <span>{an ? 'Licht aus' : 'Licht'}</span>
    </button>
  );
}

// ---------- Zählerkopf ----------

/** Wo der Zähler sitzt: UVE, Adresse und der Hinweis aus der Liste. */
export function Lage({ z, o, gross = false }: { z: Zaehler; o: Objekt | undefined; gross?: boolean }) {
  const adresse = z.verbrauchsstelle ?? o?.adresse;
  return (
    <span class={`lage ${gross ? 'lage-gross' : ''}`}>
      <Ort groesse={gross ? 28 : 22} />
      <span>
        <span class="lage-ort">
          <strong>{uveText(o)}</strong>
          {adresse ? ` · ${adresse}` : ''}
          {gross && o?.ort ? `, ${o.ort}` : ''}
        </span>
        {z.hinweis && <span class="lage-hinweis">{z.hinweis}</span>}
      </span>
    </span>
  );
}

export function Zaehlerkopf({ z, nummer }: { z: Zaehler; nummer?: string }) {
  const app = useApp();
  const nr = nummer ?? z.zaehlernummer;
  const teile = nr ? nummerTeilen(nr) : null;
  return (
    <section class="zaehlerkopf" aria-label="Zähler">
      <div class={`medium medium-${z.medium === 'Wärmemenge' || z.medium === 'Fernwärme' ? 'waerme' : z.medium.toLowerCase()}`}>
        <MediumSymbol medium={z.medium} groesse={30} />
        <span>
          {z.medium}
          {z.zaehlerart === 'Zwischenzähler' ? ' · Zwischenzähler' : ''}
        </span>
      </div>
      <p class="verbraucher">{z.verbraucher}</p>
      <p class="lage-kasten" aria-label="Wo sitzt der Zähler?">
        <Lage z={z} o={app.objekte.get(z.referenz)} gross />
      </p>
      {z.notiz && (
        <p class="hinweis">
          <Info groesse={24} /> <span>{z.notiz}</span>
        </p>
      )}
      <p class="nummer">
        <span class="nummer-titel">Zählernummer</span>
        {teile ? (
          <span class="nummer-wert" aria-label={nr ?? ''}>
            {teile.anfang}
            <strong class="nummer-ende">{teile.ende}</strong>
          </span>
        ) : (
          <span class="nummer-wert">{z.nummerText} (keine lesbare Nummer)</span>
        )}
      </p>
      <p class="letzter">
        Letzter Stand
        {z.zaehlwerke.map((zw, i) => (
          <span key={i}>
            {' '}
            {zw ? `${zw}: ` : ''}
            <strong>{standText(z.letzterStand[i])}</strong>
          </span>
        ))}{' '}
        {z.einheit !== '?' ? z.einheit : ''} am {deutsch(z.letztesDatum)}
      </p>
    </section>
  );
}

export function Kopfzeile({ titel, zurueck, rechts }: { titel: string; zurueck?: () => void; rechts?: preact.ComponentChildren }) {
  return (
    <header class="kopfzeile">
      {zurueck ? (
        <button type="button" class="kopf-zurueck" onClick={zurueck}>
          ‹ Zurück
        </button>
      ) : (
        <span />
      )}
      <span class="kopf-titel">{titel}</span>
      <span class="kopf-rechts">{rechts}</span>
    </header>
  );
}
