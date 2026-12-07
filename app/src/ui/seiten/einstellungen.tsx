// Einstellungen: Name, Zählerliste neu laden, Hinweise zur Datensicherheit.
import { useState } from 'preact/hooks';
import { pruefePaket, speicherePaket } from '../../daten/speicher';
import { deutsch } from '../../kern/datum';
import { useApp } from '../kontext';
import { Warnung } from '../symbole';

export function EinstellungenSeite() {
  const app = useApp();
  const [text, setText] = useState('');

  const laden = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const datei = input.files?.[0];
    input.value = '';
    if (!datei) return;
    try {
      const p = pruefePaket(JSON.parse(await datei.text()));
      await speicherePaket(p);
      setText('Die neue Zählerliste ist geladen. Ihre Ablesungen bleiben erhalten. Die App startet neu.');
      window.setTimeout(() => location.reload(), 1500);
    } catch (err) {
      setText(err instanceof SyntaxError ? 'Diese Datei kann nicht gelesen werden.' : (err as Error).message);
    }
  };

  return (
    <div class="seite">
      <header class="kopfzeile">
        <button type="button" class="kopf-zurueck" onClick={() => app.geheZu({ art: 'start' })}>
          ‹ Start
        </button>
      </header>
      <h1 tabIndex={-1}>Einstellungen</h1>

      <section>
        <h2>Wer liest ab?</h2>
        <div class="knopfliste">
          {app.paket.ableser.map((a) => (
            <button
              type="button"
              key={a.kuerzel}
              class={`knopf neben ${app.einst.ableser === a.kuerzel ? 'gewaehlt' : ''}`}
              aria-pressed={app.einst.ableser === a.kuerzel}
              onClick={() => app.setzeEinst({ ...app.einst, ableser: a.kuerzel, nurMeine: true })}
            >
              {a.name} ({a.kuerzel})
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2>Zählerliste</h2>
        <p>
          Geladen: Stichtag {deutsch(app.paket.stichtag)}, {app.paket.zaehler.length} Zähler, erstellt am {deutsch(app.paket.erstellt.slice(0, 10))}.
        </p>
        <label class="knopf neben gross">
          Neue Zählerliste laden
          <input type="file" accept="application/json,.json" hidden onChange={laden} />
        </label>
        {text && <p role="status">{text}</p>}
      </section>

      <section>
        <h2>Ihre Daten</h2>
        <p>Alle Ablesungen und Fotos liegen nur auf diesem Gerät, bis Sie sie ans Büro übergeben.</p>
        <p class="warnkasten">
          <Warnung groesse={32} />
          <span>Wer das App-Symbol löscht, löscht auch alle Ablesungen und Fotos auf dem Gerät.</span>
        </p>
        <p class="klein">Gerätekennung: {app.einst.geraet}</p>
      </section>
    </div>
  );
}
