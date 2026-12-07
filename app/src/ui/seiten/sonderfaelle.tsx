// „Kein Zugang“ und „Zähler fehlt in der Liste“.
import { useState } from 'preact/hooks';
import type { Ablesung, Medium } from '../../kern/typen';
import { heute } from '../../kern/datum';
import { useApp } from '../kontext';
import { uveText, zaehlerDerEinheit } from '../../kern/einheiten';
import { wiVon } from '../../kern/vollstaendigkeit';
import { FotoKnoepfe, Standfeld, Zaehlerkopf, Ziffernblock, eingabeZahl, useFrage } from '../bausteine';
import { Haken, MediumSymbol } from '../symbole';
import { Kopf, ohneVerlauf, weiterNachSpeichern } from './erfassung';
import { neueId } from '../../daten/speicher';

const GRUENDE = ['Raum verschlossen', 'Zähler zugestellt', 'Zähler nicht gefunden'];

export function KeinZugangSeite({ id }: { id: string }) {
  const app = useApp();
  const z = app.zaehler.get(id)!;
  const liste = zaehlerDerEinheit(wiVon(z.referenz), app.zaehler.values());
  const v = app.ablesungen.get(id);
  const [sonstiges, setSonstiges] = useState(false);
  const [text, setText] = useState('');

  async function speichern(grund: string) {
    const jetzt = new Date().toISOString();
    const a: Ablesung = {
      id: v?.id ?? `${app.einst.geraet}-${z.id}`,
      zaehlerId: z.id,
      referenz: z.referenz,
      geraet: app.einst.geraet,
      ableser: app.einst.ableser!,
      status: 'kein-zugang',
      grund,
      datum: heute(),
      werte: z.zaehlwerke.map(() => null),
      ueberlauf: z.zaehlwerke.map(() => 0),
      pruefung: z.zaehlwerke.map(() => ({ status: 'nicht pruefbar', verbrauch: null, erwartet: null, abweichung: null })),
      bestaetigt: false,
      fotos: [],
      fotoFehlt: false,
      erstellt: v?.erstellt ?? jetzt,
      geaendert: jetzt,
      verlauf: v ? [...v.verlauf, ohneVerlauf(v)] : [],
    };
    await app.speichern(a);
    app.meldung(`Gespeichert als „Kein Zugang“: ${grund}.`);
    weiterNachSpeichern(app, z);
  }

  return (
    <div class="seite">
      <Kopf z={z} nr={liste.findIndex((x) => x.id === id) + 1} anzahl={liste.length} />
      <Zaehlerkopf z={z} />
      <h2>Kein Zugang: Was ist der Grund?</h2>
      <div class="knopfliste">
        {GRUENDE.map((g) => (
          <button type="button" key={g} class="knopf neben gross" onClick={() => speichern(g)}>
            {g}
          </button>
        ))}
        <button type="button" class="knopf neben gross" onClick={() => setSonstiges(true)} aria-expanded={sonstiges}>
          Anderer Grund
        </button>
      </div>
      {sonstiges && (
        <>
          <label class="feld">
            <span>Grund in kurzen Worten</span>
            <input type="text" value={text} onInput={(e) => setText((e.target as HTMLInputElement).value)} />
          </label>
          <button type="button" class="knopf haupt gross" onClick={() => speichern(text.trim() || 'Sonstiges')}>
            Speichern
          </button>
        </>
      )}
      <button type="button" class="knopf neben" onClick={() => app.geheZu({ art: 'zaehler', id }, true)}>
        Zurück zum Zähler
      </button>
    </div>
  );
}

const MEDIEN: Medium[] = ['Wasser', 'Strom', 'Gas', 'Fernwärme', 'Wärmemenge'];

