// Die 24 Testfälle aus Abschnitt 11 des Auftrags.
import { describe, expect, it } from 'vitest';
import { pruefeRueckgang, verbrauch, verbrauchWechsel, vorschlagMehrfach } from '../src/kern/verbrauch';
import { erwartung, gradtageSumme, pruefe, vorjahrInZaehlereinheit } from '../src/kern/plausi';
import { fotoName, referenz } from '../src/kern/namen';
import { anlageHinweis, objektHinweis } from '../src/kern/vollstaendigkeit';
import { versorgerZeilen, zusammenfuehren } from '../src/kern/buero';
import type { Ablesung, Gradtage, Objekt, Zaehler } from '../src/kern/typen';

const LETZT = '2025-12-31';
const STICHTAG = '2026-12-31';
const prozent = (x: number | null) => Math.round((x ?? NaN) * 1000) / 10;

function pruefTage(v: number, vorjahr: number, datum = STICHTAG) {
  return pruefe({ verbrauch: v, vorjahr, letztesDatum: LETZT, datum, methode: 'tage' });
}

// Gemessene Gradtage: 2025 zusammen 3.200, 2026 zusammen 3.700 (gleichmäßig auf die Monate verteilt).
function gemessen(): Gradtage {
  const monate: Record<string, number> = {};
  for (let m = 1; m <= 12; m++) {
    const k = String(m).padStart(2, '0');
    monate[`2025-${k}`] = 3200 / 12;
    monate[`2026-${k}`] = 3700 / 12;
  }
  return { art: 'gemessen', monate };
}

