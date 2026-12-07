// Startseite: angefangene Objekte, die drei nächsten Objekte, Suche. Liste aller Objekte.
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Objekt } from '../../kern/typen';
import { objektstand } from '../../kern/vollstaendigkeit';
import { deutsch } from '../../kern/datum';
import { entfernung, entfernungText, letztePosition, standortBestimmen, type Position } from '../../daten/ort';
import { useApp } from '../kontext';
import { Haken, Liste, Lupe, Ort, Senden, Warnung, Zahnrad } from '../symbole';

function normal(s: string): string {
  return s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/straße|strasse/g, 'str')
    .replace(/[^a-z0-9äöü]/g, '');
}

export function useObjekte() {
  const app = useApp();
  const { paket, einst } = app;
  const alle = paket.objekte;
  const meine = useMemo(() => alle.filter((o) => o.ableser.includes(einst.ableser ?? '')), [alle, einst.ableser]);
  const nurMeine = einst.nurMeine && meine.length > 0;
  return { liste: nurMeine ? meine : alle, nurMeine, hatMeine: meine.length > 0 };
}

function Umschalter() {
  const app = useApp();
  const { nurMeine, hatMeine } = useObjekte();
  if (!hatMeine) return null;
  return (
    <div class="umschalter" role="group" aria-label="Welche Objekte">
      <button type="button" aria-pressed={nurMeine} class={nurMeine ? 'an' : ''} onClick={() => app.setzeEinst({ ...app.einst, nurMeine: true })}>
        Meine Objekte
      </button>
      <button type="button" aria-pressed={!nurMeine} class={!nurMeine ? 'an' : ''} onClick={() => app.setzeEinst({ ...app.einst, nurMeine: false })}>
        Alle
      </button>
    </div>
  );
}

export function ObjektKnopf({ o, abstand }: { o: Objekt; abstand?: number }) {
  const app = useApp();
  const s = objektstand(o.referenz, [...app.zaehler.values()], app.ablesungen);
  const oeffnen = () => {
    const z = app.naechsterOffener(o.referenz);
    app.geheZu(z ? { art: 'zaehler', id: z.id } : { art: 'objekt', ref: o.referenz });
  };
  const fertig = s.fertig && s.begonnen;
  return (
    <button type="button" class={`objekt-knopf ${fertig ? 'fertig' : s.begonnen ? 'begonnen' : ''}`} onClick={oeffnen}>
      <span class="objekt-ref">{o.objekt ? o.referenz : `WI ${o.referenz}, ganze Anlage`}</span>
      <span class="objekt-adresse">
        {o.adresse}, {o.ort}
      </span>
      <span class="objekt-stand">
        {fertig ? <Haken groesse={22} /> : s.begonnen ? <Warnung groesse={22} /> : null}
        {s.abgelesen} von {s.soll} abgelesen
        {s.keinZugang ? `, ${s.keinZugang} kein Zugang` : ''}
        {abstand != null ? ` · ${entfernungText(abstand)}` : ''}
      </span>
    </button>
  );
}

