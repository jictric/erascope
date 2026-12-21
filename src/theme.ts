// Stil „Clear“: alle Farben und Schriften der Karte an einer Stelle, damit sich später weitere
// Kartenstile (zum Beispiel wieder der Atlas-Look) daneben stellen lassen.
// Die Farben der Bedienelemente stehen als CSS-Variablen in styles.css.

export const FONT = '"Inter Variable", Inter, system-ui, sans-serif';

/** Blau ist für Wasser reserviert: kein Staatston darf blau sein. */
export const SEA = '#EAF0F4';
export const LAND = '#DDD9D1';
export const INK = '#111827';
export const INK_SOFT = '#374151';
export const OUTLINE = '#1F2937';
export const HALO = '#FFFFFF';

/** Blasse Flächenfarben, je Index passend zu STRONG. */
export const PALE = ['#C9CF95', '#F4BC88', '#A9D6A1', '#EBA6AE', '#C6B4E6', '#F1D47F', '#93D2C9', '#DDB894'];
/** Kräftige Fassung derselben Töne für Umrisse großer und Flächen kleiner Staaten. */
export const STRONG = ['#7D8A2A', '#D9731F', '#3E9A4F', '#C8465A', '#7A55C2', '#C99A1C', '#1E9A8C', '#A8693A'];
export const TONES = PALE.length;

/** Ab dieser Fläche (km²) gilt ein Staat als groß: blasse Fläche, farbiger Umriss. */
export const BIG_AREA = 1_000_000;
/** Ab dieser Fläche (km²) mittel: Grundton mit weißer Grenze. Darunter klein: kräftiger Ton. */
export const MID_AREA = 150_000;
/** Unter dieser Bildschirmfläche (px²) wird ein Staat als Punkt gezeigt. */
export const DOT_AREA_PX = 40;
export const DOT_RADIUS = 3.6;

/** Mischt eine Farbe mit Weiß, t = 0 lässt sie unverändert, t = 1 ergibt Weiß. */
export function tint(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (c: number) =>
    Math.round(c + (255 - c) * t)
      .toString(16)
      .padStart(2, '0');
  return `#${ch(n >> 16)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

export interface Fill {
  fill: string;
  stroke: string;
  strokeWidth: number;
  strokeAlpha: number;
}

/**
 * Gewichtsausgleich: Große Staaten bekommen eine blasse Fläche und einen klaren farbigen Umriss,
 * kleine einen kräftigeren Ton, damit sie neben den Riesen nicht untergehen.
 */
export function fillFor(tone: number, areaKm2: number): Fill {
  if (areaKm2 >= BIG_AREA) return { fill: tint(PALE[tone], 0.5), stroke: STRONG[tone], strokeWidth: 1.2, strokeAlpha: 0.8 };
  if (areaKm2 >= MID_AREA) return { fill: PALE[tone], stroke: HALO, strokeWidth: 0.9, strokeAlpha: 1 };
  return { fill: tint(STRONG[tone], 0.3), stroke: HALO, strokeWidth: 0.8, strokeAlpha: 1 };
}

/** Farbe für Farbfelder in Listen, passend zur Fläche auf der Karte. */
export function swatchFor(tone: number): string {
  return PALE[tone % TONES];
}
