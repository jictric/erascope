// Kartenstile: alle Farben und Schriften der Karte an einer Stelle. „Clear“ ist die Vorgabe, in den Farben der
// Handschrift „Atlas für alle“ (PLAN.md, M2), „Atlas“ der alte
// Kartenlook mit Papier und Serifen, „Night“ die dunkle Fassung. Ein Wechsel zeichnet die Karte sofort neu
// und merkt sich die Wahl. Die Farben der Bedienelemente stehen als CSS-Variablen in styles.css; dort setzt
// `data-style` am Wurzelelement, was ein Stil außerhalb der Karte ändert.

import type { Text } from './lib/history';

/** Schrift der Bedienelemente und der Ströme. */
export const FONT = '"Inter Variable", Inter, system-ui, sans-serif';

export type StyleId = 'clear' | 'atlas' | 'night';

export interface Fill {
  fill: string;
  stroke: string;
  strokeWidth: number;
  strokeAlpha: number;
}

export interface MapStyle {
  id: StyleId;
  name: Text;
  /** Blau ist für Wasser reserviert: kein Staatston darf blau sein. */
  sea: string;
  land: string;
  /** Etiketten: große und ausgewählte Staaten, die übrigen. */
  ink: string;
  inkSoft: string;
  /** Umriss bei Hover und Auswahl. */
  outline: string;
  /** Grenze zwischen mittleren und kleinen Staaten, Ring um Punkte und um die Auswahl. */
  halo: string;
  /** Lichthof um Etiketten. */
  labelHalo: string;
  /** Gestrichelte Umrisse von Bündnissen und Oberherrschaften. */
  relation: string;
  labelFont: string;
  /** Laufweite der Versalien-Etiketten. */
  capsSpacing: string;
  /** Flächenfarbe je Ton, wie sie Listen und Ströme neben der Karte zeigen. */
  pale: string[];
  /** Kräftige Fassung derselben Töne für Umrisse großer und Flächen kleiner Staaten. */
  strong: string[];
  /** Gewichtsausgleich: große Staaten blass mit farbigem Umriss, kleine kräftig. */
  fill: (tone: number, size: 'big' | 'mid' | 'small') => Fill;
}

