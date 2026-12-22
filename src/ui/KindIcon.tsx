// Ein Symbol je Art: Die Art zeigt sich an Form und Farbe, nie an der Größe (ROADMAP, „Big and small“).
import type { RefKind } from '../lib/history';

export type IconKind = RefKind | 'civ' | 'polity' | 'year' | 'place' | 'life' | 'epoch';

const PATHS: Record<IconKind, string> = {
  // Tempel mit Säulen
  building: 'M3 20h18M5 10h14M12 3.5 20 8.5H4ZM7 10v7.5M12 10v7.5M17 10v7.5',
  person: 'M12 11.5a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5ZM5 20.5c.6-3.7 3.4-6 7-6s6.4 2.3 7 6',
  // Glühbirne
  invention: 'M9.5 18h5M10.5 21h3M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z',
  // Stern
  event: 'M12 3.5l2.5 5.3 5.8.7-4.3 4 1.1 5.7-5.1-2.9-5.1 2.9 1.1-5.7-4.3-4 5.8-.7Z',
  // Krone
  civ: 'M4 18.5h16M5 18.5 3.5 8l5 4 3.5-6.5 3.5 6.5 5-4L19 18.5',
  // Landkarte
  polity: 'M3.5 6.5 9 4.5l6 2 5.5-2v13l-5.5 2-6-2-5.5 2ZM9 4.5v13M15 6.5v13',
  // Uhr
  year: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7.5V12l3 2',
  // Stecknadel
  place: 'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11ZM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  // Sanduhr: eine Zeitspanne, wie die Uhr ein Zeitpunkt
  epoch:
    'M6.5 3h11M6.5 21h11M8 3v3.2c0 2.2 4 3.4 4 5.8s-4 3.6-4 5.8V21M16 3v3.2c0 2.2-4 3.4-4 5.8s4 3.6 4 5.8V21M9.5 19.5h5',
  // Geburtstagskuchen mit Kerze
  life: 'M4 20.5h16M5.5 20.5v-6.5a1.5 1.5 0 0 1 1.5-1.5h10a1.5 1.5 0 0 1 1.5 1.5v6.5M5.5 16.5c1.6 0 1.6-1 3.25-1s1.6 1 3.25 1 1.6-1 3.25-1 1.6 1 3.25 1M12 12.5v-3M12 6.5c.9 0 1.4-.6 1.4-1.3C13.4 4.3 12 3 12 3s-1.4 1.3-1.4 2.2c0 .7.5 1.3 1.4 1.3Z',
};

export function KindIcon({ kind, size = 14 }: { kind: IconKind; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="kind-icon">
      <path
        d={PATHS[kind]}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
