// Ans Büro übergeben: 1. Dateien erstellen, 2. sichern (Teilen-Menü), 3. in CenterDevice hochladen.
import { useState } from 'preact/hooks';
import { objektHinweis } from '../../kern/vollstaendigkeit';
import { dateienWeitergeben, uebergabeErstellen, type Uebergabe } from '../../daten/uebergabe';
import { useApp } from '../kontext';
import { Haken, Senden, Warnung } from '../symbole';

export function UebergabeSeite() {
  const app = useApp();
  const alle = [...app.ablesungen.values()];
  const neu = alle.filter((a) => !a.uebergeben || a.uebergeben < a.geaendert);
  const offeneObjekte = app.paket.objekte.filter((o) => objektHinweis(o.referenz, [...app.zaehler.values()], app.ablesungen));
  const [paket, setPaket] = useState<Uebergabe | null>(null);
  const [schritt, setSchritt] = useState<'start' | 'erstellt' | 'gesichert'>('start');
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState('');

  async function erstellen() {
    setLaeuft(true);
    setFehler('');
    try {
      setPaket(await uebergabeErstellen(app.paket, app.einst, alle));
      setSchritt('erstellt');
    } catch (e) {
      setFehler(`Die Dateien konnten nicht erstellt werden. Bitte versuchen Sie es noch einmal. (${(e as Error).message})`);
    } finally {
      setLaeuft(false);
    }
  }

  async function sichern() {
    if (!paket) return;
    // Direkt beim Tippen teilen: iPhone und iPad erlauben das Teilen-Menü nur unmittelbar nach dem Tippen.
    const r = await dateienWeitergeben([paket.excel, paket.fotos]);
    if (r === 'abgebrochen') return;
    const zeit = new Date().toISOString();
    for (const a of neu) await app.speichern({ ...a, uebergeben: zeit });
    await app.setzeEinst({ ...app.einst, letzteUebergabe: zeit });
    setSchritt('gesichert');
  }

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
        {alle.length} Ablesungen auf diesem Gerät, davon {neu.length} noch nicht übergeben. Es werden immer alle Ablesungen dieses Geräts übergeben. Doppelte erkennt das Büro.
      </p>

      {offeneObjekte.length > 0 && (
        <div class="warnkasten" role="note">
          <Warnung groesse={32} />
          <div>
            <strong>Diese Objekte sind noch nicht vollständig:</strong>
            <ul>
              {offeneObjekte.map((o) => (
                <li key={o.referenz}>
                  {o.referenz}, {o.adresse}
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
          <p>Eine Excel-Datei mit allen Zählerständen und eine ZIP-Datei mit den Fotos.</p>
          {schritt === 'start' ? (
            <button type="button" class="knopf haupt gross" onClick={erstellen} disabled={laeuft || alle.length === 0}>
              {laeuft ? 'Wird erstellt …' : 'Dateien erstellen'}
            </button>
          ) : (
            <p class="ok-text">
              <Haken groesse={24} /> {paket?.excel.name} und {paket?.anzahlFotos} Fotos ({Math.round(((paket?.fotos.size ?? 0) / 1024 / 1024) * 10) / 10} MB)
            </p>
          )}
        </li>
        <li class={schritt === 'gesichert' ? 'erledigt' : ''}>
          <h2>2. Dateien sichern</h2>
          <p>
            Im nächsten Menü wählen Sie <strong>„In Dateien sichern“</strong> und dann <strong>„Sichern“</strong>.
          </p>
          {schritt !== 'start' && (
            <button type="button" class={`knopf ${schritt === 'erstellt' ? 'haupt' : 'neben'} gross`} onClick={sichern}>
              {schritt === 'gesichert' ? 'Noch einmal sichern' : 'Dateien sichern'}
            </button>
          )}
        </li>
        <li>
          <h2>3. Im Büro hochladen</h2>
          {app.paket.uploadLink ? (
            <>
              <p>
                Öffnen Sie die Upload-Seite. Tippen Sie dort auf „Dateien auswählen“, dann auf „Durchsuchen“, und wählen Sie <strong>beide</strong> Dateien aus Schritt 2.
              </p>
              <a class={`knopf ${schritt === 'gesichert' ? 'haupt' : 'neben'} gross`} href={app.paket.uploadLink} target="_blank" rel="noopener noreferrer">
                Upload-Seite öffnen
              </a>
            </>
          ) : (
            <p>Schicken Sie beide Dateien per E-Mail an das Büro.</p>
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
