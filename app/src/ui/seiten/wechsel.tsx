// Zählerwechsel in drei Schritten: alter Zähler, neuer Zähler, aktueller Stand.
import { useEffect, useState } from 'preact/hooks';
import type { Ablesung } from '../../kern/typen';
import { deutsch, heute } from '../../kern/datum';
import { rechenStand, stellenFuer } from '../../kern/verbrauch';
import { auswerten } from '../../kern/auswerten';
import { useApp } from '../kontext';
import { zaehlerDerEinheit } from '../../kern/einheiten';
import { wiVon } from '../../kern/vollstaendigkeit';
import { FotoKnoepfe, Standfeld, Zaehlerkopf, Ziffernblock, eingabeZahl, standText, useFrage } from '../bausteine';
import { Haken } from '../symbole';
import { Kopf, ohneVerlauf, plausiHinweis, weiterNachSpeichern } from './erfassung';

type FotoZustand = { id: string; url: string } | null;

export function WechselSeite({ id, standNeu }: { id: string; standNeu?: string }) {
  const app = useApp();
  const fragen = useFrage();
  const z = app.zaehler.get(id)!;
  const liste = zaehlerDerEinheit(wiVon(z.referenz), app.zaehler.values());
  const v = app.ablesungen.get(id);
  const w = v?.wechsel;
  const info = z.wechsel;
  const erfolgt = info?.art === 'erfolgt';

  const [schritt, setSchritt] = useState(1);
  const [altNummer, setAltNummer] = useState(w?.altNummer ?? (erfolgt ? (info?.altNummer ?? '') : (z.zaehlernummer ?? '')));
  const [endstand, setEndstand] = useState(w ? (w.endstandAlt == null ? '' : standText(w.endstandAlt)) : info?.endstandAlt != null ? String(info.endstandAlt) : '');
  const [endstandFehlt, setEndstandFehlt] = useState(w ? w.endstandAlt == null : false);
  const [ueberlaufAlt, setUeberlaufAlt] = useState(w?.ueberlaufAlt ?? false);
  const [ausbau, setAusbau] = useState(w?.ausbaudatum ?? info?.ausbaudatum ?? heute());
  const [foto1, setFoto1] = useState<FotoZustand>(null);
  const [neueNummer, setNeueNummer] = useState(w?.neueNummer ?? (erfolgt ? (z.zaehlernummer ?? '') : ''));
  const [anfang, setAnfang] = useState(w ? standText(w.anfangNeu) : String(info?.einbaustandNeu ?? 0));
  const [einbau, setEinbau] = useState(w?.einbaudatum ?? '');
  const [faktorNeu, setFaktorNeu] = useState(String(w?.faktorNeu ?? z.faktor));
  const [stand, setStand] = useState(v?.wechsel && v.werte[0] != null ? standText(v.werte[0]) : (standNeu ?? ''));
  const [foto2, setFoto2] = useState<FotoZustand>(null);
  const [datum, setDatum] = useState(v?.datum ?? heute());
  const [fehler, setFehler] = useState('');
  const [laeuft, setLaeuft] = useState(false);

  useEffect(() => {
    if (!v?.wechsel) return;
    const [a, b] = v.fotos;
    if (a) app.fotoUrl(a).then((url) => url && setFoto1({ id: a, url }));
    if (b) app.fotoUrl(b).then((url) => url && setFoto2({ id: b, url }));
  }, [id]);

  const foto = (setzen: (f: FotoZustand) => void) => async (datei: File) => {
    setLaeuft(true);
    try {
      setzen(await app.fotoSpeichern(datei));
    } catch {
      setFehler('Das Foto konnte nicht verarbeitet werden. Bitte versuchen Sie es noch einmal.');
    } finally {
      setLaeuft(false);
    }
  };

  async function fotoFehltFrage(kamera: string, mediathek: string): Promise<boolean> {
    const a = await fragen({
      titel: 'Bitte machen Sie ein Foto.',
      symbol: 'info',
      text: <p>Danach tippen Sie noch einmal auf „Weiter“ bzw. „Speichern“.</p>,
      knoepfe: [
        { wert: 'kamera', text: 'Foto aufnehmen', art: 'haupt', fuer: kamera },
        { wert: 'mediathek', text: 'Aus Mediathek', fuer: mediathek },
        { wert: 'ohne', text: 'Ohne Foto weiter' },
      ],
    });
    return a.wert === 'ohne';
  }

  async function weiter1() {
    setFehler('');
    const end = eingabeZahl(endstand);
    if (!endstandFehlt && end == null) return setFehler('Bitte geben Sie den Endstand ein oder tippen Sie auf „Endstand fehlt“.');
    if (!foto1 && !(await fotoFehltFrage('kamera-alt', 'mediathek-alt'))) return;
    const alt = z.letzterStand[0];
    let ueber = false;
    if (!endstandFehlt && end != null && alt != null && rechenStand(end, z.nachkomma) < rechenStand(alt, z.nachkomma)) {
      const a = await fragen({
        titel: 'Der Endstand ist niedriger als der letzte Stand.',
        symbol: 'warnung',
        text: <p>Letzter Stand {standText(alt)}, Endstand {standText(end)}. Was ist passiert?</p>,
        knoepfe: [
          { wert: 'vertippt', text: 'Ich habe mich vertippt', art: 'haupt' },
          { wert: 'ueberlauf', text: 'Zähler ist über die höchste Zahl gelaufen' },
        ],
      });
      if (a.wert === 'vertippt') return setEndstand('');
      const s = stellenFuer(z.stellen ?? app.einst.stellen[z.id], z.zaehlerart, rechenStand(alt, z.nachkomma));
      if (!s.stellen) {
        const st = await fragen({
          titel: 'Wie viele Ziffern hatte das alte Zählwerk vor dem Komma?',
          knoepfe: [...[4, 5, 6, 7, 8].map((n) => ({ wert: String(n), text: `${n} Ziffern` })), { wert: 'abbrechen', text: 'Abbrechen' }],
        });
        if (st.wert === 'abbrechen') return;
        await app.setzeEinst({ ...app.einst, stellen: { ...app.einst.stellen, [z.id]: Number(st.wert) } });
      }
      ueber = true;
    }
    setUeberlaufAlt(ueber);
    if (!einbau) setEinbau(ausbau);
    setSchritt(2);
  }

  function weiter2() {
    setFehler('');
    if (!neueNummer.trim()) return setFehler('Bitte geben Sie die Nummer des neuen Zählers ein.');
    if (eingabeZahl(anfang) == null) return setFehler('Bitte geben Sie den Anfangsstand ein (meist 0).');
    setSchritt(3);
  }

  async function speichern() {
    setFehler('');
    const s = eingabeZahl(stand);
    const a0 = eingabeZahl(anfang) ?? 0;
    if (s == null) return setFehler('Bitte geben Sie den aktuellen Stand des neuen Zählers ein.');
    if (s < a0) return setFehler(`Der Stand ist kleiner als der Anfangsstand ${standText(a0)}. Bitte prüfen Sie beide Werte.`);
    if (!foto2 && !(await fotoFehltFrage('kamera-neu', 'mediathek-neu'))) return;
    const jetzt = new Date().toISOString();
    const stellenAngenommen = z.stellen ? undefined : app.einst.stellen[z.id] ?? (ueberlaufAlt ? stellenFuer(undefined, z.zaehlerart, z.letzterStand[0] ?? 0).stellen : undefined);
    const ablesung: Ablesung = {
      id: v?.id ?? `${app.einst.geraet}-${z.id}`,
      zaehlerId: z.id,
      referenz: z.referenz,
      geraet: app.einst.geraet,
      ableser: app.einst.ableser!,
      status: 'abgelesen',
      datum,
      werte: z.zaehlwerke.map((_, i) => (i === 0 ? s : null)),
      ueberlauf: z.zaehlwerke.map(() => 0),
      stellenAngenommen,
      wechsel: {
        altNummer: altNummer.trim(),
        endstandAlt: endstandFehlt ? null : eingabeZahl(endstand),
        ausbaudatum: ausbau,
        neueNummer: neueNummer.trim(),
        anfangNeu: a0,
        einbaudatum: einbau || ausbau,
        faktorNeu: Number(faktorNeu.replace(',', '.')) || 1,
        ueberlaufAlt,
      },
      pruefung: [],
      bestaetigt: false,
      bemerkung: v?.bemerkung,
      fotos: [foto1?.id ?? '', foto2?.id ?? ''],
      fotoFehlt: !foto1 || !foto2,
      erstellt: v?.erstellt ?? jetzt,
      geaendert: jetzt,
      verlauf: v ? [...v.verlauf, ohneVerlauf(v)] : [],
    };
    ablesung.pruefung = auswerten(z, ablesung, app.paket);
    await app.speichern(ablesung);
    if (!(await plausiHinweis(app, fragen, z, ablesung))) return;
    app.meldung(endstandFehlt ? 'Gespeichert. Der Endstand fehlt, das Büro trägt ihn nach.' : 'Zählerwechsel gespeichert.');
    weiterNachSpeichern(app, z);
  }

  const schrittTitel = ['Alter Zähler', 'Neuer Zähler', 'Aktueller Stand'];

  return (
    <div class="seite erfassung">
      <Kopf z={z} nr={liste.findIndex((x) => x.id === id) + 1} anzahl={liste.length} />
      <p class="schritte" aria-label={`Zählerwechsel, Schritt ${schritt} von 3`}>
        Zählerwechsel · Schritt {schritt} von 3: <strong>{schrittTitel[schritt - 1]}</strong>
      </p>
      {erfolgt && schritt === 1 && <p class="hinweis-kasten">Laut Liste wurde dieser Zähler 2026 schon getauscht ({info?.text}). Bekanntes ist vorausgefüllt.</p>}

      {schritt === 1 && (
        <div class="erfassung-raster">
          <div class="spalte-info">
            <Zaehlerkopf z={z} nummer={altNummer || undefined} />
            <label class="feld">
              <span>Nummer des alten Zählers</span>
              <input type="text" value={altNummer} onInput={(e) => setAltNummer((e.target as HTMLInputElement).value)} autocapitalize="characters" />
            </label>
            <FotoKnoepfe titel="Foto vom Aufkleber oder alten Zähler" vorschau={foto1?.url} beiDatei={foto(setFoto1)} kameraId="kamera-alt" mediathekId="mediathek-alt" />
          </div>
          <div class="spalte-eingabe">
            {endstandFehlt ? (
              <p class="hinweis-kasten">Endstand fehlt. Das Büro trägt ihn nach. Es wird kein Verbrauch berechnet.</p>
            ) : (
              <>
                <Standfeld titel="Endstand des alten Zählers" wert={endstand} aktiv />
                <Ziffernblock wert={endstand} setze={(x) => (setFehler(''), setEndstand(x))} komma={z.nachkomma} />
              </>
            )}
            <button type="button" class="knopf neben" onClick={() => setEndstandFehlt(!endstandFehlt)} aria-pressed={endstandFehlt}>
              {endstandFehlt ? 'Endstand doch eingeben' : 'Endstand fehlt (Aufkleber nicht lesbar)'}
            </button>
            <label class="feld">
              <span>Ausbaudatum</span>
              <input type="date" value={ausbau} max={heute()} onInput={(e) => setAusbau((e.target as HTMLInputElement).value || heute())} />
            </label>
          </div>
        </div>
      )}

      {schritt === 2 && (
        <div class="erfassung-raster">
          <div class="spalte-info">
            <label class="feld">
              <span>Nummer des neuen Zählers</span>
              <input type="text" value={neueNummer} onInput={(e) => (setFehler(''), setNeueNummer((e.target as HTMLInputElement).value))} autocapitalize="characters" />
            </label>
            {z.marktlokation && <p>Marktlokation bleibt gleich: {z.marktlokation}</p>}
            <label class="feld">
              <span>Einbaudatum</span>
              <input type="date" value={einbau || ausbau} max={heute()} onInput={(e) => setEinbau((e.target as HTMLInputElement).value)} />
            </label>
            {z.faktor !== 1 && (
              <label class="feld">
                <span>Faktor des neuen Zählers (alter Zähler: {z.faktor}). Das Büro prüft den Faktor.</span>
                <input type="text" inputMode="decimal" value={faktorNeu} onInput={(e) => setFaktorNeu((e.target as HTMLInputElement).value)} />
              </label>
            )}
          </div>
          <div class="spalte-eingabe">
            <Standfeld titel="Anfangsstand des neuen Zählers" wert={anfang} aktiv />
            <Ziffernblock wert={anfang} setze={(x) => (setFehler(''), setAnfang(x))} komma={z.nachkomma} />
          </div>
        </div>
      )}

      {schritt === 3 && (
        <div class="erfassung-raster">
          <div class="spalte-info">
            <p class="zusammenfassung">
              Alter Zähler {altNummer || '–'}: Endstand {endstandFehlt ? 'fehlt' : standText(eingabeZahl(endstand))} am {deutsch(ausbau)}
              <br />
              Neuer Zähler {neueNummer}: Anfangsstand {anfang} am {deutsch(einbau || ausbau)}
            </p>
            <FotoKnoepfe titel="Foto vom neuen Zähler" vorschau={foto2?.url} beiDatei={foto(setFoto2)} kameraId="kamera-neu" mediathekId="mediathek-neu" />
          </div>
          <div class="spalte-eingabe">
            <Standfeld titel="Aktueller Stand des neuen Zählers" wert={stand} aktiv />
            <p class="eingabe-hinweis">{z.nachkomma ? 'Bitte mit Nachkommastellen ablesen.' : 'Nur die Ziffern vor dem Komma.'}</p>
            <Ziffernblock wert={stand} setze={(x) => (setFehler(''), setStand(x))} komma={z.nachkomma} />
            <label class="feld">
              <span>Ablesedatum</span>
              <input type="date" value={datum} max={heute()} onInput={(e) => setDatum((e.target as HTMLInputElement).value || heute())} />
            </label>
          </div>
        </div>
      )}

      {fehler && (
        <p class="fehler" role="alert">
          {fehler}
        </p>
      )}
      {laeuft && <p role="status">Das Foto wird verkleinert …</p>}
      <div class="schritt-knoepfe">
        {schritt === 1 && (
          <button type="button" class="knopf haupt gross" onClick={weiter1} disabled={laeuft}>
            Weiter zum neuen Zähler
          </button>
        )}
        {schritt === 2 && (
          <button type="button" class="knopf haupt gross" onClick={weiter2}>
            Weiter zum aktuellen Stand
          </button>
        )}
        {schritt === 3 && (
          <button type="button" class="knopf haupt gross" onClick={speichern} disabled={laeuft}>
            <Haken /> Speichern
          </button>
        )}
        {schritt > 1 ? (
          <button type="button" class="knopf neben" onClick={() => setSchritt(schritt - 1)}>
            Zurück zu Schritt {schritt - 1}
          </button>
        ) : (
          <button type="button" class="knopf neben" onClick={() => (erfolgt && !v ? app.geheZu({ art: 'einheit', wi: wiVon(z.referenz) }) : app.geheZu({ art: 'zaehler', id }, true))}>
            {erfolgt && !v ? 'Anderer Zähler' : 'Abbrechen, kein Wechsel'}
          </button>
        )}
      </div>
    </div>
  );
}
