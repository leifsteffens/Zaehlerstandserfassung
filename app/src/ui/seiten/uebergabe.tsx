// Ans Büro übergeben: 1. Dateien erstellen, 2. sichern (Teilen-Menü), 3. in CenterDevice hochladen.
import { useState } from 'preact/hooks';
import { einheitHinweis } from '../../kern/vollstaendigkeit';
import { adressenText } from '../../kern/einheiten';
import { dateienWeitergeben, inTeile, istNeu, uebergabeErstellen, type Uebergabe } from '../../daten/uebergabe';
import { useApp } from '../kontext';
import { Haken, Senden, Warnung } from '../symbole';

/** So viele Dateien auf einmal, wenn das Teilen-Menü nicht alle zusammen annimmt. */
const TEILGROESSE = 20;

const mb = (byte: number) => `${(Math.round((byte / 1024 / 1024) * 10) / 10).toLocaleString('de-DE')} MB`;

export function UebergabeSeite() {
  const app = useApp();
  const alle = [...app.ablesungen.values()];
  const neu = alle.filter(istNeu);
  const schonUebergeben = alle.length - neu.length;
  const offeneEinheiten = [...app.einheiten.values()].filter((e) => einheitHinweis(e.wi, [...app.zaehler.values()], app.ablesungen));
  const [alleFotos, setAlleFotos] = useState(neu.length === 0);
  const [dateien, setDateien] = useState<Uebergabe | null>(null);
  const [schritt, setSchritt] = useState<'start' | 'erstellt' | 'gesichert'>('start');
  const [teile, setTeile] = useState<File[][] | null>(null);
  const [teileFertig, setTeileFertig] = useState<number[]>([]);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState('');

  async function erstellen() {
    setLaeuft(true);
    setFehler('');
    try {
      setDateien(await uebergabeErstellen(app.paket, app.einst, alle, alleFotos));
      setTeile(null);
      setTeileFertig([]);
      setSchritt('erstellt');
    } catch (e) {
      setFehler(`Die Dateien konnten nicht erstellt werden. Bitte versuchen Sie es noch einmal. (${(e as Error).message})`);
    } finally {
      setLaeuft(false);
    }
  }

  async function alsUebergebenMerken() {
    const zeit = new Date().toISOString();
    for (const a of alle.filter(istNeu)) await app.speichern({ ...a, uebergeben: zeit });
    await app.setzeEinst({ ...app.einst, letzteUebergabe: zeit });
    setSchritt('gesichert');
  }

  async function sichern() {
    if (!dateien) return;
    setFehler('');
    // Direkt beim Tippen teilen: iPhone und iPad erlauben das Teilen-Menü nur unmittelbar nach dem Tippen.
    const liste = [dateien.excel, ...dateien.fotos];
    const r = await dateienWeitergeben(liste);
    if (r === 'abgebrochen') return;
    if (r === 'fehler') {
      setTeile(inTeile(liste, TEILGROESSE));
      setTeileFertig([]);
      return;
    }
    await alsUebergebenMerken();
  }

  async function teilSichern(i: number) {
    if (!teile) return;
    setFehler('');
    const r = await dateienWeitergeben(teile[i]);
    if (r === 'abgebrochen') return;
    if (r === 'fehler') {
      setFehler('Das Teilen-Menü nimmt die Dateien nicht an. Bitte melden Sie sich im Büro.');
      return;
    }
    const fertig = [...new Set([...teileFertig, i])];
    setTeileFertig(fertig);
    if (fertig.length === teile.length) await alsUebergebenMerken();
  }

  const anzahlFotos = dateien?.fotos.length ?? 0;

  return (
    <div class="seite">
      <header class="kopfzeile">
        <button type="button" class="kopf-zurueck" onClick={() => app.geheZu({ art: 'start' })}>
          ‹ Start
        </button>
      </header>
      <h1 tabIndex={-1}>
        <Senden groesse={32} /> Ans Büro übergeben
      </h1>
      <p>
        {alle.length} Ablesungen auf diesem Gerät, davon {neu.length} noch nicht übergeben.
      </p>

      {offeneEinheiten.length > 0 && (
        <div class="warnkasten" role="note">
          <Warnung groesse={32} />
          <div>
            <strong>Diese WI sind noch nicht vollständig:</strong>
            <ul>
              {offeneEinheiten.map((e) => (
                <li key={e.wi}>
                  WI {e.wi}, {adressenText(e)}
                </li>
              ))}
            </ul>
            Sie können trotzdem übergeben.
          </div>
        </div>
      )}

      <ol class="uebergabe-schritte">
        <li class={schritt !== 'start' ? 'erledigt' : ''}>
          <h2>1. Dateien erstellen</h2>
          <p>
            Eine Excel-Datei mit allen Zählerständen dieses Geräts und die Fotos als einzelne Dateien.
            {alleFotos ? ' Es kommen alle Fotos mit.' : ' Es kommen nur die Fotos mit, die noch nicht übergeben wurden.'}
          </p>
          {schonUebergeben > 0 && (
            <label class="ankreuzen">
              <input
                type="checkbox"
                checked={alleFotos}
                onChange={(e) => {
                  setAlleFotos((e.target as HTMLInputElement).checked);
                  setSchritt('start');
                  setDateien(null);
                  setTeile(null);
                }}
              />
              <span>Auch die Fotos mitgeben, die schon übergeben wurden</span>
            </label>
          )}
          {schritt === 'start' ? (
            <button type="button" class="knopf haupt gross" onClick={erstellen} disabled={laeuft || alle.length === 0}>
              {laeuft ? 'Wird erstellt …' : 'Dateien erstellen'}
            </button>
          ) : (
            <p class="ok-text">
              <Haken groesse={24} /> Excel-Datei und {anzahlFotos} {anzahlFotos === 1 ? 'Foto' : 'Fotos'} ({mb(dateien?.groesse ?? 0)})
            </p>
          )}
        </li>
        <li class={schritt === 'gesichert' ? 'erledigt' : ''}>
          <h2>2. Dateien sichern</h2>
          <p>
            Im nächsten Menü wählen Sie <strong>„In Dateien sichern“</strong>. Legen Sie dort mit dem Ordner-Symbol oben einen <strong>neuen Ordner</strong> an,
            zum Beispiel „Ablesung {new Date().toLocaleDateString('de-DE')}“, und tippen Sie auf <strong>„Sichern“</strong>.
          </p>
          {schritt !== 'start' && !teile && (
            <button type="button" class={`knopf ${schritt === 'erstellt' ? 'haupt' : 'neben'} gross`} onClick={sichern}>
              {schritt === 'gesichert' ? 'Noch einmal sichern' : 'Dateien sichern'}
            </button>
          )}
          {schritt !== 'start' && teile && (
            <>
              <div class="warnkasten" role="note">
                <Warnung groesse={32} />
                <span>
                  So viele Dateien gehen nicht auf einmal. Bitte sichern Sie die {teile.length} Teile nacheinander, alle in <strong>denselben Ordner</strong>.
                </span>
              </div>
              <div class="knopfliste">
                {teile.map((t, i) => (
                  <button
                    type="button"
                    key={i}
                    class={`knopf ${teileFertig.includes(i) ? 'neben' : 'haupt'} gross`}
                    onClick={() => teilSichern(i)}
                  >
                    {teileFertig.includes(i) && <Haken groesse={24} />} Teil {i + 1} von {teile.length} sichern ({t.length} Dateien)
                  </button>
                ))}
              </div>
            </>
          )}
        </li>
        <li>
          <h2>3. Im Büro hochladen</h2>
          {app.paket.uploadLink ? (
            <>
              <p>
                Öffnen Sie die Upload-Seite. Tippen Sie dort auf „Dateien auswählen“ und dann auf „Durchsuchen“. Öffnen Sie den Ordner aus Schritt 2,
                tippen Sie oben auf <strong>„Auswählen“</strong>, markieren Sie <strong>alle</strong> Dateien und tippen Sie auf „Öffnen“.
              </p>
              <a class={`knopf ${schritt === 'gesichert' ? 'haupt' : 'neben'} gross`} href={app.paket.uploadLink} target="_blank" rel="noopener noreferrer">
                Upload-Seite öffnen
              </a>
              <p class="klein">Nach dem Hochladen können Sie den Ordner aus Schritt 2 löschen.</p>
            </>
          ) : (
            <p>Schicken Sie alle Dateien aus Schritt 2 per E-Mail an das Büro.</p>
          )}
        </li>
      </ol>
      {fehler && (
        <p class="fehler" role="alert">
          {fehler}
        </p>
      )}
    </div>
  );
}
