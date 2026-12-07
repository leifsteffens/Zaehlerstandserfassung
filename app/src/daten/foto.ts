// Fotos sofort auf dem Gerät verkleinern: JPG, längste Seite 1280 px, Ziel höchstens 250 KB,
// richtig gedreht, ohne Metadaten und Standort (das Neuzeichnen im Canvas entfernt alles).

const MAX_SEITE = 1280;
const ZIEL = 250 * 1024;

async function bildLaden(datei: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(datei);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    // erst nach dem Zeichnen freigeben
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

function alsBlob(c: HTMLCanvasElement, q: number): Promise<Blob> {
  return new Promise((ok, fehler) => c.toBlob((b) => (b ? ok(b) : fehler(new Error('Foto konnte nicht gespeichert werden.'))), 'image/jpeg', q));
}

export async function fotoVerkleinern(datei: Blob): Promise<Blob> {
  // Browser drehen Fotos beim Zeichnen nach der EXIF-Ausrichtung (image-orientation: from-image).
  const img = await bildLaden(datei);
  let seite = MAX_SEITE;
  let letztes: Blob | null = null;
  for (let runde = 0; runde < 3; runde++) {
    const s = Math.min(1, seite / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * s);
    c.height = Math.round(img.naturalHeight * s);
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    for (const q of [0.82, 0.72, 0.62, 0.52]) {
      letztes = await alsBlob(c, q);
      if (letztes.size <= ZIEL) return letztes;
    }
    seite = Math.round(seite * 0.8);
  }
  return letztes!;
}
