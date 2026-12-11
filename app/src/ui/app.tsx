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
import { lichtAus, lichtIstAn } from '../daten/licht';
import { einheitHinweis, einheitstand, wiVon, zustand } from '../kern/vollstaendigkeit';
import { einheitenAus, uveText, zaehlerDerEinheit } from '../kern/einheiten';
import { AppKontext, type AppDaten, type Ansicht } from './kontext';
import { Dialog, FrageKontext, type Antwort, type Frage } from './bausteine';
import { Einrichtung, istIosBrowser } from './seiten/einrichtung';
import { Start, Einheitenliste } from './seiten/start';
import { EinheitSeite, FertigSeite } from './seiten/einheit';
import { Erfassung } from './seiten/erfassung';
import { WechselSeite } from './seiten/wechsel';
import { KeinZugangSeite, NeuerZaehlerSeite } from './seiten/sonderfaelle';
import { UebergabeSeite } from './seiten/uebergabe';
import { EinstellungenSeite } from './seiten/einstellungen';
import { MediumSymbol } from './symbole';

/** WI der Ansicht, wenn sie zu einer Wirtschaftseinheit gehört. */
function wiDerAnsicht(a: Ansicht, d: { zaehler: AppDaten['zaehler'] }): string | undefined {
  if (a.art === 'einheit' || a.art === 'neu' || a.art === 'fertig') return a.wi;
  if (a.art === 'zaehler' || a.art === 'wechsel' || a.art === 'keinZugang') {
    const ref = d.zaehler.get(a.id)?.referenz;
    return ref ? wiVon(ref) : undefined;
  }
  return undefined;
}

