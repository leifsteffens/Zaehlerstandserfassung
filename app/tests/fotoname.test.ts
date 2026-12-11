// Dateinamen der Fotos, auch bei Zählern mit zwei Zählwerken.
import { describe, expect, it } from 'vitest';
import { fotoName } from '../src/kern/namen';

describe('Fotoname', () => {
  it('ohne Zählwerk wie bisher', () => {
    expect(fotoName({ referenz: '901.01', zaehlernummer: '1LGZ0000000004', marktlokation: '50000000001', datum: '2026-12-11' })).toBe(
      '901.01_1LGZ0000000004_50000000001_2026-12-11.jpg',
    );
  });

  it('mit Zählwerk vor dem Datum', () => {
    const basis = { referenz: '901.01', zaehlernummer: '1LGZ0000000004', marktlokation: '50000000001', datum: '2026-12-11' };
    expect(fotoName({ ...basis, zaehlwerk: '1.8.0' })).toBe('901.01_1LGZ0000000004_50000000001_1.8.0_2026-12-11.jpg');
    expect(fotoName({ ...basis, zaehlwerk: '2.8.0' })).toBe('901.01_1LGZ0000000004_50000000001_2.8.0_2026-12-11.jpg');
    expect(fotoName({ ...basis, marktlokation: null, zaehlwerk: 'HT / NT' })).toBe('901.01_1LGZ0000000004_ohne-MaLo_HT-NT_2026-12-11.jpg');
  });
});