export function Start() {
  const app = useApp();
  const { paket, einst } = app;
  const { liste } = useObjekte();
  const [pos, setPos] = useState<Position | null>(letztePosition());
  const [ortFehler, setOrtFehler] = useState('');
  const [suche, setSuche] = useState('');
  const [sucht, setSucht] = useState(false);

  const bestimmen = async () => {
    setSucht(true);
    setOrtFehler('');
    try {
      const p = await standortBestimmen();
      setPos(p);
      // Angefangenes Objekt mehr als 200 m entfernt?
      const offen = einst.zuletzt.find((r) => {
        const s = objektstand(r, [...app.zaehler.values()], app.ablesungen);
        return s.begonnen && !s.fertig;
      });
      const o = offen ? app.objekte.get(offen) : undefined;
      if (o?.lat != null && o.lon != null && entfernung(p, { lat: o.lat, lon: o.lon }) > 200) {
        app.meldung(`Objekt ${o.referenz} ist noch nicht vollständig. Es steht oben unter „Angefangen“.`);
      }
    } catch (e) {
      setOrtFehler((e as Error).message);
    } finally {
      setSucht(false);
    }
  };

  useEffect(() => {
    if (!pos) bestimmen();
  }, []);

  const angefangen = liste
    .concat(paket.objekte.filter((o) => !liste.includes(o)))
    .filter((o) => {
      const s = objektstand(o.referenz, [...app.zaehler.values()], app.ablesungen);
      return s.begonnen && !s.fertig;
    });

  const naechste = useMemo(() => {
    if (!pos) return [];
    return liste
      .filter((o) => o.lat != null && o.lon != null)
      .map((o) => ({ o, d: entfernung(pos, { lat: o.lat!, lon: o.lon! }) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
  }, [pos, liste]);

  const treffer = useMemo(() => {
    const q = normal(suche);
    if (!q) return [];
    return paket.objekte
      .filter((o) => normal(`${o.referenz} ${o.wi}${o.objekt ?? ''} ${o.adresse} ${o.ort}`).includes(q) || o.referenz.startsWith(suche.trim()))
      .slice(0, 30);
  }, [suche, paket]);

  const zuletzt = einst.zuletzt.map((r) => app.objekte.get(r)).filter((o): o is Objekt => !!o && !angefangen.includes(o)).slice(0, 4);
  const nichtUebergeben = [...app.ablesungen.values()].filter((a) => !a.uebergeben || a.uebergeben < a.geaendert).length;
  const name = paket.ableser.find((a) => a.kuerzel === einst.ableser)?.name ?? 'ohne Namen';

  return (
    <div class="seite">
      <header class="startkopf">
        <img src="./logo.svg" alt="Steffens Wohnen" class="logo" width={150} />
        <button type="button" class="knopf-symbol mit-text" onClick={() => app.geheZu({ art: 'einstellungen' })}>
          <Zahnrad groesse={26} /> Einstellungen
        </button>
      </header>
      <h1 tabIndex={-1} class="start-titel">
        Zählerablesung
      </h1>
      <p class="stichtag">
        Stichtag <strong>{deutsch(paket.stichtag)}</strong> · {name}
      </p>

      <section class={`uebergabe-kasten ${nichtUebergeben ? 'offen' : ''}`}>
        <p>
          {nichtUebergeben === 0
            ? 'Alle Ablesungen sind ans Büro übergeben.'
            : `${nichtUebergeben} ${nichtUebergeben === 1 ? 'Ablesung ist' : 'Ablesungen sind'} noch nicht ans Büro übergeben.`}
        </p>
        {nichtUebergeben > 0 ? (
          <button type="button" class="knopf neben" onClick={() => app.geheZu({ art: 'uebergabe' })}>
            <Senden /> Ans Büro übergeben
          </button>
        ) : (
          app.ablesungen.size > 0 && (
            <button type="button" class="knopf-symbol mit-text" onClick={() => app.geheZu({ art: 'uebergabe' })}>
              Noch einmal übergeben
            </button>
          )
        )}
      </section>

      {angefangen.length > 0 && (
        <section>
          <h2>
            <Warnung groesse={26} /> Angefangen, noch nicht fertig
          </h2>
          <div class="objektliste">
            {angefangen.map((o) => (
              <ObjektKnopf key={o.referenz} o={o} />
            ))}
          </div>
        </section>
      )}

      <Umschalter />

      <section>
        <h2>
          <Ort groesse={26} /> In Ihrer Nähe
        </h2>
        {sucht && <p>Der Standort wird bestimmt …</p>}
        {ortFehler && <p class="fehler">{ortFehler}</p>}
        <div class="objektliste">
          {naechste.map(({ o, d }) => (
            <ObjektKnopf key={o.referenz} o={o} abstand={d} />
          ))}
        </div>
        <button type="button" class="knopf neben" onClick={bestimmen} disabled={sucht}>
          <Ort /> Standort neu bestimmen
        </button>
      </section>

      <section>
        <h2>
          <Lupe groesse={26} /> Objekt suchen
        </h2>
        <label class="feld">
          <span>WI, Objekt oder Adresse</span>
          <input type="search" value={suche} onInput={(e) => setSuche((e.target as HTMLInputElement).value)} placeholder="z. B. 011.02 oder Straße" />
        </label>
        {suche && treffer.length === 0 && <p>Kein Objekt gefunden. Bitte prüfen Sie die Schreibweise.</p>}
        <div class="objektliste">
          {treffer.map((o) => (
            <ObjektKnopf key={o.referenz} o={o} />
          ))}
        </div>
      </section>

      {!suche && zuletzt.length > 0 && (
        <section>
          <h2>Zuletzt benutzt</h2>
          <div class="objektliste">
            {zuletzt.map((o) => (
              <ObjektKnopf key={o.referenz} o={o} />
            ))}
          </div>
        </section>
      )}

      <button type="button" class="knopf neben gross" onClick={() => app.geheZu({ art: 'liste' })}>
        <Liste /> Alle Objekte als Liste
      </button>
    </div>
  );
}

export function Objektliste() {
  const app = useApp();
  const { liste, nurMeine } = useObjekte();
  // Gleiche Adresse direkt untereinander: nach Adresse, dann Referenz sortieren
  const sortiert = [...liste].sort((a, b) => a.referenz.localeCompare(b.referenz));
  return (
    <div class="seite">
      <header class="kopfzeile">
        <button type="button" class="kopf-zurueck" onClick={() => app.geheZu({ art: 'start' })}>
          ‹ Start
        </button>
      </header>
      <h1 tabIndex={-1}>{nurMeine ? 'Meine Objekte' : 'Alle Objekte'}</h1>
      <Umschalter />
      <p>{sortiert.length} Objekte</p>
      <div class="objektliste">
        {sortiert.map((o) => (
          <ObjektKnopf key={o.referenz} o={o} />
        ))}
      </div>
    </div>
  );
}
