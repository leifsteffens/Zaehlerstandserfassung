// Wirtschaftseinheit: alle Zähler mit Lage und Stand, Suche nach den letzten Ziffern, „Zähler fehlt in der Liste“.
import { useState } from 'preact/hooks';
import { einheitstand, zustand } from '../../kern/vollstaendigkeit';
import { zaehlerDerEinheit } from '../../kern/einheiten';
import { useApp } from '../kontext';
import { Haken, Kreuz, MediumSymbol, Offen, Plus, Senden } from '../symbole';
import { Lage, standText } from '../bausteine';

export function EinheitSeite({ wi }: { wi: string }) {
  const app = useApp();
  const e = app.einheiten.get(wi);
  const [suche, setSuche] = useState('');
  const alle = zaehlerDerEinheit(wi, app.zaehler.values());
  const s = einheitstand(wi, [...app.zaehler.values()], app.ablesungen);
  const q = suche.replace(/\s/g, '');
  const liste = q ? alle.filter((z) => (z.zaehlernummer ?? z.nummerText).replace(/\s/g, '').includes(q)) : alle;
  const neue = [...app.ablesungen.values()].filter((a) => a.neuerZaehler && a.referenz.split('.')[0] === wi);

  return (
    <div class="seite">
      <header class="kopfzeile">
        <button type="button" class="kopf-zurueck" onClick={() => app.geheZu({ art: 'start' })}>
          ‹ Start
        </button>
      </header>
      <h1 tabIndex={-1}>WI {wi}</h1>
      <p class="adresse">{e?.orte.join(', ')}</p>
      <p class="fortschritt">
        {s.abgelesen} von {s.soll} Zählern abgelesen{s.keinZugang ? `, ${s.keinZugang} kein Zugang` : ''}
      </p>

      <label class="feld">
        <span>Suche nach den letzten Ziffern der Zählernummer</span>
        <input type="text" inputMode="numeric" value={suche} onInput={(ev) => setSuche((ev.target as HTMLInputElement).value)} />
      </label>

      <div class="zaehlerliste">
        {liste.map((z) => {
          const a = app.ablesungen.get(z.id);
          const st = zustand(z, a);
          return (
            <button type="button" key={z.id} class={`zaehler-knopf ${st}`} onClick={() => app.geheZu({ art: 'zaehler', id: z.id })}>
              <span class="zk-zeile">
                <MediumSymbol medium={z.medium} groesse={26} />
                <strong>{z.verbraucher}</strong>
              </span>
              <span class="zk-zeile">Nr. {z.zaehlernummer ? <>…<strong>{z.zaehlernummer.slice(-4)}</strong></> : 'ohne Nummer'}</span>
              <Lage z={z} o={app.objekte.get(z.referenz)} />
              <span class="zk-status">
                {st === 'abgelesen' && (
                  <>
                    <Haken groesse={22} /> Abgelesen: {a?.werte.map(standText).join(' / ')}
                  </>
                )}
                {st === 'kein-zugang' && (
                  <>
                    <Kreuz groesse={22} /> Kein Zugang{a?.grund ? `: ${a.grund}` : ''}
                  </>
                )}
                {st === 'offen' && (
                  <>
                    <Offen groesse={22} /> Noch offen
                  </>
                )}
              </span>
            </button>
          );
        })}
        {neue.map((a) => (
          <div key={a.id} class="zaehler-knopf abgelesen">
            <span class="zk-zeile">
              <Plus groesse={22} /> <strong>Zusätzlicher Zähler {a.neuerZaehler!.nummer}</strong>
            </span>
            <span class="zk-status">
              <Haken groesse={22} /> Abgelesen: {standText(a.werte[0])}, für das Büro markiert
            </span>
          </div>
        ))}
      </div>

      <button type="button" class="knopf neben gross" onClick={() => app.geheZu({ art: 'neu', wi })}>
        <Plus /> Zähler fehlt in der Liste
      </button>
      <button type="button" class="knopf haupt gross" onClick={() => app.einheitFertigPruefen(wi)}>
        <Haken /> WI {wi} fertig
      </button>
    </div>
  );
}

export function FertigSeite({ wi }: { wi: string }) {
  const app = useApp();
  const e = app.einheiten.get(wi);
  const s = einheitstand(wi, [...app.zaehler.values()], app.ablesungen);
  return (
    <div class="seite">
      <div class="fertig-kasten" role="status">
        <Haken groesse={64} />
        <h1 tabIndex={-1}>WI {wi} ist vollständig.</h1>
        <p>{e?.orte.join(', ')}</p>
        <p>
          {s.abgelesen} abgelesen{s.keinZugang ? `, ${s.keinZugang} ohne Zugang` : ''}.
        </p>
      </div>
      <button type="button" class="knopf haupt gross" onClick={() => app.geheZu({ art: 'uebergabe' })}>
        <Senden /> Jetzt ans Büro übergeben
      </button>
      <button type="button" class="knopf neben gross" onClick={() => app.geheZu({ art: 'start' })}>
        Nächste WI wählen
      </button>
      <button type="button" class="knopf neben" onClick={() => app.geheZu({ art: 'einheit', wi })}>
        Zähler dieser WI ansehen
      </button>
    </div>
  );
}