describe('Abschnitt 11', () => {
  it('1 Strom normal', () => {
    const v = verbrauch(45210, 47830);
    expect(v).toBe(2620);
    const p = pruefTage(v, 2600);
    expect(prozent(p.abweichung)).toBe(0.8);
    expect(p.status).toBe('ok');
  });

  it('2 Strom früher abgelesen (341 Tage)', () => {
    const p = pruefTage(2420, 2600, '2026-12-07');
    expect(Math.round(p.erwartet!)).toBe(2429);
    expect(prozent(p.abweichung)).toBe(-0.4);
    expect(p.status).toBe('ok');
  });

  it('3 Strom auffällig', () => {
    const p = pruefTage(3250, 2600);
    expect(prozent(p.abweichung)).toBe(25);
    expect(p.status).toBe('auffaellig');
  });

  it('4 Grenze: genau 15 % kein Hinweis', () => {
    expect(pruefTage(2990, 2600).status).toBe('ok');
    expect(pruefTage(2991, 2600).status).toBe('auffaellig');
  });

  it('5 Überlauf vierstellig, automatisch', () => {
    const erwartet = erwartung({ vorjahr: 265, letztesDatum: LETZT, datum: STICHTAG, methode: 'tage' }).erwartet;
    const r = pruefeRueckgang({ alt: 9850, neu: 120, stellen: 4, zaehlerart: 'Hauptzähler', erwartet });
    expect(r).toMatchObject({ art: 'auto', verbrauch: 270, stellen: 4 });
    expect(pruefTage(270, 265).status).toBe('ok');
  });

  it('6 Vertippt: kein automatischer Überlauf, Frage', () => {
    const r = pruefeRueckgang({ alt: 45210, neu: 44900, stellen: 5, zaehlerart: 'Hauptzähler', erwartet: 2600 });
    expect(r.art).toBe('frage');
    if (r.art === 'frage') expect(r.ueberlaufVerbrauch).toBe(99690);
  });

  it('7 Mehrfacher Überlauf: Hinweis mit Vorschlag', () => {
    const v = verbrauch(2000, 3500);
    expect(v).toBe(1500);
    expect(pruefTage(v, 11400).status).toBe('auffaellig');
    expect(vorschlagMehrfach({ verbrauch: v, erwartet: 11400, stellen: 4 })).toBe(11500);
  });

  it('8 Zählerwechsel', () => {
    const r = verbrauchWechsel({ letzterStandAlt: 45210, endstandAlt: 46310, anfangNeu: 3, standNeu: 1480 });
    expect(r).toMatchObject({ alt: 1100, neu: 1477, summe: 2577 });
  });

  it('9 Wechsel mit Überlauf', () => {
    const r = verbrauchWechsel({ letzterStandAlt: 9700, endstandAlt: 150, stellenAlt: 4, anfangNeu: 0, standNeu: 900 });
    expect(r).toMatchObject({ alt: 450, neu: 900, summe: 1350, ueberlaufAlt: true });
  });

  it('10 Wandlerzähler Faktor 30', () => {
    expect(verbrauch(1200, 1310, 30)).toBe(3300);
  });

  it('11 Gas, feste Tabelle', () => {
    const gt: Gradtage = { art: 'fest' };
    expect(Math.round(gradtageSumme(LETZT, '2026-10-31', gt)!)).toBe(720);
    const p = pruefe({ verbrauch: 2800, vorjahr: 4000, letztesDatum: LETZT, datum: '2026-10-31', methode: 'gradtage', g: 0, gradtage: gt });
    expect(Math.round(p.erwartet!)).toBe(2880);
    expect(prozent(p.abweichung)).toBe(-2.8);
    expect(p.status).toBe('ok');
    // nach Tagen wären es −16 %
    expect(Math.round(pruefTage(2800, 4000, '2026-10-31').abweichung! * 100)).toBe(-16);
  });

  it('12 Gas, kalter Winter', () => {
    const p = pruefe({ verbrauch: 4700, vorjahr: 4000, letztesDatum: LETZT, datum: STICHTAG, methode: 'gradtage', g: 0, gradtage: gemessen() });
    expect(Math.round(p.erwartet!)).toBe(4625);
    expect(prozent(p.abweichung)).toBe(1.6);
    expect(p.status).toBe('ok');
  });

  it('13 Gas mit Warmwasser (g = 20 %)', () => {
    const p = pruefe({ verbrauch: 4700, vorjahr: 4000, letztesDatum: LETZT, datum: STICHTAG, methode: 'gradtage', g: 0.2, gradtage: gemessen() });
    expect(Math.round(p.erwartet!)).toBe(4500);
    expect(prozent(p.abweichung)).toBe(4.4);
    expect(p.status).toBe('ok');
  });

  it('14 Gas-Vorjahr in kWh', () => {
    expect(vorjahrInZaehlereinheit(42000, 'Gas', 'kWh', 10.5)).toBe(4000);
    expect(vorjahrInZaehlereinheit(42000, 'Gas', 'kWh', undefined)).toBeNull();
  });

  it('15 Führende Nullen', () => {
    const ref = referenz('12', '3');
    expect(ref).toBe('012.03');
    expect(fotoName({ referenz: ref, zaehlernummer: '0012 345/6', datum: STICHTAG })).toMatch(/^012\.03_0012-345-6_/);
  });

  it('16 Ohne Marktlokation', () => {
    expect(fotoName({ referenz: referenz(116, 2), zaehlernummer: '3000001', datum: STICHTAG })).toBe(
      '116.02_3000001_ohne-MaLo_2026-12-31.jpg',
    );
  });

  it('17 Alter Stand mit Komma', () => {
    expect(verbrauch(80.527, 80)).toBe(0);
    expect(pruefeRueckgang({ alt: 80.527, neu: 80, zaehlerart: 'Hauptzähler' }).art).toBe('kein');
  });

  it('18 Zwischenzähler nicht in der Versorger-Datei', () => {
    const z = [zaehler('A', { zaehlerart: 'Hauptzähler' }), zaehler('B', { zaehlerart: 'Zwischenzähler' })];
    const zeilen = versorgerZeilen(z, [objekt('011.02')], [ablesung('A', 5), ablesung('B', 7)]);
    expect(zeilen.map((x) => x.zaehlernummer)).toEqual(['NR-A']);
  });

  it('19 Ohne Objekt', () => {
    expect(fotoName({ referenz: referenz(139, null), zaehlernummer: '80000006', datum: STICHTAG })).toBe(
      '139_80000006_ohne-MaLo_2026-12-31.jpg',
    );
    expect(referenz(139, '')).toBe('139');
    expect(referenz(139, 0)).toBe('139');
  });

  it('20 Zwischenzähler ohne Stellenzahl', () => {
    const erwartet = erwartung({ vorjahr: 440, letztesDatum: LETZT, datum: STICHTAG, methode: 'tage' }).erwartet;
    const r = pruefeRueckgang({ alt: 9700, neu: 150, zaehlerart: 'Zwischenzähler', erwartet });
    expect(r).toMatchObject({ art: 'auto', verbrauch: 450, stellen: 4, angenommen: true });
  });

  it('21 Objekt unvollständig', () => {
    const z = [zaehler('A'), zaehler('B'), zaehler('C', { medium: 'Wasser', hinweis: 'Keller links' })];
    const ab = new Map([['A', ablesung('A', 1)], ['B', ablesung('B', 2)]]);
    const h = objektHinweis('011.02', z, ab);
    expect(h?.offen.map((x) => x.id)).toEqual(['C']);
    expect(h?.soll).toBe(3);
  });

  it('22 Anlage unvollständig', () => {
    const o = [objekt('137.01'), objekt('137.02'), objekt('137.03'), objekt('137')];
    const z = [zaehler('A', { referenz: '137.01' }), zaehler('B', { referenz: '137.02' }), zaehler('C', { referenz: '137.03' }), zaehler('D', { referenz: '137' })];
    const ab = new Map(['A', 'B', 'C'].map((id) => [id, ablesung(id, 1)]));
    const h = anlageHinweis('137|40789', o, z, ab);
    expect(h?.referenz).toBe('137');
    expect(h?.offen.map((x) => x.id)).toEqual(['D']);
  });

  it('23 Kein Zugang', () => {
    const z = [zaehler('A'), zaehler('B'), zaehler('C')];
    const ab = new Map([['A', ablesung('A', 1)], ['B', ablesung('B', 2)], ['C', { ...ablesung('C', 0), status: 'kein-zugang' as const, werte: [null] }]]);
    expect(objektHinweis('011.02', z, ab)).toBeNull();
  });

  it('24 Doppelter Import', () => {
    const zip = [ablesung('A', 1), ablesung('B', 2)];
    const r = zusammenfuehren(zip, structuredClone(zip));
    expect(r.ablesungen).toHaveLength(2);
    expect(r.konflikte).toHaveLength(0);
    // zwei Personen, unterschiedliche Werte: Konflikt, nicht überschreiben
    const r2 = zusammenfuehren(zip, [{ ...ablesung('A', 9), id: 'anderes-geraet-A' }]);
    expect(r2.konflikte.map((k) => k.zaehlerId)).toEqual(['A']);
  });
});