/** Mischt zwei Farben, t = 0 ergibt a, t = 1 ergibt b. */
export function mix(a: string, b: string, t: number): string {
  const p = parseInt(a.slice(1), 16);
  const q = parseInt(b.slice(1), 16);
  const ch = (shift: number) =>
    Math.round(((p >> shift) & 255) + (((q >> shift) & 255) - ((p >> shift) & 255)) * t)
      .toString(16)
      .padStart(2, '0');
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

/** Mischt eine Farbe mit Weiß, t = 0 lässt sie unverändert, t = 1 ergibt Weiß. */
export const tint = (hex: string, t: number): string => mix(hex, '#ffffff', t);

const CLEAR_PALE = ['#D6E08C', '#FFC48A', '#9FDF9F', '#FFA9B5', '#CBB5FF', '#FFDC73', '#8EDCD1', '#F0C69A'];
const CLEAR_STRONG = ['#7A8C17', '#E8741A', '#2FA34F', '#DE4763', '#7B57E0', '#D9A40F', '#13A394', '#B8702F'];

const CLEAR: MapStyle = {
  id: 'clear',
  name: { de: 'Clear', en: 'Clear' },
  sea: '#D6E9F2',
  land: '#EEE8DA',
  ink: '#1F2933',
  inkSoft: '#3E4C59',
  outline: '#1F2933',
  halo: '#FFFFFF',
  labelHalo: 'rgba(255,255,255,0.92)',
  relation: 'rgba(31,41,51,0.45)',
  labelFont: FONT,
  capsSpacing: '1px',
  pale: CLEAR_PALE,
  strong: CLEAR_STRONG,
  fill: (tone, size) =>
    size === 'big'
      ? { fill: tint(CLEAR_PALE[tone], 0.5), stroke: CLEAR_STRONG[tone], strokeWidth: 1.2, strokeAlpha: 0.8 }
      : size === 'mid'
        ? { fill: CLEAR_PALE[tone], stroke: '#FFFFFF', strokeWidth: 0.9, strokeAlpha: 1 }
        : { fill: tint(CLEAR_STRONG[tone], 0.3), stroke: '#FFFFFF', strokeWidth: 0.8, strokeAlpha: 1 },
};

// Atlas: Papier statt Weiß, Aquarelltöne, sepiafarbene Schrift mit Serifen. Das Meer bleibt ein gedecktes Blaugrün.
const PAPER = '#F6EEDA';
const ATLAS_LAND = '#ECE2C6';
const ATLAS_PALE = ['#D5D39A', '#EDC496', '#B9D4A0', '#E6B3A9', '#CCBBDA', '#ECD48F', '#A9CFBF', '#DBBE99'];
const ATLAS_STRONG = ['#6B7A2A', '#B5652A', '#3F7A44', '#A3424C', '#67508F', '#A27F22', '#36786C', '#875A36'];

const ATLAS: MapStyle = {
  id: 'atlas',
  name: { de: 'Atlas', en: 'Atlas' },
  sea: '#CBDAD4',
  land: ATLAS_LAND,
  ink: '#2F261B',
  inkSoft: '#56473A',
  outline: '#3A2E20',
  halo: PAPER,
  labelHalo: 'rgba(246,238,218,0.92)',
  relation: 'rgba(58,46,32,0.45)',
  labelFont: 'Georgia, "Iowan Old Style", "Times New Roman", serif',
  capsSpacing: '1.6px',
  pale: ATLAS_PALE,
  strong: ATLAS_STRONG,
  fill: (tone, size) =>
    size === 'big'
      ? {
          fill: mix(ATLAS_PALE[tone], ATLAS_LAND, 0.45),
          stroke: ATLAS_STRONG[tone],
          strokeWidth: 1.3,
          strokeAlpha: 0.85,
        }
      : size === 'mid'
        ? { fill: ATLAS_PALE[tone], stroke: PAPER, strokeWidth: 0.9, strokeAlpha: 1 }
        : { fill: mix(ATLAS_STRONG[tone], ATLAS_LAND, 0.25), stroke: PAPER, strokeWidth: 0.8, strokeAlpha: 1 },
};

// Night: dunkles Meer, die Staaten als gedämpfte Töne derselben Farben, helle Schrift mit dunklem Lichthof
const NIGHT_SEA = '#0C111C';
const NIGHT_STRONG = CLEAR_STRONG.map((c) => mix(c, '#FFFFFF', 0.18));
const NIGHT_PALE = CLEAR_STRONG.map((c) => mix(c, NIGHT_SEA, 0.38));

const NIGHT: MapStyle = {
  id: 'night',
  name: { de: 'Nacht', en: 'Night' },
  sea: NIGHT_SEA,
  land: '#1F2833',
  ink: '#F5F7FA',
  inkSoft: '#CBD2D9',
  outline: '#F5F7FA',
  halo: NIGHT_SEA,
  labelHalo: 'rgba(12,17,28,0.9)',
  relation: 'rgba(203,210,217,0.45)',
  labelFont: FONT,
  capsSpacing: '1.2px',
  pale: NIGHT_PALE,
  strong: NIGHT_STRONG,
  fill: (tone, size) =>
    size === 'big'
      ? {
          fill: mix(CLEAR_STRONG[tone], NIGHT_SEA, 0.62),
          stroke: NIGHT_STRONG[tone],
          strokeWidth: 1.2,
          strokeAlpha: 0.9,
        }
      : size === 'mid'
        ? { fill: NIGHT_PALE[tone], stroke: NIGHT_SEA, strokeWidth: 0.9, strokeAlpha: 1 }
        : { fill: NIGHT_STRONG[tone], stroke: NIGHT_SEA, strokeWidth: 0.8, strokeAlpha: 1 },
};

export const STYLES: MapStyle[] = [CLEAR, ATLAS, NIGHT];
export const TONES = CLEAR_PALE.length;

/** Ab dieser Fläche (km²) gilt ein Staat als groß: blasse Fläche, farbiger Umriss. */
export const BIG_AREA = 1_000_000;
/** Ab dieser Fläche (km²) mittel: Grundton mit heller Grenze. Darunter klein: kräftiger Ton. */
export const MID_AREA = 150_000;
/** Unter dieser Bildschirmfläche (px²) wird ein Staat als Punkt gezeigt. */
export const DOT_AREA_PX = 40;
export const DOT_RADIUS = 3.6;

const KEY = 'erascope:style';

function stored(): StyleId | null {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    return STYLES.some((s) => s.id === v) ? (v as StyleId) : null;
  } catch {
    return null;
  }
}

let current: MapStyle = STYLES.find((s) => s.id === stored()) ?? CLEAR;
const listeners = new Set<() => void>();

function mark(): void {
  if (typeof document !== 'undefined') document.documentElement.dataset.style = current.id;
}
mark();

/** Der gewählte Kartenstil. */
export const mapStyle = (): MapStyle => current;

/** Wählt einen Stil, merkt ihn sich und sagt allen Bescheid, die neu zeichnen müssen. */
export function setMapStyle(id: StyleId): void {
  const next = STYLES.find((s) => s.id === id);
  if (!next || next === current) return;
  current = next;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // ohne Speicher gilt die Wahl bis zum Neuladen
  }
  mark();
  listeners.forEach((f) => f());
}

export function subscribeStyle(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** Fläche, Umriss und Strichstärke eines Staats nach seiner echten Fläche. */
export function fillFor(tone: number, areaKm2: number, style: MapStyle = current): Fill {
  return style.fill(tone % TONES, areaKm2 >= BIG_AREA ? 'big' : areaKm2 >= MID_AREA ? 'mid' : 'small');
}

/** Farbe für Farbfelder in Listen, passend zur Fläche auf der Karte. */
export function swatchFor(tone: number, style: MapStyle = current): string {
  return style.pale[tone % TONES];
}

/** Kräftige Fassung eines Tons: Linie im Lebenslauf, Punkte auf der Karte. */
export function strongFor(tone: number, style: MapStyle = current): string {
  return style.strong[tone % TONES];
}
