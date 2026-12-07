import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Ablesepaket, Ablesung } from '../kern/typen';
import {
  alleAblesungen,
  dauerhaftAnfragen,
  ladeEinstellungen,
  ladeFoto,
  ladePaket,
  neueId,
  speichereAblesung,
  speichereEinstellungen,
  speichereFoto,
  type Einstellungen,
} from '../daten/speicher';
import { fotoVerkleinern } from '../daten/foto';
import { anlageHinweis, objektHinweis, objektstand, zustand } from '../kern/vollstaendigkeit';
import { AppKontext, zaehlerVon, type AppDaten, type Ansicht } from './kontext';
import { Dialog, FrageKontext, type Antwort, type Frage } from './bausteine';
import { Einrichtung, istIosBrowser } from './seiten/einrichtung';
import { Start, Objektliste } from './seiten/start';
import { ObjektSeite, FertigSeite } from './seiten/objekt';
import { Erfassung } from './seiten/erfassung';
import { WechselSeite } from './seiten/wechsel';
import { KeinZugangSeite, NeuerZaehlerSeite } from './seiten/sonderfaelle';
import { UebergabeSeite } from './seiten/uebergabe';
import { EinstellungenSeite } from './seiten/einstellungen';
import { MediumSymbol } from './symbole';

/** Referenz der Ansicht, wenn sie zu einem Objekt gehört. */
function refVon(a: Ansicht, d: { zaehler: AppDaten['zaehler'] }): string | undefined {
  if (a.art === 'objekt' || a.art === 'neu' || a.art === 'fertig') return a.ref;
  if (a.art === 'zaehler' || a.art === 'wechsel' || a.art === 'keinZugang') return d.zaehler.get(a.id)?.referenz;
  return undefined;
}

