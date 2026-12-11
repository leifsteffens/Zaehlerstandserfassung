// Referenz und Dateinamen (Abschnitte 4 und 9).

/** WI: Leerzeichen entfernen, auf 3 Stellen auffüllen. */
export function wiText(wi: string | number): string {
  return String(wi).replace(/\s+/g, '').padStart(3, '0');
}

/** Objekt: Leerzeichen entfernen, auf 2 Stellen auffüllen. Leer oder 0 heißt ganze WI. */
export function objektText(objekt: string | number | null | undefined): string | null {
  if (objekt == null) return null;
  const s = String(objekt).replace(/\s+/g, '');
  if (s === '' || /^0+$/.test(s)) return null;
  return s.padStart(2, '0');
}

/** '011.02' oder nur '139' bei Zählern ohne Objekt. Nie '139.00'. */
export function referenz(wi: string | number, objekt?: string | number | null): string {
  const o = objektText(objekt);
  return o ? `${wiText(wi)}.${o}` : wiText(wi);
}

/** Leerzeichen und Sonderzeichen in Zählernummern durch '-' ersetzen. */
export function nummerFuerDatei(nummer: string): string {
  return nummer
    .trim()
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Referenz_Zählernummer_Marktlokation_Ablesedatum.jpg,
 * bei Zählern mit zwei Zählwerken: Referenz_Zählernummer_Marktlokation_1.8.0_Ablesedatum.jpg
 */
export function fotoName(p: {
  referenz: string;
  zaehlernummer: string | null;
  zeile?: number;
  marktlokation?: string | null;
  zaehlwerk?: string;
  datum: string;
}): string {
  const nr = p.zaehlernummer ? nummerFuerDatei(p.zaehlernummer) : `ohne-Nr${p.zeile ? '-' + p.zeile : ''}`;
  const malo = p.marktlokation ? nummerFuerDatei(p.marktlokation) : 'ohne-MaLo';
  const zw = p.zaehlwerk ? `_${p.zaehlwerk.trim().replace(/[^A-Za-z0-9.]+/g, '-')}` : '';
  return `${p.referenz}_${nr}_${malo}${zw}_${p.datum}.jpg`;
}

/** Die letzten vier Ziffern bzw. Zeichen einer Zählernummer zum Hervorheben. */
export function nummerTeilen(nummer: string): { anfang: string; ende: string } {
  const n = nummer.trim();
  if (n.length <= 4) return { anfang: '', ende: n };
  return { anfang: n.slice(0, -4), ende: n.slice(-4) };
}
