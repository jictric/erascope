import { LANG, switchLang, tx } from '../lib/lang';

/** Wechselt zwischen Deutsch und Englisch; zeigt die Sprache, in die es geht. */
export function LangSwitch({ className = 'lang-switch' }: { className?: string }) {
  const other = LANG === 'de' ? 'en' : 'de';
  return (
    <button
      type="button"
      className={className}
      lang={other}
      title={tx('Sprache: Deutsch. Auf Englisch umschalten', 'Language: English. Switch to German')}
      onClick={() => switchLang(other)}
    >
      <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
        <path
          d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9s1.3-6.4 3.8-9Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
      </svg>
      {other === 'en' ? 'English' : 'Deutsch'}
    </button>
  );
}
