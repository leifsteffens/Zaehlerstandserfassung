// Einfache Symbole als SVG. Farbe ist nie das einzige Signal: überall steht Text daneben.
import type { Medium } from '../kern/typen';

type P = { groesse?: number; titel?: string };

function Svg({ groesse = 28, titel, children, fill = false }: P & { children: preact.ComponentChildren; fill?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={groesse}
      height={groesse}
      aria-hidden={titel ? undefined : 'true'}
      role={titel ? 'img' : undefined}
      aria-label={titel}
      fill={fill ? 'currentColor' : 'none'}
      stroke={fill ? 'none' : 'currentColor'}
      stroke-width="2.2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="symbol"
    >
      {children}
    </svg>
  );
}

export const Wasser = (p: P) => <Svg {...p} fill><path d="M12 2.5C8.2 8 5.5 11.4 5.5 15a6.5 6.5 0 0 0 13 0c0-3.6-2.7-7-6.5-12.5z" /></Svg>;
export const Strom = (p: P) => <Svg {...p} fill><path d="M13.5 2 4.5 14h6.5l-1.5 8 9-12.5h-6.7z" /></Svg>;
export const Gas = (p: P) => <Svg {...p} fill><path d="M12.5 2c.8 3.8 5.5 6.2 5.5 11.5a6 6 0 0 1-12 0c0-2.6 1.3-4.4 2.6-5.6.1 2.2 1 3.4 2.3 3.6-.4-3.4.2-6.6 1.6-9.5z" /></Svg>;
export const Waerme = (p: P) => (
  <Svg {...p}>
    <path d="M6 21c-2.2-3 2.2-5.2 0-8.5S8.2 7 6 3.5M12 21c-2.2-3 2.2-5.2 0-8.5S14.2 7 12 3.5M18 21c-2.2-3 2.2-5.2 0-8.5S20.2 7 18 3.5" />
  </Svg>
);

export function MediumSymbol({ medium, groesse }: { medium: Medium; groesse?: number }) {
  if (medium === 'Wasser') return <Wasser groesse={groesse} />;
  if (medium === 'Strom') return <Strom groesse={groesse} />;
  if (medium === 'Gas') return <Gas groesse={groesse} />;
  return <Waerme groesse={groesse} />;
}

export const Haken = (p: P) => <Svg {...p}><path d="M4.5 12.5l5 5 10-11" /></Svg>;
export const Kreuz = (p: P) => <Svg {...p}><path d="M6 6l12 12M18 6 6 18" /></Svg>;
export const Offen = (p: P) => <Svg {...p}><circle cx="12" cy="12" r="8" /></Svg>;
export const Warnung = (p: P) => (
  <Svg {...p}>
    <path d="M12 3 2 21h20z" />
    <path d="M12 10v5M12 18.2v.1" />
  </Svg>
);
export const Info = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M12 11v6M12 7.3v.1" />
  </Svg>
);
export const Kamera = (p: P) => (
  <Svg {...p}>
    <path d="M3 8h4l2-3h6l2 3h4v12H3z" />
    <circle cx="12" cy="13.5" r="3.8" />
  </Svg>
);
export const Bild = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="16" />
    <path d="m3 17 5-5 4 4 3-3 6 6" />
    <circle cx="15.5" cy="8.5" r="1.5" />
  </Svg>
);
export const Ort = (p: P) => (
  <Svg {...p}>
    <path d="M12 22s7-7.5 7-12.5a7 7 0 0 0-14 0C5 14.5 12 22 12 22z" />
    <circle cx="12" cy="9.5" r="2.5" />
  </Svg>
);
export const Zurueck = (p: P) => <Svg {...p}><path d="M15 4 7 12l8 8" /></Svg>;
export const Senden = (p: P) => (
  <Svg {...p}>
    <path d="M12 16V3M6.5 8.5 12 3l5.5 5.5" />
    <path d="M4 13v8h16v-8" />
  </Svg>
);
export const Lupe = (p: P) => (
  <Svg {...p}>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="m15.5 15.5 5 5" />
  </Svg>
);
export const Tausch = (p: P) => (
  <Svg {...p}>
    <path d="M4 8h14l-4-4M20 16H6l4 4" />
  </Svg>
);
export const Schloss = (p: P) => (
  <Svg {...p}>
    <rect x="5" y="10.5" width="14" height="10" />
    <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
  </Svg>
);
export const Plus = (p: P) => <Svg {...p}><path d="M12 4v16M4 12h16" /></Svg>;
export const Liste = (p: P) => <Svg {...p}><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.1M3.5 12h.1M3.5 18h.1" /></Svg>;
export const Zahnrad = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
  </Svg>
);
/** Teilen-Symbol von iOS, für die Anleitung. */
export const Teilen = (p: P) => (
  <Svg {...p}>
    <path d="M12 15V3M7.5 7.5 12 3l4.5 4.5" />
    <path d="M8 10H5v11h14V10h-3" />
  </Svg>
);
export const PlusQuadrat = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
    <path d="M12 8v8M8 12h8" />
  </Svg>
);
export const Lampe = (p: P) => (
  <Svg {...p}>
    <path d="M7 3h10v4l-2 3v11H9V10L7 7z" />
    <path d="M7 7h10" />
    <path d="M12 13v3" />
  </Svg>
);
