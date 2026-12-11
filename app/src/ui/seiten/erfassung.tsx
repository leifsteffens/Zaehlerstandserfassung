// Zähler ablesen: Stand über den Ziffernblock, Foto, Speichern. Danach kommt der nächste offene Zähler.
import { useEffect, useState } from 'preact/hooks';
import type { Ablesung, Zaehler } from '../../kern/typen';
import { deutsch, heute } from '../../kern/datum';
import { pruefeRueckgang } from '../../kern/verbrauch';
import { auswerten, erwartetFuer, schwelleFuer } from '../../kern/auswerten';
import { useApp, type AppDaten } from '../kontext';
import { zaehlerDerEinheit } from '../../kern/einheiten';
import { wiVon } from '../../kern/vollstaendigkeit';
import { FotoKnoepfe, LichtKnopf, Standfeld, Zaehlerkopf, Ziffernblock, eingabeZahl, mengeText, standText, useFrage, type Antwort, type Frage, kommaHinweis } from '../bausteine';
import { Haken, Kreuz, Liste, Schloss, Tausch } from '../symbole';

/** „1.8.0 (Bezug)“, „2.8.0 (Einspeisung)“ */
export function zaehlwerkName(zw: string): string {
  return `${zw}${zw === '1.8.0' ? ' (Bezug)' : zw === '2.8.0' ? ' (Einspeisung)' : ''}`;
}

/** Ids der Datei-Eingaben je Foto-Platz: das erste Foto behält die bisherigen Ids. */
const kameraId = (i: number) => (i === 0 ? 'kamera-eingabe' : `kamera-eingabe-${i + 1}`);
const mediathekId = (i: number) => (i === 0 ? 'mediathek-eingabe' : `mediathek-eingabe-${i + 1}`);

type FotoPlatz = { id: string; url: string } | null;

export function ohneVerlauf(a: Ablesung): Omit<Ablesung, 'verlauf'> {
  const { verlauf: _v, ...rest } = a;
  return rest;
}

/** Nach dem Speichern: nächster offener Zähler der WI, sonst Prüfung „WI fertig“. */
export function weiterNachSpeichern(app: AppDaten, z: Zaehler) {
  const wi = wiVon(z.referenz);
  const n = app.naechsterOffener(wi, z.id);
  if (n) app.geheZu({ art: 'zaehler', id: n.id });
  else app.einheitFertigPruefen(wi);
}

/**
 * Hinweis bei Abweichung über der Schwelle. Speichert vorher, sperrt nie.
 * Liefert false, wenn die Person korrigieren möchte.
 */
export async function plausiHinweis(app: AppDaten, fragen: (f: Frage) => Promise<Antwort>, z: Zaehler, a: Ablesung): Promise<boolean> {
  const i = a.pruefung.findIndex((p) => p.status === 'auffaellig' || p.status === 'vorjahr null');
  if (i < 0) return true;
  const p = a.pruefung[i];
  const einheit = z.einheit === '?' ? '' : z.einheit;
  const zw = z.zaehlwerke.length > 1 ? ` (${z.zaehlwerke[i]})` : '';
  const prozent = p.abweichung != null ? Math.round(Math.abs(p.abweichung) * 100) : 0;
  const antwort = await fragen({
    titel: 'Bitte Zählerstand prüfen.',
    symbol: 'warnung',
    text: (
      <>
        {p.status === 'vorjahr null' ? (
          <p>
            Verbrauch {mengeText(p.verbrauch, einheit)}
            {zw}. Im Vorjahr war der Verbrauch 0.
          </p>
        ) : (
          <p>
            Verbrauch {mengeText(p.verbrauch, einheit)}
            {zw}, erwartet etwa {mengeText(Math.round(p.erwartet ?? 0), einheit)}. Das sind {prozent} % {p.abweichung! > 0 ? 'mehr' : 'weniger'}.
          </p>
        )}
        {p.vorschlagMehrfach != null && (
          <p>
            Vielleicht ist der Zähler ein weiteres Mal über die höchste Zahl gelaufen. Dann wären es {mengeText(p.vorschlagMehrfach, einheit)}.
          </p>
        )}
      </>
    ),
    bemerkung: true,
    knoepfe: [
      { wert: 'korrigieren', text: 'Korrigieren', art: 'haupt' },
      { wert: 'stimmt', text: 'Stimmt so' },
      ...(p.vorschlagMehrfach != null ? [{ wert: 'mehrfach', text: 'Ja, noch einmal übergelaufen' }] : []),
    ],
  });
  if (antwort.wert === 'korrigieren') return false;
  const neu: Ablesung = { ...a, bestaetigt: true, bemerkung: antwort.bemerkung?.trim() || a.bemerkung };
  if (antwort.wert === 'mehrfach') {
    neu.ueberlauf = a.ueberlauf.map((u, k) => (k === i ? u + 1 : u));
    neu.pruefung = auswerten(z, neu, app.paket);
  }
  await app.speichern(neu);
  return true;
}

