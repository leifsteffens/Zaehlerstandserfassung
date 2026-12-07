// Wirtschaftseinheiten: alle Objekte (UVE) und die ganze Anlage zusammen.
import { describe, expect, it } from 'vitest';
import { adressenText, einheitenAus, uveText, zaehlerDerEinheit } from '../src/kern/einheiten';
import { einheitHinweis, einheitstand } from '../src/kern/vollstaendigkeit';
import type { Ablesung, Objekt, Zaehler } from '../src/kern/typen';

function objekt(ref: string, adresse: string, extra: Partial<Objekt> = {}): Objekt {
  const [wi, ob] = ref.split('.');
  return { referenz: ref, wi, objekt: ob ?? null, adresse, plz: '40000', ort: 'Beispielstadt', ableser: ['TST'], gruppe: `${wi}|40000`, ...extra };
}

function zaehler(id: string, referenz: string, zeile: number): Zaehler {
  return {
    id, zeile, referenz, zaehlernummer: `NR-${id}`, nummerText: `NR-${id}`, medium: 'Strom', zaehlerart: 'Hauptzähler',
    verbraucher: 'Allgemeinstrom', zaehlwerke: [''], letzterStand: [0], letztesDatum: '2025-12-31', nachkomma: false,
    faktor: 1, einheit: 'kWh', vorjahr: [null], warmwasserUeberHeizung: false, pruefbar: true,
  };
}

const abgelesen = (zaehlerId: string): Ablesung => ({
  id: `g-${zaehlerId}`, zaehlerId, referenz: '', geraet: 'g', ableser: 'TST', status: 'abgelesen', datum: '2026-12-31',
  werte: [1], ueberlauf: [0], pruefung: [], bestaetigt: false, fotos: [], fotoFehlt: true,
  erstellt: '2026-12-31T10:00:00Z', geaendert: '2026-12-31T10:00:00Z', verlauf: [],
});

describe('Wirtschaftseinheiten', () => {
  const objekte = [
    objekt('011.02', 'Weg 3', { lat: 51.2, lon: 6.8 }),
    objekt('011', 'Weg 1-5', { ableser: ['ABC'] }),
    objekt('011.01', 'Weg 1', { lat: 51.3, lon: 6.9 }),
    objekt('012.01', 'Gasse 2', { ort: 'Anderort' }),
  ];

  it('fasst alle Objekte einer WI zusammen', () => {
    const e = einheitenAus(objekte);
    expect([...e.keys()]).toEqual(['011', '012']);
    const wi11 = e.get('011')!;
    expect(wi11.objekte.map((o) => o.referenz)).toEqual(['011', '011.01', '011.02']);
    expect(wi11.adressen).toEqual(['Weg 1-5', 'Weg 1', 'Weg 3']);
    expect(wi11.ableser.sort()).toEqual(['ABC', 'TST']);
    expect(wi11.punkte).toHaveLength(2);
    expect(adressenText(wi11)).toBe('Weg 1-5 und 2 weitere Adressen');
    expect(adressenText(e.get('012')!)).toBe('Gasse 2');
    expect(uveText(wi11.objekte[0])).toBe('Ganze Anlage');
    expect(uveText(wi11.objekte[2])).toBe('UVE 02');
  });

  it('Zähler einer WI: nach Objekt, dann nach Zeile der Liste', () => {
    const z = [zaehler('A', '011.02', 3), zaehler('B', '011.01', 9), zaehler('C', '011', 20), zaehler('D', '012.01', 1), zaehler('E', '011.01', 5)];
    expect(zaehlerDerEinheit('011', z).map((x) => x.id)).toEqual(['C', 'E', 'B', 'A']);
  });

  it('Vollständigkeit gilt für die ganze WI', () => {
    const z = [zaehler('A', '011.01', 1), zaehler('B', '011.02', 2), zaehler('C', '011', 3), zaehler('D', '012.01', 4)];
    const ab = new Map([['A', abgelesen('A')], ['B', abgelesen('B')]]);
    const s = einheitstand('011', z, ab);
    expect(s.soll).toBe(3);
    expect(s.abgelesen).toBe(2);
    expect(einheitHinweis('011', z, ab)?.offen.map((x) => x.id)).toEqual(['C']);
    expect(einheitHinweis('012', z, ab)).toBeNull(); // nicht begonnen
    ab.set('C', abgelesen('C'));
    expect(einheitHinweis('011', z, ab)).toBeNull();
  });
});
