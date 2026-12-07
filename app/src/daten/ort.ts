// Standort nur für den Vorschlag auf dem Gerät. Er wird nicht gespeichert und nicht exportiert.

export interface Position {
  lat: number;
  lon: number;
  genau: number;
  zeit: number;
}

let letzte: Position | null = null; // nur solange die App offen ist

export function letztePosition(): Position | null {
  return letzte;
}

export function standortBestimmen(): Promise<Position> {
  return new Promise((ok, fehler) => {
    if (!navigator.geolocation) return fehler(new Error('Dieses Gerät kann den Standort nicht bestimmen.'));
    navigator.geolocation.getCurrentPosition(
      (p) => {
        letzte = { lat: p.coords.latitude, lon: p.coords.longitude, genau: p.coords.accuracy, zeit: Date.now() };
        ok(letzte);
      },
      (e) =>
        fehler(
          new Error(
            e.code === 1
              ? 'Der Standort ist nicht freigegeben. Bitte suchen Sie das Objekt über die Suche.'
              : 'Kein Empfang für den Standort. Bitte suchen Sie das Objekt über die Suche.',
          ),
        ),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  });
}

/** Entfernung in Metern (Haversine). */
export function entfernung(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

export function entfernungText(m: number): string {
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} km`;
}