export function Erfassung({ id }: { id: string }) {
  const app = useApp();
  const fragen = useFrage();
  const z = app.zaehler.get(id)!;
  const vorhanden = app.ablesungen.get(id);
  const liste = zaehlerDerEinheit(wiVon(z.referenz), app.zaehler.values());
  const nr = liste.findIndex((x) => x.id === id) + 1;

  const [werte, setWerte] = useState<string[]>(
    vorhanden?.status === 'abgelesen' && !vorhanden.wechsel ? vorhanden.werte.map((w) => (w == null ? '' : standText(w))) : z.zaehlwerke.map(() => ''),
  );
  const [aktiv, setAktiv] = useState(0);
  const [datum, setDatum] = useState(vorhanden?.datum ?? heute());
  const [datumOffen, setDatumOffen] = useState(false);
  // Ein Foto je Zählwerk (bei 1.8.0 und 2.8.0 also zwei)
  const mehrereFotos = z.zaehlwerke.length > 1;
  const [fotos, setFotos] = useState<FotoPlatz[]>(z.zaehlwerke.map(() => null));
  const [fotoLaeuft, setFotoLaeuft] = useState(false);
  const [bemerkung, setBemerkung] = useState(vorhanden?.bemerkung ?? '');
  const [bemerkungOffen, setBemerkungOffen] = useState(!!vorhanden?.bemerkung);
  const [fehler, setFehler] = useState('');
  const [tauschFrage, setTauschFrage] = useState(z.wechsel?.art === 'geplant' && !vorhanden);
  const [speichert, setSpeichert] = useState(false);

  // Wechsel 2026 schon erfolgt: direkt im Ablauf „Zählerwechsel“ starten
  useEffect(() => {
    if ((z.wechsel?.art === 'erfolgt' && !vorhanden) || vorhanden?.wechsel) app.geheZu({ art: 'wechsel', id }, true);
  }, [id]);

  useEffect(() => {
    if (vorhanden?.status !== 'abgelesen' || vorhanden.wechsel) return;
    vorhanden.fotos.slice(0, z.zaehlwerke.length).forEach((fid, i) => {
      if (fid) app.fotoUrl(fid).then((url) => url && setFotos((f) => f.map((x, k) => (k === i ? { id: fid, url } : x))));
    });
  }, [id]);

  const setzeWert = (s: string) => {
    setFehler('');
    setWerte((w) => w.map((x, i) => (i === aktiv ? s : x)));
  };

  const fotoNehmen = (i: number) => async (f: File) => {
    setFotoLaeuft(true);
    try {
      const neu = await app.fotoSpeichern(f);
      setFotos((alt) => alt.map((x, k) => (k === i ? neu : x)));
    } catch {
      setFehler('Das Foto konnte nicht verarbeitet werden. Bitte versuchen Sie es noch einmal.');
    } finally {
      setFotoLaeuft(false);
    }
  };

  async function speichern() {
    if (speichert) return;
    const zahlen = werte.map(eingabeZahl);
    const leer = zahlen.findIndex((x) => x == null);
    if (leer >= 0) {
      setAktiv(leer);
      setFehler(z.zaehlwerke.length > 1 ? `Bitte geben Sie den Stand für ${z.zaehlwerke[leer]} ein.` : 'Bitte geben Sie zuerst den Zählerstand ein.');
      return;
    }
    const fehlt = fotos.findIndex((f) => !f);
    if (fehlt >= 0) {
      const a = await fragen({
        titel: mehrereFotos ? `Bitte machen Sie ein Foto von ${zaehlwerkName(z.zaehlwerke[fehlt])}.` : 'Bitte machen Sie ein Foto vom Zähler.',
        symbol: 'info',
        text: <p>Das Foto hilft dem Büro bei Rückfragen. Danach tippen Sie noch einmal auf „Speichern“.</p>,
        knoepfe: [
          { wert: 'kamera', text: 'Foto aufnehmen', art: 'haupt', fuer: kameraId(fehlt) },
          { wert: 'mediathek', text: 'Aus Mediathek', fuer: mediathekId(fehlt) },
          { wert: 'ohne', text: 'Ohne Foto speichern' },
        ],
      });
      if (a.wert !== 'ohne') return;
    }
    setSpeichert(true);
    try {
      const ueberlauf = z.zaehlwerke.map(() => 0);
      let stellenAngenommen = app.einst.stellen[z.id];
      const infos: string[] = [];
      for (let i = 0; i < z.zaehlwerke.length; i++) {
        const alt = z.letzterStand[i];
        const neu = zahlen[i]!;
        if (alt == null) continue;
        const r = pruefeRueckgang({
          alt,
          neu,
          faktor: z.faktor,
          nachkomma: z.nachkomma,
          stellen: z.stellen ?? app.einst.stellen[z.id],
          zaehlerart: z.zaehlerart,
          erwartet: erwartetFuer(z, i, datum, app.paket),
          schwelle: schwelleFuer(z, app.paket),
        });
        if (r.art === 'kein') continue;
        if (r.art === 'auto') {
          ueberlauf[i] = 1;
          if (r.angenommen) stellenAngenommen = r.stellen;
          infos.push(`Der Zähler ist über ${'9'.repeat(r.stellen)} gelaufen${r.angenommen ? ' (vier Stellen angenommen)' : ''}. Das ist berücksichtigt.`);
          continue;
        }
        const a = await fragen({
          titel: 'Der neue Stand ist niedriger als der letzte.',
          symbol: 'warnung',
          text: (
            <p>
              Letzter Stand {standText(alt)}, neuer Stand {standText(neu)}
              {z.zaehlwerke.length > 1 ? ` (${z.zaehlwerke[i]})` : ''}. Was ist passiert?
              {r.angenommen ? ' Die App nimmt vier Stellen vor dem Komma an.' : ''}
            </p>
          ),
          knoepfe: [
            { wert: 'vertippt', text: 'Ich habe mich vertippt', art: 'haupt' },
            { wert: 'ueberlauf', text: 'Zähler ist über die höchste Zahl gelaufen' },
            { wert: 'getauscht', text: 'Zähler wurde getauscht' },
          ],
        });
        if (a.wert === 'vertippt') {
          setAktiv(i);
          setWerte((w) => w.map((x, k) => (k === i ? '' : x)));
          return;
        }
        if (a.wert === 'getauscht') {
          app.geheZu({ art: 'wechsel', id, standNeu: werte[i] }, true);
          return;
        }
        let stellen = r.stellen;
        if (!stellen) {
          const s = await fragen({
            titel: 'Wie viele Ziffern hat das Zählwerk vor dem Komma?',
            text: <p>Zählen Sie auf dem Zähler alle Ziffern vor dem Komma, auch Nullen am Anfang.</p>,
            knoepfe: [
              ...[4, 5, 6, 7, 8].map((n) => ({ wert: String(n), text: `${n} Ziffern` })),
              { wert: 'abbrechen', text: 'Abbrechen' },
            ],
          });
          if (s.wert === 'abbrechen') return;
          stellen = Number(s.wert);
          await app.setzeEinst({ ...app.einst, stellen: { ...app.einst.stellen, [z.id]: stellen } });
        }
        ueberlauf[i] = 1;
        if (!z.stellen) stellenAngenommen = stellen;
      }

      const jetzt = new Date().toISOString();
      const ablesung: Ablesung = {
        id: vorhanden?.id ?? `${app.einst.geraet}-${z.id}`,
        zaehlerId: z.id,
        referenz: z.referenz,
        geraet: app.einst.geraet,
        ableser: app.einst.ableser!,
        status: 'abgelesen',
        datum,
        werte: zahlen,
        ueberlauf,
        stellenAngenommen,
        pruefung: [],
        bestaetigt: false,
        bemerkung: bemerkung.trim() || undefined,
        fotos: fotos.every((f) => !f) ? [] : fotos.map((f) => f?.id ?? ''),
        fotoFehlt: fotos.some((f) => !f),
        erstellt: vorhanden?.erstellt ?? jetzt,
        geaendert: jetzt,
        verlauf: vorhanden ? [...vorhanden.verlauf, ohneVerlauf(vorhanden)] : [],
      };
      ablesung.pruefung = auswerten(z, ablesung, app.paket);
      await app.speichern(ablesung);
      if (!(await plausiHinweis(app, fragen, z, ablesung))) {
        setAktiv(Math.max(0, ablesung.pruefung.findIndex((p) => p.status !== 'ok')));
        return;
      }
      app.meldung(['Gespeichert.', ...infos].join(' '));
      weiterNachSpeichern(app, z);
    } finally {
      setSpeichert(false);
    }
  }

  if (tauschFrage) {
    return (
      <div class="seite">
        <Kopf z={z} nr={nr} anzahl={liste.length} />
        <Zaehlerkopf z={z} />
        <div class="frage-kasten">
          <h2>Wurde dieser Zähler getauscht?</h2>
          <p>Für diesen Zähler war ein Wechsel geplant ({z.wechsel?.text}).</p>
          <button type="button" class="knopf haupt gross" onClick={() => setTauschFrage(false)}>
            Nein, es ist noch der Zähler {z.zaehlernummer ? `…${z.zaehlernummer.slice(-4)}` : ''}
          </button>
          <button type="button" class="knopf neben gross" onClick={() => app.geheZu({ art: 'wechsel', id }, true)}>
            <Tausch /> Ja, der Zähler wurde getauscht
          </button>
        </div>
      </div>
    );
  }

  return (
    <div class="seite erfassung">
      <Kopf z={z} nr={nr} anzahl={liste.length} />
      <div class="erfassung-raster">
        <div class="spalte-info">
          <Zaehlerkopf z={z} />
          {vorhanden && (
            <p class="gespeichert-kasten">
              {vorhanden.status === 'abgelesen' ? <Haken groesse={24} /> : <Kreuz groesse={24} />}
              <span>
                {vorhanden.status === 'abgelesen'
                  ? `Schon abgelesen: ${vorhanden.werte.map(standText).join(' / ')} am ${deutsch(vorhanden.datum)}. Sie können den Wert hier korrigieren.`
                  : `Gespeichert als „Kein Zugang“${vorhanden.grund ? `: ${vorhanden.grund}` : ''}. Sie können jetzt doch ablesen.`}
                {vorhanden.verlauf.length > 0 &&
                  ` Frühere Eingaben: ${vorhanden.verlauf.map((v) => (v.status === 'abgelesen' ? v.werte.map(standText).join(' / ') : 'kein Zugang')).join(', ')}.`}
              </span>
            </p>
          )}
        </div>
        <div class="spalte-eingabe">
          <div class={`standfelder ${z.zaehlwerke.length > 1 ? 'zwei' : ''}`}>
            {z.zaehlwerke.map((zw, i) => (
              <Standfeld
                key={i}
                titel={zw ? `Neuer Stand ${zaehlwerkName(zw)}` : 'Neuer Stand'}
                wert={werte[i]}
                aktiv={aktiv === i}
                onClick={() => setAktiv(i)}
              />
            ))}
          </div>
          <p class="eingabe-hinweis">{kommaHinweis(z.nachkomma)}</p>
          <Ziffernblock wert={werte[aktiv]} setze={setzeWert} />
          {fehler && (
            <p class="fehler" role="alert">
              {fehler}
            </p>
          )}
          {fotos.map((f, i) => (
            <FotoKnoepfe
              key={i}
              ueberschrift={mehrereFotos ? `Foto ${zaehlwerkName(z.zaehlwerke[i])}` : undefined}
              vorschau={f?.url}
              beiDatei={fotoNehmen(i)}
              kameraId={kameraId(i)}
              mediathekId={mediathekId(i)}
            />
          ))}
          {fotoLaeuft && <p role="status">Das Foto wird verkleinert …</p>}
          <button type="button" class="knopf haupt gross speichern" onClick={speichern} disabled={speichert || fotoLaeuft}>
            <Haken /> Speichern
          </button>
          <div class="datum-zeile">
            {datumOffen ? (
              <label class="feld">
                <span>Ablesedatum</span>
                <input type="date" value={datum} max={heute()} onInput={(e) => setDatum((e.target as HTMLInputElement).value || heute())} />
              </label>
            ) : (
              <p>
                Ablesedatum: <strong>{datum === heute() ? `heute, ${deutsch(datum)}` : deutsch(datum)}</strong>{' '}
                <button type="button" class="link-knopf" onClick={() => setDatumOffen(true)}>
                  Datum ändern
                </button>
              </p>
            )}
          </div>
          {bemerkungOffen ? (
            <label class="feld">
              <span>Bemerkung (freiwillig)</span>
              <textarea rows={2} value={bemerkung} onInput={(e) => setBemerkung((e.target as HTMLTextAreaElement).value)} />
            </label>
          ) : (
            <button type="button" class="link-knopf" onClick={() => setBemerkungOffen(true)}>
              Bemerkung schreiben
            </button>
          )}
        </div>
      </div>
      <nav class="weitere-knoepfe" aria-label="Weitere Möglichkeiten">
        <button type="button" class="knopf neben" onClick={() => app.geheZu({ art: 'einheit', wi: wiVon(z.referenz) })}>
          <Liste /> Anderer Zähler
        </button>
        <button type="button" class="knopf neben" onClick={() => app.geheZu({ art: 'wechsel', id, standNeu: werte[0] || undefined }, true)}>
          <Tausch /> Zähler wurde getauscht
        </button>
        <button type="button" class="knopf neben" onClick={() => app.geheZu({ art: 'keinZugang', id }, true)}>
          <Schloss /> Kein Zugang
        </button>
      </nav>
    </div>
  );
}

export function Kopf({ z, nr, anzahl }: { z: Zaehler; nr: number; anzahl: number }) {
  const app = useApp();
  const wi = wiVon(z.referenz);
  return (
    <header class="kopfzeile">
      <button type="button" class="kopf-zurueck" onClick={() => app.geheZu({ art: 'einheit', wi })}>
        ‹ Alle Zähler
      </button>
      <h1 tabIndex={-1} class="kopf-titel">
        WI {wi}
        <span class="kopf-unter">
          Zähler {nr} von {anzahl}
        </span>
      </h1>
      <LichtKnopf />
    </header>
  );
}
