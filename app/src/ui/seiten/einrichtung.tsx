// Erster Start: Anleitung „Zum Home-Bildschirm“, Zählerliste laden, Namen wählen.
import { useState } from 'preact/hooks';
import type { Ablesepaket } from '../../kern/typen';
import { pruefePaket, speicherePaket, type Einstellungen } from '../../daten/speicher';
import { PlusQuadrat, Teilen, Warnung } from '../symbole';
import { deutsch } from '../../kern/datum';

/** iPhone oder iPad im normalen Safari-Tab (nicht vom Home-Bildschirm gestartet). */
export function istIosBrowser(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches;
  return ios && !standalone;
}

function Logo() {
  return <img src="./logo.svg" alt="Steffens Wohnen" class="logo" width={180} />;
}

function HomeAnleitung() {
  const ipad = /iPad/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent);
  return (
    <main class="seite einrichtung">
      <Logo />
      <h1 tabIndex={-1}>Bitte zuerst zum Home-Bildschirm hinzufügen</h1>
      <p>Nur so bleiben Ihre Ablesungen sicher auf dem Gerät gespeichert. Das geht in drei Schritten:</p>
      <ol class="anleitung">
        <li>
          <span class="schritt-bild">
            <Teilen groesse={44} />
          </span>
          <span>
            Tippen Sie in Safari auf das Teilen-Symbol {ipad ? 'oben rechts' : 'unten'}. Sehen Sie es nicht, tippen Sie zuerst auf „…“ und dann auf „Teilen“.
          </span>
        </li>
        <li>
          <span class="schritt-bild">
            <PlusQuadrat groesse={44} />
          </span>
          <span>
            Wählen Sie <strong>„Zum Home-Bildschirm“</strong>. Eventuell müssen Sie dafür in der Liste nach unten schieben.
          </span>
        </li>
        <li>
          <span class="schritt-bild schritt-symbol">
            <img src="./icon-192.png" alt="" width={56} height={56} />
          </span>
          <span>
            Tippen Sie auf <strong>„Hinzufügen“</strong>. Öffnen Sie die App danach über das neue Symbol „Zähler“.
          </span>
        </li>
      </ol>
      <p class="warnkasten">
        <Warnung groesse={32} />
        <span>
          <strong>Wichtig:</strong> Wer das App-Symbol löscht, löscht auch alle Ablesungen und Fotos auf dem Gerät.
        </span>
      </p>
    </main>
  );
}

export function Einrichtung(p: {
  paket?: Ablesepaket;
  einst: Einstellungen;
  fertig: (p: Ablesepaket, e: Einstellungen) => Promise<void>;
}) {
  const [fehler, setFehler] = useState('');
  const [paket, setPaket] = useState(p.paket);
  if (istIosBrowser()) return <HomeAnleitung />;

  const laden = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const datei = input.files?.[0];
    input.value = '';
    if (!datei) return;
    try {
      const neu = pruefePaket(JSON.parse(await datei.text()));
      await speicherePaket(neu);
      setPaket(neu);
      setFehler('');
      if (p.einst.ableser) await p.fertig(neu, p.einst);
    } catch (err) {
      setFehler(err instanceof SyntaxError ? 'Diese Datei kann nicht gelesen werden. Bitte nehmen Sie die Datei aus dem Büro.' : (err as Error).message);
    }
  };

  if (!paket) {
    return (
      <main class="seite einrichtung">
        <Logo />
        <h1 tabIndex={-1}>Zählerablesung</h1>
        <p>Laden Sie zuerst die Zählerliste. Sie kommt per E-Mail vom Büro.</p>
        <ol class="anleitung-kurz">
          <li>Öffnen Sie die E-Mail und den Anhang „ablesepaket…json“.</li>
          <li>Speichern Sie den Anhang in „Dateien“ (Teilen-Symbol, dann „In Dateien sichern“).</li>
          <li>Tippen Sie hier auf „Zählerliste laden“ und wählen Sie die Datei.</li>
        </ol>
        <label class="knopf haupt gross">
          Zählerliste laden
          <input type="file" accept="application/json,.json" hidden onChange={laden} data-test="paket" />
        </label>
        {fehler && (
          <p class="fehler" role="alert">
            {fehler}
          </p>
        )}
      </main>
    );
  }

  const waehlen = (kuerzel: string) => p.fertig(paket, { ...p.einst, ableser: kuerzel, nurMeine: kuerzel !== 'ANDERE' });

  return (
    <main class="seite einrichtung">
      <Logo />
      <p class="stichtag">Stichtag {deutsch(paket.stichtag)}</p>
      <h1 tabIndex={-1}>Wer liest ab?</h1>
      <p>Bitte wählen Sie Ihren Namen. Sie sehen dann zuerst Ihre Wirtschaftseinheiten.</p>
      <div class="knopfliste">
        {paket.ableser.map((a) => (
          <button type="button" class="knopf neben gross" key={a.kuerzel} onClick={() => waehlen(a.kuerzel)}>
            {a.name} ({a.kuerzel})
          </button>
        ))}
        <button type="button" class="knopf neben gross" onClick={() => waehlen('ANDERE')}>
          Ich stehe nicht in der Liste
        </button>
      </div>
    </main>
  );
}
