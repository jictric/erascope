// Bildschirmfotos der wichtigsten Ansichten in drei Größen und beiden Sprachen, zum Vergleich vor und nach einer
// Änderung. Braucht einen laufenden Server (npm run dev oder vite preview) und das installierte Chrome.
//
//   node scripts/shots.mjs [--url=http://localhost:5173] [--only=start,civ] [--size=laptop] [--lang=de] [--out=shots]
//
// Die Bilder landen in shots/<größe>-<sprache>-<ansicht>.png (von git ignoriert).
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback;
const list = (name) => arg(name, '')?.split(',').filter(Boolean);

const BASE = arg('url', 'http://localhost:5173');
const OUT = arg('out', 'shots');

const SIZES = {
  laptop: { viewport: { width: 1440, height: 900 } },
  tablet: { viewport: { width: 1024, height: 768 }, hasTouch: true },
  phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
};

/**
 * Ansicht: Adresse, dann optionale Schritte; panel = auf dem Handy das Sheet ganz öffnen. Ohne Adresse steht der
 * Startbildschirm davor: intro zeigt ihn (title oder pick), sonst wird er geschlossen.
 */
const VIEWS = [
  { id: 'intro', query: '', intro: 'title' },
  { id: 'intro-pick', query: '', intro: 'pick' },
  { id: 'start', query: '' },
  { id: 'search', query: '', steps: [['search', 'Rom']] },
  { id: 'civ', query: 'year=117&civ=rome', panel: true },
  { id: 'civ-time', query: 'year=117&civ=rome', panel: true, steps: [['tab', 'time']] },
  { id: 'polity', query: 'year=800&state=Frankish%20Kingdom', panel: true },
  { id: 'ref', query: 'year=1815&ref=Q48314', panel: true },
  { id: 'epoch', query: 'year=1200&epoch=mittelalter', panel: true },
  { id: 'life', query: 'year=1990&born=1990', panel: true },
  { id: 'place', query: 'year=1200&place=35.23,31.78', panel: true },
  { id: 'pyramids', query: 'year=-2560' },
  { id: 'streams', query: 'year=1500', steps: [['streams']] },
  { id: 'night', query: 'year=117', style: 'night' },
];

const only = list('only');
const sizes = list('size') ?? [];
const langs = list('lang') ?? [];
const views = VIEWS.filter((v) => !only?.length || only.includes(v.id));

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
let count = 0;

for (const [size, options] of Object.entries(SIZES)) {
  if (sizes.length && !sizes.includes(size)) continue;
  for (const lang of ['de', 'en']) {
    if (langs.length && !langs.includes(lang)) continue;
    for (const view of views) {
      const context = await browser.newContext({ ...options, locale: lang === 'de' ? 'de-DE' : 'en-GB' });
      // Der Hinweis für den ersten Besuch soll die Ansichten nicht verdecken, außer beim Start
      await context.addInitScript(
        ([style, hint]) => {
          if (style) localStorage.setItem('erascope:style', style);
          if (!hint) localStorage.setItem('erascope:hint-seen', '1');
        },
        [view.style ?? '', view.id === 'start'],
      );
      const page = await context.newPage();
      await page.goto(`${BASE}/?lang=${lang}${view.query ? `&${view.query}` : ''}`);
      if (view.intro) {
        if (view.intro === 'pick') await page.locator('.intro-start').click();
        await page.locator('.intro-progress.is-done').waitFor({ state: 'attached' });
        await page.waitForTimeout(view.intro === 'pick' ? 1200 : 700);
        const file = path.join(OUT, `${size}-${lang}-${view.id}.png`);
        await page.screenshot({ path: file });
        count++;
        process.stdout.write(`${file}\n`);
        await context.close();
        continue;
      }
      if (!view.query) {
        await page.locator('.intro').waitFor();
        await page.keyboard.press('Escape');
        await page.locator('.intro').waitFor({ state: 'detached' });
      }
      await page.locator('.year-count').waitFor();
      await page.waitForLoadState('networkidle').catch(() => {});
      const phone = size === 'phone';
      if (view.panel && phone) {
        await page.locator('.sheet-toggle').click();
        await page.waitForTimeout(500);
      }
      for (const [step, value] of view.steps ?? []) {
        if (step === 'search') {
          if (phone)
            await page
              .getByRole('button', { name: /Suche|Search/ })
              .first()
              .click();
          const box = page.getByRole('combobox');
          await box.click();
          await box.fill(value);
          await page.getByRole('option').first().waitFor();
        }
        if (step === 'tab') await page.locator(`[data-tab="${value}"]`).click();
        if (step === 'streams') {
          if (phone) await page.getByRole('button', { name: /^(Menü|Menu)$/ }).click();
          await page
            .getByRole('button', { name: /Zeitleiste|Timeline/ })
            .first()
            .click();
        }
      }
      await page.waitForLoadState('networkidle').catch(() => {});
      await page.waitForTimeout(1200);
      const file = path.join(OUT, `${size}-${lang}-${view.id}.png`);
      await page.screenshot({ path: file });
      count++;
      process.stdout.write(`${file}\n`);
      await context.close();
    }
  }
}
await browser.close();
console.log(`${count} Bilder in ${OUT}/`);
