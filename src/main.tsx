import '@fontsource-variable/inter';
import '@fontsource-variable/lexend';
import './styles.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { LANG, tx } from './lib/lang';
import { AppFailed, ErrorBoundary } from './ui/ErrorBoundary';

// Die Seite kommt englisch an; die erkannte Sprache gilt für Vorleser und Titel
document.documentElement.lang = LANG;
document.title = tx('Erascope – Atlas der Reiche und Zeiten', 'Erascope – Atlas of empires and eras');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary fallback={() => <AppFailed />}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
