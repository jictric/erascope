// Ein Suchfeld für alles. Niemand kennt die Jahre, darum sucht man nach dem Ding (ROADMAP, Vision).
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Polity } from '../lib/data';
import { epochKind, epochSpan } from '../lib/epochs';
import { find, type Found } from '../lib/find';
import { KIND_NAMES, t } from '../lib/history';
import { tx } from '../lib/lang';
import { formatSpan, formatWhen, formatYear } from '../lib/year';
import { KindIcon, type IconKind } from '../ui/KindIcon';

interface Props {
  polities: Map<string, Polity>;
  onPick: (found: Found) => void;
  /** Handy: Das Feld öffnet sich auf Knopfdruck und bekommt sofort den Fokus. */
  autoFocus?: boolean;
  /** Handy: Escape im leeren Feld schließt die Suche wieder. */
  onClose?: () => void;
}

/** Was eine Trefferzeile zeigt. */
export function describeFound(f: Found): { kind: IconKind; title: string; sub: string } {
  switch (f.type) {
    case 'year':
      return { kind: 'year', title: formatYear(f.year), sub: tx('Zu diesem Jahr springen', 'Jump to this year') };
    case 'life':
      return {
        kind: 'life',
        title: tx(`Geboren ${f.born}`, `Born in ${f.born}`),
        sub: tx('Was seitdem geschah, ein Leben lang', 'What happened since, over a lifetime'),
      };
    case 'epoch':
      return { kind: 'epoch', title: t(f.epoch.name), sub: `${epochKind(f.epoch)} · ${epochSpan(f.epoch)}` };
    case 'civ':
      return {
        kind: 'civ',
        title: t(f.civ.name),
        sub: `${tx('Zivilisation', 'Civilization')} · ${formatSpan(f.civ.from, f.civ.to, f.civ.approx)}`,
      };
    case 'phase':
      return {
        kind: 'civ',
        title: t(f.phase.name),
        sub: `${t(f.civ.name)} · ${formatSpan(f.phase.from, f.phase.to, f.phase.approx)}`,
      };
    case 'ref':
      return {
        kind: f.ref.kind,
        title: t(f.ref.name),
        // Aus Wikidata übernommene Einträge haben nicht immer einen Ortsnamen
        sub: [t(KIND_NAMES[f.ref.kind]), t(f.ref.place), formatWhen(f.ref.when, f.ref.approx)]
          .filter(Boolean)
          .join(' · '),
      };
    case 'polity':
      return {
        kind: 'polity',
        title: f.polity.label,
        sub: `${f.polity.relation ? tx('Beziehung', 'Relation') : tx('Staat', 'State')} · ${formatSpan(f.polity.from, f.polity.to)}`,
      };
  }
}

const EXAMPLES = [
  tx('Pyramiden', 'Pyramids'),
  tx('Mittelalter', 'Middle Ages'),
  'Maya',
  '1492',
  tx('geboren 1990', 'born 1990'),
];

export function SearchBox({ polities, onPick, autoFocus, onClose }: Props) {
  const [query, setQuery] = useState('');
  // Auf dem Handy öffnet die Suche schon fokussiert: Dann stehen die Beispiele gleich da
  const [open, setOpen] = useState(Boolean(autoFocus));
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const results = useMemo(() => find(query, polities.values()), [query, polities]);

  useEffect(() => setActive(0), [query]);

  // „/“ springt ins Suchfeld, wie auf vielen Seiten
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pick = (f: Found) => {
    onPick(f);
    setQuery('');
    setOpen(false);
    inputRef.current?.blur();
  };

  const showList = open && query.trim() !== '';
  const optionId = (i: number) => `${listId}-opt-${i}`;

  return (
    <div className="search" role="search">
      <div className="search-field card">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className="search-icon">
          <path
            d="M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15ZM16 16l5 5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label={tx(
            'Suche nach Zivilisationen, Reichen, Bauwerken, Personen, Ereignissen oder Jahren',
            'Search for civilizations, empires, buildings, people, events or years',
          )}
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && results.length ? optionId(active) : undefined}
          placeholder={tx('Suche: Rom, Mittelalter, 1492 …', 'Search: Rome, Middle Ages, 1492 …')}
          value={query}
          autoFocus={autoFocus}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              if (!results.length) return;
              const d = e.key === 'ArrowDown' ? 1 : -1;
              setActive((i) => (i + d + results.length) % results.length);
              setOpen(true);
            } else if (e.key === 'Enter') {
              if (results[active]) pick(results[active]);
            } else if (e.key === 'Escape') {
              if (query) setQuery('');
              else if (onClose) onClose();
              else inputRef.current?.blur();
            }
          }}
        />
        {query && (
          <button
            type="button"
            className="search-clear"
            aria-label={tx('Suche leeren', 'Clear search')}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>

      {open && !query.trim() && (
        <div className="search-drop card search-examples">
          <span>{tx('Zum Beispiel', 'For example')}</span>
          {EXAMPLES.map((x) => (
            <button
              key={x}
              type="button"
              // Vor dem Blur des Felds greifen, sonst schließt sich die Liste vorher
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setQuery(x);
                inputRef.current?.focus();
              }}
            >
              {x}
            </button>
          ))}
        </div>
      )}

      <ul id={listId} role="listbox" className="search-drop card search-list" hidden={!showList}>
        {showList && !results.length && (
          <li className="search-none">
            {tx(
              'Nichts gefunden. Versuch einen anderen Namen oder ein Jahr.',
              'Nothing found. Try another name or a year.',
            )}
          </li>
        )}
        {showList &&
          results.map((f, i) => {
            const d = describeFound(f);
            return (
              <li
                key={`${f.type}-${d.title}-${d.sub}`}
                id={optionId(i)}
                role="option"
                aria-selected={i === active}
                className={i === active ? 'is-active' : undefined}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(f)}
              >
                <span className="kind-badge" data-kind={d.kind}>
                  <KindIcon kind={d.kind} />
                </span>
                <span className="grow">
                  {d.title}
                  <small>{d.sub}</small>
                </span>
              </li>
            );
          })}
      </ul>
    </div>
  );
}