export function NeuerZaehlerSeite({ wi }: { wi: string }) {
  const app = useApp();
  const fragen = useFrage();
  const objekte = app.einheiten.get(wi)?.objekte ?? [];
  const [refNr, setRefNr] = useState<string | null>(objekte.length === 1 ? objekte[0].referenz : null);
  const [nummer, setNummer] = useState('');
  const [medium, setMedium] = useState<Medium | null>(null);
  const [malo, setMalo] = useState('');
  const [stand, setStand] = useState('');
  const [foto, setFoto] = useState<{ id: string; url: string } | null>(null);
  const [fehler, setFehler] = useState('');
  const [laeuft, setLaeuft] = useState(false);

  async function speichern() {
    setFehler('');
    if (!nummer.trim()) return setFehler('Bitte geben Sie die Zählernummer ein.');
    if (!medium) return setFehler('Bitte wählen Sie, was der Zähler misst.');
    if (!refNr) return setFehler('Bitte wählen Sie, wo der Zähler sitzt.');
    const s = eingabeZahl(stand);
    if (s == null) return setFehler('Bitte geben Sie den Zählerstand ein.');
    if (!foto) {
      const a = await fragen({
        titel: 'Bitte machen Sie ein Foto vom Zähler.',
        symbol: 'info',
        knoepfe: [
          { wert: 'kamera', text: 'Foto aufnehmen', art: 'haupt', fuer: 'kamera-zusatz' },
          { wert: 'ohne', text: 'Ohne Foto speichern' },
        ],
      });
      if (a.wert !== 'ohne') return;
    }
    const jetzt = new Date().toISOString();
    const zid = `neu-${neueId()}`;
    await app.speichern({
      id: `${app.einst.geraet}-${zid}`,
      zaehlerId: zid,
      referenz: refNr,
      geraet: app.einst.geraet,
      ableser: app.einst.ableser!,
      status: 'abgelesen',
      datum: heute(),
      werte: [s],
      ueberlauf: [0],
      neuerZaehler: { nummer: nummer.trim(), medium, marktlokation: malo.trim() || undefined },
      pruefung: [{ status: 'nicht pruefbar', verbrauch: null, erwartet: null, abweichung: null }],
      bestaetigt: false,
      bemerkung: 'Zähler fehlte in der Liste',
      fotos: foto ? [foto.id] : [],
      fotoFehlt: !foto,
      erstellt: jetzt,
      geaendert: jetzt,
      verlauf: [],
    });
    app.meldung('Zusätzlicher Zähler gespeichert und für das Büro markiert.');
    app.geheZu({ art: 'einheit', wi });
  }

  return (
    <div class="seite erfassung">
      <header class="kopfzeile">
        <button type="button" class="kopf-zurueck" onClick={() => app.geheZu({ art: 'einheit', wi })}>
          ‹ Zurück
        </button>
        <h1 tabIndex={-1} class="kopf-titel">
          Zähler fehlt in der Liste
          <span class="kopf-unter">WI {wi}</span>
        </h1>
      </header>
      <div class="erfassung-raster">
        <div class="spalte-info">
          <label class="feld">
            <span>Zählernummer</span>
            <input type="text" value={nummer} onInput={(e) => setNummer((e.target as HTMLInputElement).value)} autocapitalize="characters" />
          </label>
          <fieldset class="medium-wahl">
            <legend>Was misst der Zähler?</legend>
            {MEDIEN.map((m) => (
              <button type="button" key={m} class={`knopf neben ${medium === m ? 'gewaehlt' : ''}`} aria-pressed={medium === m} onClick={() => setMedium(m)}>
                <MediumSymbol medium={m} /> {m}
              </button>
            ))}
          </fieldset>
          {objekte.length > 1 && (
            <fieldset class="medium-wahl">
              <legend>Wo sitzt der Zähler?</legend>
              {objekte.map((o) => (
                <button
                  type="button"
                  key={o.referenz}
                  class={`knopf neben ${refNr === o.referenz ? 'gewaehlt' : ''}`}
                  aria-pressed={refNr === o.referenz}
                  onClick={() => setRefNr(o.referenz)}
                >
                  {uveText(o)} · {o.adresse}
                </button>
              ))}
            </fieldset>
          )}
          <label class="feld">
            <span>Marktlokation (falls bekannt, 11 Ziffern)</span>
            <input type="text" inputMode="numeric" value={malo} onInput={(e) => setMalo((e.target as HTMLInputElement).value)} />
          </label>
          <FotoKnoepfe
            vorschau={foto?.url}
            kameraId="kamera-zusatz"
            beiDatei={async (f) => {
              setLaeuft(true);
              try {
                setFoto(await app.fotoSpeichern(f));
              } finally {
                setLaeuft(false);
              }
            }}
          />
        </div>
        <div class="spalte-eingabe">
          <Standfeld titel="Zählerstand" wert={stand} aktiv />
          <Ziffernblock wert={stand} setze={setStand} komma={false} />
          {fehler && (
            <p class="fehler" role="alert">
              {fehler}
            </p>
          )}
          <button type="button" class="knopf haupt gross" onClick={speichern} disabled={laeuft}>
            <Haken /> Speichern
          </button>
        </div>
      </div>
    </div>
  );
}

