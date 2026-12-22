// Bausteine des Panels für Zivilisationen, Staaten und Bezugspunkte, nach dem Muster bekannter Kartenanwendungen:
// Titelbild, Kopf, eine Zeile Aktionen, darunter Reiter (Überblick, Steckbrief, Zeit, Bilder). Jede Angabe steht
// als gleiche Zeile da, jede Aktion als gleicher Knopf.
import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { tx } from '../lib/lang';
import { formatYear } from '../lib/year';

export type TabId = 'overview' | 'facts' | 'time' | 'images';

export interface DetailTab {
  id: TabId;
  label: string;
  count?: number;
  content: ReactNode;
}

/** Reiter mit Tastatur wie üblich: Pfeile wechseln, Pos1 und Ende springen an die Ränder. */
export function DetailTabs({ tabs, label }: { tabs: DetailTab[]; label: string }) {
  const [active, setActive] = useState<TabId>('overview');
  const current = tabs.find((x) => x.id === active) ?? tabs[0];
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    // Vom Reiter aus, der den Fokus hat; das ist sonst immer der gewählte
    const focused = tabs.findIndex((x) => x.id === (e.target as HTMLElement).dataset.tab);
    const i = focused >= 0 ? focused : tabs.indexOf(current);
    const next =
      e.key === 'ArrowRight'
        ? tabs[(i + 1) % tabs.length]
        : e.key === 'ArrowLeft'
          ? tabs[(i - 1 + tabs.length) % tabs.length]
          : e.key === 'Home'
            ? tabs[0]
            : e.key === 'End'
              ? tabs[tabs.length - 1]
              : undefined;
    if (!next) return;
    e.preventDefault();
    e.stopPropagation();
    setActive(next.id);
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-tab="${next.id}"]`)?.focus();
  };
  return (
    <>
      <div className="detail-tabs" role="tablist" aria-label={label} onKeyDown={onKey}>
        {tabs.map((x) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            id={`tab-${x.id}`}
            data-tab={x.id}
            aria-selected={x === current}
            aria-controls={`tabpanel-${x.id}`}
            tabIndex={x === current ? 0 : -1}
            onClick={() => setActive(x.id)}
          >
            {x.label}
            {x.count !== undefined && <span className="detail-tab-count">{x.count}</span>}
          </button>
        ))}
      </div>
      <div className="detail-body" role="tabpanel" id={`tabpanel-${current.id}`} aria-labelledby={`tab-${current.id}`}>
        {current.content}
      </div>
    </>
  );
}

export function Actions({ children }: { children: ReactNode }) {
  return <div className="detail-actions">{children}</div>;
}

const ICONS = {
  // Uhr mit Pfeil: zu einem Jahr springen
  jump: 'M12 7v5l3 2M3.5 12a8.5 8.5 0 1 0 2.5-6M3 3v4h4',
  // Ort
  place:
    'M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11zM12 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z',
  // Gipfel
  peak: 'M3 19l6-9 4 5 3-4 5 8z',
};

export function ActionButton({
  icon,
  primary,
  onClick,
  children,
}: {
  icon: keyof typeof ICONS;
  primary?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className={`detail-action${primary ? ' is-primary' : ''}`} onClick={onClick}>
      <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d={ICONS[icon]}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {children}
    </button>
  );
}

export interface InfoRow {
  label: string;
  value: ReactNode;
  /** Farbe des Staats oder der Zivilisation vor dem Wert. */
  swatch?: string;
  /** Der Wert führt woandershin: Er ist ein Link mit Pfeil. */
  onClick?: () => void;
}

/** Angaben als Zeilen: Name links, Wert rechts; ein Wert mit Ziel ist ein Link. */
export function InfoRows({ rows }: { rows: InfoRow[] }) {
  if (!rows.length) return null;
  return (
    <dl className="info-rows">
      {rows.map((r) => (
        <div key={r.label}>
          <dt>{r.label}</dt>
          <dd>
            {r.onClick ? (
              <button type="button" className="info-link" onClick={r.onClick}>
                {r.swatch && <span className="swatch" style={{ background: r.swatch }} />}
                <span>{r.value}</span>
                <span className="info-chevron" aria-hidden="true">
                  ›
                </span>
              </button>
            ) : (
              <>
                {r.swatch && <span className="swatch" style={{ background: r.swatch }} />}
                {r.value}
              </>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Wie es im gewählten Jahr dasteht: der Bezug zwischen Karte und Eintrag. */
export function NowBox({ year, title, text }: { year: number; title?: string; text: string }) {
  return (
    <div className="panel-now-box">
      <span className="panel-now-label">{tx(`Im Jahr ${formatYear(year)}`, `In ${formatYear(year)}`)}</span>
      {title && <strong>{title}</strong>}
      <p>{text}</p>
    </div>
  );
}

export function Lead({ children }: { children: ReactNode }) {
  return <p className="detail-lead">{children}</p>;
}