/** Früher wurden Referenzen gemerkt, jetzt WI: '011.02' → '011', ohne Doppelte. */
function zuletztAlsWi(liste: string[]): string[] {
  return [...new Set(liste.map(wiVon))];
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
  const einheiten = useMemo(() => einheitenAus(paket?.objekte ?? []), [paket]);

  // Beim Wechsel auf eine Seite nach oben scrollen und Überschrift ansagen
  useEffect(() => {
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>('main h1')?.focus();
    // Taschenlampe nur beim Ablesen (Zähler und Zählerliste der WI), sonst ausschalten
    const beimAblesen = ['zaehler', 'wechsel', 'keinZugang', 'einheit', 'neu'].includes(ansicht.art);
    if (!beimAblesen && lichtIstAn()) lichtAus();
  }, [ansicht]);

  // App im Hintergrund: Licht aus
  useEffect(() => {
    const h = () => document.visibilityState === 'hidden' && lichtIstAn() && lichtAus();
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  }, []);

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

  const naechsterOffener = (wi: string, nach?: string) => {
    const liste = zaehlerDerEinheit(wi, zaehler.values());
    const ab = Math.max(0, liste.findIndex((z) => z.id === nach) + 1);
    const reihe = [...liste.slice(ab), ...liste.slice(0, ab)];
    return reihe.find((z) => z.id !== nach && zustand(z, abRef.current.get(z.id)) === 'offen');
  };

  const offeneListe = (wi: string) => {
    const s = einheitstand(wi, [...zaehler.values()], abRef.current);
    return zaehlerDerEinheit(wi, s.offen).map((z) => {
      const o = objekte.get(z.referenz);
      return (
        <li key={z.id}>
          <MediumSymbol medium={z.medium} groesse={22} /> {z.verbraucher}, Nr. …{(z.zaehlernummer ?? z.nummerText).slice(-4)}
          <br />
          <span class="fehlliste-lage">
            {uveText(o)}, {z.verbrauchsstelle ?? o?.adresse}
            {z.hinweis ? `, ${z.hinweis}` : ''}
          </span>
        </li>
      );
    });
  };

  /** Hinweis auf fehlende Zähler einer begonnenen WI. Liefert true, wenn weitergegangen werden darf. */
  const einheitVerlassen = async (wi: string, ziel: Ansicht): Promise<boolean> => {
    const h = einheitHinweis(wi, [...zaehler.values()], abRef.current);
    if (!h) return true;
    const fehlt = h.offen.length;
    const a = await fragen({
      titel: `WI ${wi} ist noch nicht vollständig.`,
      symbol: 'warnung',
      text: (
        <>
          <p>
            {fehlt} von {h.soll} {h.soll === 1 ? 'Zähler fehlt' : fehlt === 1 ? 'Zählern fehlt' : 'Zählern fehlen'}:
          </p>
          <ul class="fehlliste">{offeneListe(wi)}</ul>
        </>
      ),
      knoepfe: [
        { wert: 'jetzt', text: 'Jetzt ablesen', art: 'haupt' },
        { wert: 'kein', text: 'Kein Zugang' },
        { wert: 'spaeter', text: 'Später' },
      ],
    });
    const erster = zaehlerDerEinheit(wi, h.offen)[0];
    if (a.wert === 'jetzt') setAnsicht({ art: 'zaehler', id: erster.id });
    else if (a.wert === 'kein') setAnsicht({ art: 'keinZugang', id: erster.id });
    else setAnsicht(ziel);
    return false;
  };

  const geheZu = async (ziel: Ansicht, ohnePruefung = false) => {
    const d = { zaehler };
    const von = wiDerAnsicht(ansicht, d);
    const nach = wiDerAnsicht(ziel, d);
    if (!ohnePruefung && von && von !== nach) {
      const weiter = await einheitVerlassen(von, ziel);
      if (!weiter) return;
    }
    if (nach && nach !== von && einst) {
      const zuletzt = [nach, ...zuletztAlsWi(einst.zuletzt).filter((r) => r !== nach)].slice(0, 8);
      const e = { ...einst, zuletzt };
      setEinst(e);
      speichereEinstellungen(e);
    }
    setAnsicht(ziel);
  };

  const einheitFertigPruefen = async (wi: string) => {
    const s = einheitstand(wi, [...zaehler.values()], abRef.current);
    if (!s.fertig) {
      await einheitVerlassen(wi, { art: 'einheit', wi });
      return;
    }
    setAnsicht({ art: 'fertig', wi });
  };

  const daten: AppDaten = {
    paket,
    einst: einst!,
    ablesungen,
    zaehler,
    objekte,
    einheiten,
    geheZu,
    meldung,
    naechsterOffener,
    einheitFertigPruefen,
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

  // Beim Öffnen der App: angefangene, unvollständige Wirtschaftseinheiten melden
  if (!startGeprueft.current) {
    startGeprueft.current = true;
    const offen = zuletztAlsWi(einst!.zuletzt).find((wi) => einheitHinweis(wi, [...zaehler.values()], abRef.current));
    if (offen) window.setTimeout(() => einheitVerlassen(offen, { art: 'start' }), 300);
  }

  return (
    <AppKontext.Provider value={daten}>
      <FrageKontext.Provider value={fragen}>
        <main>
          {ansicht.art === 'start' && <Start />}
          {ansicht.art === 'liste' && <Einheitenliste />}
          {ansicht.art === 'einheit' && <EinheitSeite key={ansicht.wi} wi={ansicht.wi} />}
          {ansicht.art === 'zaehler' && <Erfassung key={ansicht.id} id={ansicht.id} />}
          {ansicht.art === 'wechsel' && <WechselSeite key={ansicht.id} id={ansicht.id} standNeu={ansicht.standNeu} />}
          {ansicht.art === 'keinZugang' && <KeinZugangSeite key={ansicht.id} id={ansicht.id} />}
          {ansicht.art === 'neu' && <NeuerZaehlerSeite wi={ansicht.wi} />}
          {ansicht.art === 'fertig' && <FertigSeite wi={ansicht.wi} />}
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