export function App() {
  const [paket, setPaket] = useState<Ablesepaket | undefined>();
  const [einst, setEinst] = useState<Einstellungen | undefined>();
  const [ablesungen, setAblesungen] = useState<Map<string, Ablesung>>(new Map());
  const [ansicht, setAnsicht] = useState<Ansicht>({ art: 'start' });
  const [geladen, setGeladen] = useState(false);
  const [frage, setFrage] = useState<{ f: Frage; ok: (a: Antwort) => void } | null>(null);
  const [meldungText, setMeldungText] = useState('');
  const fotoCache = useRef(new Map<string, string>());
  const startGeprueft = useRef(false);
  // Immer der neueste Stand, auch direkt nach dem Speichern (vor dem nächsten Zeichnen)
  const abRef = useRef(ablesungen);

  useEffect(() => {
    (async () => {
      dauerhaftAnfragen();
      const [p, e, a] = await Promise.all([ladePaket(), ladeEinstellungen(), alleAblesungen()]);
      setPaket(p);
      setEinst(e);
      abRef.current = new Map(a.map((x) => [x.zaehlerId, x]));
      setAblesungen(abRef.current);
      setGeladen(true);
    })();
  }, []);

  const fragen = useCallback((f: Frage) => new Promise<Antwort>((ok) => setFrage({ f, ok })), []);

  const meldung = useCallback((t: string) => {
    setMeldungText(t);
    window.setTimeout(() => setMeldungText((x) => (x === t ? '' : x)), 6000);
  }, []);

  const zaehler = useMemo(() => new Map((paket?.zaehler ?? []).map((z) => [z.id, z])), [paket]);
  const objekte = useMemo(() => new Map((paket?.objekte ?? []).map((o) => [o.referenz, o])), [paket]);

  // Beim Wechsel auf eine Seite nach oben scrollen und Überschrift ansagen
  useEffect(() => {
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>('main h1')?.focus();
  }, [ansicht]);

  if (!geladen) return <div class="laden">Die App wird geladen …</div>;
  if (!paket || !einst?.ableser || istIosBrowser()) {
    return (
      <Einrichtung
        paket={paket}
        einst={einst!}
        fertig={async (p, e) => {
          setPaket(p);
          setEinst(e);
          await speichereEinstellungen(e);
        }}
      />
    );
  }

  const naechsterOffener = (ref: string, ausser?: string) =>
    zaehlerVon(ref, zaehler).find((z) => z.id !== ausser && zustand(z, abRef.current.get(z.id)) === 'offen');

  const offeneListe = (ref: string) => {
    const s = objektstand(ref, [...zaehler.values()], abRef.current);
    return s.offen.map((z) => (
      <li key={z.id}>
        <MediumSymbol medium={z.medium} groesse={22} /> {z.medium}, {z.verbraucher}, Nr. …
        {(z.zaehlernummer ?? z.nummerText).slice(-4)}
        {z.hinweis ? `, ${z.hinweis}` : ''}
      </li>
    ));
  };

  /** Hinweis auf fehlende Zähler eines begonnenen Objekts. Liefert true, wenn weitergegangen werden darf. */
  const objektVerlassen = async (ref: string, ziel: Ansicht): Promise<boolean> => {
    const h = objektHinweis(ref, [...zaehler.values()], abRef.current);
    if (!h) return true;
    const fehlt = h.offen.length;
    const a = await fragen({
      titel: `Objekt ${ref} ist noch nicht vollständig.`,
      symbol: 'warnung',
      text: (
        <>
          <p>
            {fehlt} von {h.soll} {h.soll === 1 ? 'Zähler fehlt' : fehlt === 1 ? 'Zählern fehlt' : 'Zählern fehlen'}:
          </p>
          <ul class="fehlliste">{offeneListe(ref)}</ul>
        </>
      ),
      knoepfe: [
        { wert: 'jetzt', text: 'Jetzt ablesen', art: 'haupt' },
        { wert: 'kein', text: 'Kein Zugang' },
        { wert: 'spaeter', text: 'Später' },
      ],
    });
    if (a.wert === 'jetzt') setAnsicht({ art: 'zaehler', id: h.offen[0].id });
    else if (a.wert === 'kein') setAnsicht({ art: 'keinZugang', id: h.offen[0].id });
    else setAnsicht(ziel);
    return false;
  };

  const geheZu = async (ziel: Ansicht, ohnePruefung = false) => {
    const d = { zaehler };
    const von = refVon(ansicht, d);
    const nach = refVon(ziel, d);
    if (!ohnePruefung && von && von !== nach) {
      const weiter = await objektVerlassen(von, ziel);
      if (!weiter) return;
    }
    if (nach && nach !== von && einst) {
      const zuletzt = [nach, ...einst.zuletzt.filter((r) => r !== nach)].slice(0, 8);
      const e = { ...einst, zuletzt };
      setEinst(e);
      speichereEinstellungen(e);
    }
    setAnsicht(ziel);
  };

  const objektFertigPruefen = async (ref: string) => {
    const s = objektstand(ref, [...zaehler.values()], abRef.current);
    if (!s.fertig) {
      await objektVerlassen(ref, { art: 'objekt', ref });
      return;
    }
    const o = objekte.get(ref);
    if (o) {
      const anlage = anlageHinweis(o.gruppe, paket.objekte, [...zaehler.values()], abRef.current);
      if (anlage && anlage.referenz !== ref) {
        const a = await fragen({
          titel: `In WI ${anlage.referenz} fehlt noch ein Zähler der ganzen Anlage.`,
          symbol: 'warnung',
          text: (
            <>
              <p>Alle Häuser sind fertig. Diese Zähler gehören zur ganzen Anlage ({objekte.get(anlage.referenz)?.adresse}):</p>
              <ul class="fehlliste">{offeneListe(anlage.referenz)}</ul>
            </>
          ),
          knoepfe: [
            { wert: 'jetzt', text: 'Jetzt ablesen', art: 'haupt' },
            { wert: 'spaeter', text: 'Später' },
          ],
        });
        if (a.wert === 'jetzt') {
          setAnsicht({ art: 'zaehler', id: anlage.offen[0].id });
          return;
        }
      }
    }
    setAnsicht({ art: 'fertig', ref });
  };

  const daten: AppDaten = {
    paket,
    einst: einst!,
    ablesungen,
    zaehler,
    objekte,
    geheZu,
    meldung,
    naechsterOffener,
    objektFertigPruefen,
    async speichern(a) {
      await speichereAblesung(a);
      abRef.current = new Map(abRef.current).set(a.zaehlerId, a);
      setAblesungen(abRef.current);
    },
    async setzeEinst(e) {
      setEinst(e);
      await speichereEinstellungen(e);
    },
    async fotoSpeichern(datei) {
      const blob = await fotoVerkleinern(datei);
      const id = neueId();
      await speichereFoto({ id, name: '', blob, erstellt: new Date().toISOString() });
      const url = URL.createObjectURL(blob);
      fotoCache.current.set(id, url);
      return { id, url };
    },
    async fotoUrl(id) {
      if (fotoCache.current.has(id)) return fotoCache.current.get(id);
      const f = await ladeFoto(id);
      if (!f) return undefined;
      const url = URL.createObjectURL(f.blob);
      fotoCache.current.set(id, url);
      return url;
    },
  };

  // Beim Öffnen der App: angefangene, unvollständige Objekte melden
  if (!startGeprueft.current) {
    startGeprueft.current = true;
    const offen = einst!.zuletzt.find((r) => objektHinweis(r, [...zaehler.values()], abRef.current));
    if (offen) window.setTimeout(() => objektVerlassen(offen, { art: 'start' }), 300);
  }

  return (
    <AppKontext.Provider value={daten}>
      <FrageKontext.Provider value={fragen}>
        <main>
          {ansicht.art === 'start' && <Start />}
          {ansicht.art === 'liste' && <Objektliste />}
          {ansicht.art === 'objekt' && <ObjektSeite key={ansicht.ref} refNr={ansicht.ref} />}
          {ansicht.art === 'zaehler' && <Erfassung key={ansicht.id} id={ansicht.id} />}
          {ansicht.art === 'wechsel' && <WechselSeite key={ansicht.id} id={ansicht.id} standNeu={ansicht.standNeu} />}
          {ansicht.art === 'keinZugang' && <KeinZugangSeite key={ansicht.id} id={ansicht.id} />}
          {ansicht.art === 'neu' && <NeuerZaehlerSeite refNr={ansicht.ref} />}
          {ansicht.art === 'fertig' && <FertigSeite refNr={ansicht.ref} />}
          {ansicht.art === 'uebergabe' && <UebergabeSeite />}
          {ansicht.art === 'einstellungen' && <EinstellungenSeite />}
        </main>
        <div class={`meldung ${meldungText ? 'sichtbar' : ''}`} role="status" aria-live="polite">
          {meldungText}
        </div>
        {frage && (
          <Dialog
            frage={frage.f}
            antworten={(a) => {
              const ok = frage.ok;
              setFrage(null);
              ok(a);
            }}
          />
        )}
      </FrageKontext.Provider>
    </AppKontext.Provider>
  );
}