// Hilfen für Beispieldaten
function zaehler(id: string, extra: Partial<Zaehler> = {}): Zaehler {
  return {
    id,
    zeile: 0,
    referenz: '011.02',
    zaehlernummer: `NR-${id}`,
    nummerText: `NR-${id}`,
    medium: 'Strom',
    zaehlerart: 'Hauptzähler',
    verbraucher: 'Allgemeinstrom',
    zaehlwerke: [''],
    letzterStand: [0],
    letztesDatum: LETZT,
    nachkomma: false,
    faktor: 1,
    einheit: 'kWh',
    vorjahr: [null],
    warmwasserUeberHeizung: false,
    pruefbar: true,
    ...extra,
  };
}

function objekt(ref: string): Objekt {
  const [wi, ob] = ref.split('.');
  return { referenz: ref, wi, objekt: ob ?? null, adresse: 'Teststraße 1', plz: '40789', ort: 'Monheim', ableser: [], gruppe: `${wi}|40789` };
}

function ablesung(zaehlerId: string, wert: number): Ablesung {
  return {
    id: `geraet1-${zaehlerId}`,
    zaehlerId,
    referenz: '011.02',
    geraet: 'geraet1',
    ableser: 'WIL',
    status: 'abgelesen',
    datum: STICHTAG,
    werte: [wert],
    ueberlauf: [0],
    pruefung: [],
    bestaetigt: false,
    fotos: [],
    fotoFehlt: true,
    erstellt: '2026-12-31T10:00:00Z',
    geaendert: '2026-12-31T10:00:00Z',
    verlauf: [],
  };
}
