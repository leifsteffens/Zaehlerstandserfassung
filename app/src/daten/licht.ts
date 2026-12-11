// Taschenlampe über die Kamera (Licht der Rückkamera). Geht nur, wo das Gerät es Web-Apps erlaubt.
// Sonst zeigt die App, wie man die Taschenlampe im Kontrollzentrum einschaltet.

export type LichtErgebnis = 'an' | 'geht-nicht' | 'verweigert' | 'fehler';

type Faehigkeiten = MediaTrackCapabilities & { torch?: boolean };
type Spur = Omit<MediaStreamTrack, 'getCapabilities'> & { getCapabilities?: () => Faehigkeiten };

const MERKER = 'licht-geht-nicht';
let spur: Spur | null = null;
let video: HTMLVideoElement | null = null;
const hoerer = new Set<() => void>();

function melden() {
  for (const h of hoerer) h();
}

export function lichtBeobachten(h: () => void): () => void {
  hoerer.add(h);
  return () => hoerer.delete(h);
}

export const lichtIstAn = () => !!spur && spur.readyState === 'live';

/** Hat dieses Gerät (in dieser Version) schon gemeldet, dass es nicht geht? Dann nicht erneut nach der Kamera fragen. */
export function lichtGehtNicht(): boolean {
  try {
    return localStorage.getItem(MERKER) === navigator.userAgent;
  } catch {
    return false;
  }
}

function merkeGehtNicht() {
  try {
    localStorage.setItem(MERKER, navigator.userAgent);
  } catch {
    /* egal */
  }
}

export async function lichtAn(): Promise<LichtErgebnis> {
  if (lichtIstAn()) return 'an';
  if (lichtGehtNicht() || !navigator.mediaDevices?.getUserMedia) return 'geht-nicht';
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  } catch (e) {
    const name = (e as DOMException).name;
    if (name === 'NotAllowedError' || name === 'SecurityError') return 'verweigert';
    if (name === 'NotFoundError' || name === 'OverconstrainedError') {
      merkeGehtNicht();
      return 'geht-nicht';
    }
    return 'fehler';
  }
  const t = stream.getVideoTracks()[0] as Spur | undefined;
  if (!t || !t.getCapabilities?.().torch) {
    stream.getTracks().forEach((x) => x.stop());
    merkeGehtNicht();
    return 'geht-nicht';
  }
  try {
    await t.applyConstraints({ advanced: [{ torch: true } as MediaTrackConstraintSet] });
  } catch {
    stream.getTracks().forEach((x) => x.stop());
    return 'fehler';
  }
  // Manche Geräte halten das Licht nur an, solange das Kamerabild läuft: unsichtbar abspielen.
  if (typeof MediaStream !== 'undefined' && stream instanceof MediaStream) {
    video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('aria-hidden', 'true');
    video.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:0;top:0';
    video.srcObject = stream;
    document.body.append(video);
    video.play().catch(() => undefined);
  }
  spur = t;
  t.addEventListener('ended', () => {
    if (spur === t) lichtAus();
  });
  melden();
  return 'an';
}

export function lichtAus() {
  const t = spur;
  spur = null;
  if (t) {
    try {
      t.applyConstraints({ advanced: [{ torch: false } as MediaTrackConstraintSet] }).catch(() => undefined);
    } catch {
      /* egal */
    }
    t.stop();
  }
  if (video) {
    video.srcObject = null;
    video.remove();
    video = null;
  }
  melden();
}
