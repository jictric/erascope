// Misst, ob Erascope schnell genug ist: Übertragung bis zur ersten Karte, Zeit bis dahin, längste blockierende
// Aufgabe danach, Bildzeit beim Verschieben, Zoomen und Überfahren, Speicher. Liefert dist/ selbst aus, gepackt
// wie auf einem echten Server, und drosselt das Netz auf 20 Mbit und den Prozessor auf einen Schul-Laptop.
//
//   npm run build && node scripts/budget.mjs [--cpu=2] [--mbit=20] [--dpr=1] [--runs=1] [--strict]
//
// --strict beendet mit Fehlercode, wenn eine Grenze gerissen ist.
// page.evaluate und addInitScript laufen im Browser
/* global window */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback;
const CPU = Number(arg('cpu', '2'));
const MBIT = Number(arg('mbit', '20'));
const DPR = Number(arg('dpr', '1'));
const RUNS = Number(arg('runs', '1'));
const STRICT = process.argv.includes('--strict');
const DIST = path.resolve('dist');
const PORT = 4180;

/** Die Grenzen aus PLAN.md, „The bar for 1.0“. */
const BUDGET = { firstMap: 2500, longTask: 200, frame: 20, heap: 120 };

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('dist/ fehlt: erst npm run build');
  process.exit(1);
}

// --- Ein kleiner Server für dist/, mit gzip wie bei einem gewöhnlichen Hoster ---

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};
const PACK = new Set(['.html', '.js', '.css', '.json', '.svg']);
const packed = new Map();

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  let file = path.join(DIST, decodeURIComponent(url.pathname));
  if (!file.startsWith(DIST)) file = path.join(DIST, 'index.html');
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  const ext = path.extname(file);
  const headers = { 'content-type': TYPES[ext] ?? 'application/octet-stream', 'cache-control': 'no-store' };
  let body = fs.readFileSync(file);
  if (PACK.has(ext) && /gzip/.test(req.headers['accept-encoding'] ?? '')) {
    if (!packed.has(file)) packed.set(file, zlib.gzipSync(body, { level: 6 }));
    body = packed.get(file);
    headers['content-encoding'] = 'gzip';
  }
  headers['content-length'] = body.length;
  res.writeHead(200, headers);
  res.end(body);
});
await new Promise((ok) => server.listen(PORT, ok));

// --- Messen ---

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};
const pct = (xs, p) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0;
};
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

/**
 * Wie lange ein Bild steht, in dem die Karte neu gezeichnet wurde, solange `gesture` läuft: vom Anfang dieses
 * Bilds bis zum Anfang des nächsten. Bilder ohne Zeichnen zählen nicht, sonst drückten sie den Wert.
 */
async function frames(page, gesture) {
  await page.evaluate(() => {
    const w = window;
    w.__frames = [];
    w.__framing = true;
    let last = performance.now();
    const tick = (now) => {
      if (w.__drew) w.__frames.push(now - last);
      w.__drew = false;
      last = now;
      if (w.__framing) w.__raf(tick);
    };
    w.__raf(tick);
  });
  await gesture();
  await wait(100);
  return page.evaluate(() => {
    window.__framing = false;
    return window.__frames;
  });
}

