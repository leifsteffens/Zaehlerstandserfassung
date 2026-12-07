// Startseite: angefangene WI, die drei nächsten WI, Suche. Liste aller Wirtschaftseinheiten.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { einheitstand, wiVon } from '../../kern/vollstaendigkeit';
import { adressenText, type Einheit } from '../../kern/einheiten';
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

export function useEinheiten() {
  const app = useApp();
  const { einst } = app;
  const alle = useMemo(() => [...app.einheiten.values()], [app.einheiten]);
  const meine = useMemo(() => alle.filter((e) => e.ableser.includes(einst.ableser ?? '')), [alle, einst.ableser]);
  const nurMeine = einst.nurMeine && meine.length > 0;
  return { liste: nurMeine ? meine : alle, alle, nurMeine, hatMeine: meine.length > 0 };
}

/** Kürzeste Entfernung zu einem Haus der WI */
function abstandZu(pos: Position, e: Einheit): number | null {
  if (!e.punkte.length) return null;
  return Math.min(...e.punkte.map((p) => entfernung(pos, p)));
}

function Umschalter() {
  const app = useApp();
  const { nurMeine, hatMeine } = useEinheiten();
  if (!hatMeine) return null;
  return (
    <div class="umschalter" role="group" aria-label="Welche Wirtschaftseinheiten">
      <button type="button" aria-pressed={nurMeine} class={nurMeine ? 'an' : ''} onClick={() => app.setzeEinst({ ...app.einst, nurMeine: true })}>
        Meine WI
      </button>
      <button type="button" aria-pressed={!nurMeine} class={!nurMeine ? 'an' : ''} onClick={() => app.setzeEinst({ ...app.einst, nurMeine: false })}>
        Alle
      </button>
    </div>
  );
}

export function EinheitKnopf({ e, abstand }: { e: Einheit; abstand?: number | null }) {
  const app = useApp();
  const s = einheitstand(e.wi, [...app.zaehler.values()], app.ablesungen);
  const fertig = s.fertig && s.begonnen;
  return (
    <button type="button" class={`objekt-knopf ${fertig ? 'fertig' : s.begonnen ? 'begonnen' : ''}`} onClick={() => app.geheZu({ art: 'einheit', wi: e.wi })}>
      <span class="objekt-ref">WI {e.wi}</span>
      <span class="objekt-adresse">
        {adressenText(e)}, {e.orte.join(', ')}
      </span>
      <span class="objekt-stand">
        {fertig ? <Haken groesse={22} /> : s.begonnen ? <Warnung groesse={22} /> : null}
        {s.abgelesen} von {s.soll} Zählern abgelesen
        {s.keinZugang ? `, ${s.keinZugang} kein Zugang` : ''}
        {abstand != null ? ` · ${entfernungText(abstand)}` : ''}
      </span>
    </button>
  );
}

export function Start() {
  const app = useApp();
  const { paket, einst } = app;
  const { liste, alle } = useEinheiten();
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
      // Angefangene WI mehr als 200 m entfernt?
      const offen = [...new Set(einst.zuletzt.map(wiVon))].find((wi) => {
        const s = einheitstand(wi, [...app.zaehler.values()], app.ablesungen);
        return s.begonnen && !s.fertig;
      });
      const e = offen ? app.einheiten.get(offen) : undefined;
      const d = e ? abstandZu(p, e) : null;
      if (e && d != null && d > 200) {
        app.meldung(`WI ${e.wi} ist noch nicht vollständig. Sie steht oben unter „Angefangen“.`);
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

  const angefangen = alle.filter((e) => {
    const s = einheitstand(e.wi, [...app.zaehler.values()], app.ablesungen);
    return s.begonnen && !s.fertig;
  });

  const naechste = useMemo(() => {
    if (!pos) return [];
    return liste
      .map((e) => ({ e, d: abstandZu(pos, e) }))
      .filter((x): x is { e: Einheit; d: number } => x.d != null)
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
  }, [pos, liste]);

  const treffer = useMemo(() => {
    const q = normal(suche);
    if (!q) return [];
    const wiSuche = wiVon(suche.trim());
    return alle
      .filter(
        (e) =>
          e.wi === wiSuche.padStart(3, '0') ||
          normal(`${e.wi} ${e.objekte.map((o) => o.referenz).join(' ')} ${e.adressen.join(' ')} ${e.orte.join(' ')}`).includes(q),
      )
      .slice(0, 30);
  }, [suche, alle]);

  const zuletzt = [...new Set(einst.zuletzt.map(wiVon))]
    .map((wi) => app.einheiten.get(wi))
    .filter((e): e is Einheit => !!e && !angefangen.includes(e))
    .slice(0, 4);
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
            {angefangen.map((e) => (
              <EinheitKnopf key={e.wi} e={e} />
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
          {naechste.map(({ e, d }) => (
            <EinheitKnopf key={e.wi} e={e} abstand={d} />
          ))}
        </div>
        <button type="button" class="knopf neben" onClick={bestimmen} disabled={sucht}>
          <Ort /> Standort neu bestimmen
        </button>
      </section>

      <section>
        <h2>
          <Lupe groesse={26} /> WI suchen
        </h2>
        <label class="feld">
          <span>WI oder Adresse</span>
          <input type="search" value={suche} onInput={(e) => setSuche((e.target as HTMLInputElement).value)} placeholder="z. B. 011 oder Straße" />
        </label>
        {suche && treffer.length === 0 && <p>Keine WI gefunden. Bitte prüfen Sie die Schreibweise.</p>}
        <div class="objektliste">
          {treffer.map((e) => (
            <EinheitKnopf key={e.wi} e={e} />
          ))}
        </div>
      </section>

      {!suche && zuletzt.length > 0 && (
        <section>
          <h2>Zuletzt benutzt</h2>
          <div class="objektliste">
            {zuletzt.map((e) => (
              <EinheitKnopf key={e.wi} e={e} />
            ))}
          </div>
        </section>
      )}

      <button type="button" class="knopf neben gross" onClick={() => app.geheZu({ art: 'liste' })}>
        <Liste /> Alle WI als Liste
      </button>
    </div>
  );
}

export function Einheitenliste() {
  const app = useApp();
  const { liste, nurMeine } = useEinheiten();
  return (
    <div class="seite">
      <header class="kopfzeile">
        <button type="button" class="kopf-zurueck" onClick={() => app.geheZu({ art: 'start' })}>
          ‹ Start
        </button>
      </header>
      <h1 tabIndex={-1}>{nurMeine ? 'Meine Wirtschaftseinheiten' : 'Alle Wirtschaftseinheiten'}</h1>
      <Umschalter />
      <p>{liste.length} WI</p>
      <div class="objektliste">
        {liste.map((e) => (
          <EinheitKnopf key={e.wi} e={e} />
        ))}
      </div>
    </div>
  );
}