async function measure(browser, query) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: DPR,
    locale: 'de-DE',
  });
  await context.addInitScript(() => {
    localStorage.setItem('erascope:hint-seen', '1');
    const w = window;
    w.__long = [];
    // Jedes Bild, in dem die Seite etwas tut, merkt sich das für frames()
    const raf = w.requestAnimationFrame.bind(w);
    w.__raf = raf;
    w.requestAnimationFrame = (cb) =>
      raf((t) => {
        w.__drew = true;
        cb(t);
      });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) w.__long.push({ start: e.startTime, ms: e.duration });
    }).observe({ type: 'longtask', buffered: true });
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 40,
    downloadThroughput: (MBIT * 1e6) / 8,
    uploadThroughput: (5 * 1e6) / 8,
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });

  await page.goto(`http://localhost:${PORT}/?lang=de${query ? `&${query}` : ''}`);
  await page.waitForFunction(() => performance.getEntriesByName('erascope:first-map').length > 0, null, {
    timeout: 90_000,
  });
  const first = await page.evaluate(() => {
    const mark = performance.getEntriesByName('erascope:first-map')[0].startTime;
    const res = performance.getEntriesByType('resource');
    const nav = performance.getEntriesByType('navigation')[0];
    const before = res.filter((r) => r.responseEnd <= mark);
    return {
      mark,
      bytes: before.reduce((s, r) => s + r.transferSize, nav?.transferSize ?? 0),
      files: before.length + 1,
    };
  });

  // Was nach der ersten Karte noch lädt (Bezugspunkte, Ortsnamen), soll die Seite nicht einfrieren
  await page.waitForLoadState('networkidle').catch(() => {});
  await wait(1500);
  // Die Karte steht hinter dem Startbildschirm; für die Gesten muss er weg
  if (await page.locator('.intro').count()) {
    await page.keyboard.press('Escape');
    await page.locator('.intro').waitFor({ state: 'detached' });
  }
  const long = await page.evaluate(() => window.__long);
  const before = long.filter((t) => t.start < first.mark);
  const after = long.filter((t) => t.start >= first.mark);

  const box = await page.locator('canvas.map-canvas').boundingBox();
  const cy = box.y + box.height / 2;

  // Zoomen mit dem Mausrad über Europa, bis etwa Faktor 4; bei Zoom 1 lässt sich die Welt nicht verschieben
  const ex = box.x + box.width * 0.52;
  const ey = box.y + box.height * 0.3;
  await page.mouse.move(ex, ey);
  const zoomIn = await frames(page, async () => {
    for (let i = 0; i < 12; i++) {
      await page.mouse.wheel(0, -100);
      await wait(20);
    }
  });
  // Verschieben: ziehen in kleinen Schritten wie eine Hand, hin und her
  const pan = await frames(page, async () => {
    await page.mouse.down();
    for (let i = 0; i < 60; i++) {
      await page.mouse.move(ex + Math.sin(i / 9) * 300, ey + 120 + Math.sin(i / 13) * 120);
      await wait(16);
    }
    await page.mouse.up();
  });
  // Überfahren: Jeder Staat unter dem Zeiger bekommt einen Umriss und einen Hinweis
  const hover = await frames(page, async () => {
    for (let i = 0; i < 60; i++) {
      await page.mouse.move(box.x + 300 + i * 14, cy + Math.sin(i / 6) * 150);
      await wait(16);
    }
  });
  await page.mouse.move(ex, ey);
  const zoomOut = await frames(page, async () => {
    for (let i = 0; i < 12; i++) {
      await page.mouse.wheel(0, 100);
      await wait(20);
    }
  });
  const zoom = [...zoomIn, ...zoomOut];

  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.send('Performance.enable');
  const { metrics } = await cdp.send('Performance.getMetrics');
  const heap = metrics.find((m) => m.name === 'JSHeapUsedSize').value / 2 ** 20;
  await context.close();

  // Das erste Bild einer Geste ist nicht aussagekräftig
  const trim = (xs) => xs.slice(1);
  return {
    firstMap: first.mark,
    kb: first.bytes / 1024,
    files: first.files,
    longBefore: Math.max(0, ...before.map((t) => t.ms)),
    longAfter: Math.max(0, ...after.map((t) => t.ms)),
    pan: trim(pan),
    zoom: trim(zoom),
    hover: trim(hover),
    heap,
  };
}

const browser = await chromium.launch({ channel: 'chrome' });
const results = [];
try {
  for (let i = 0; i < RUNS; i++) results.push(await measure(browser, ''));
} finally {
  await browser.close();
  server.close();
}

const best = (key) => Math.min(...results.map((r) => r[key]));
const all = (key) => results.flatMap((r) => r[key]);
const rows = [
  ['Übertragung bis zur Karte', `${Math.round(best('kb'))} KB in ${results[0].files} Dateien`, '', true],
  ['Erste Karte', `${Math.round(best('firstMap'))} ms`, `≤ ${BUDGET.firstMap} ms`, best('firstMap') <= BUDGET.firstMap],
  ['Längste Aufgabe davor', `${Math.round(best('longBefore'))} ms`, '', true],
  [
    'Längste Aufgabe danach',
    `${Math.round(best('longAfter'))} ms`,
    `≤ ${BUDGET.longTask} ms`,
    best('longAfter') <= BUDGET.longTask,
  ],
];
for (const [label, key] of [
  ['Verschieben', 'pan'],
  ['Zoomen', 'zoom'],
  ['Überfahren', 'hover'],
]) {
  const xs = all(key);
  const p90 = pct(xs, 0.9);
  rows.push([
    `Bild beim ${label}`,
    `Median ${median(xs).toFixed(1)} ms, 90 % ${p90.toFixed(1)} ms (${Math.round(1000 / median(xs))} fps, ${xs.length} Bilder)`,
    `90 % ≤ ${BUDGET.frame} ms`,
    p90 <= BUDGET.frame,
  ]);
}
rows.push(['JS-Speicher', `${Math.round(best('heap'))} MB`, `≤ ${BUDGET.heap} MB`, best('heap') <= BUDGET.heap]);

console.log(
  `\nErascope, Start, 1440×900 bei ${DPR}×, ${MBIT} Mbit, Prozessor ${CPU}× gedrosselt, ${RUNS} Lauf/Läufe\n`,
);
const w0 = Math.max(...rows.map((r) => r[0].length));
const w1 = Math.max(...rows.map((r) => r[1].length));
for (const [label, value, limit, ok] of rows)
  console.log(`${ok ? ' ' : '✗'} ${label.padEnd(w0)}  ${value.padEnd(w1)}  ${limit}`);
const failed = rows.filter((r) => !r[3]).length;
console.log(failed ? `\n${failed} Grenze(n) gerissen` : '\nAlle Grenzen gehalten');
if (STRICT && failed) process.exit(1);
