// Die Weltkarten hinter dem Startbildschirm und auf seinen Momentkarten: sechs Jahre ohne Beschriftung, als WebP
// nach public/intro/. Der Startbildschirm steht, bevor die Kartendaten da sind, darum sind es fertige Bilder.
// Braucht einen laufenden Server (npm run dev oder vite preview) und das installierte Chrome. Neu erzeugen, wenn
// sich die Farben der Karte ändern.
//
//   node scripts/intro-maps.mjs [--url=http://localhost:5173]
/* global document, getComputedStyle, CanvasRenderingContext2D */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback;
const BASE = arg('url', 'http://localhost:5173');
const OUT = 'public/intro';
/** Dieselben Jahre wie in src/intro/moments.ts. */
const YEARS = [117, 1206, 1492, 1914, 2024, -2570];
const QUALITY = 0.8;
/** Das fertige Bild, im Seitenverhältnis eines Laptops. */
const W = 1440;
const H = 900;
/** Gezeichnet wird größer, damit der Ausschnitt um die Welt beim Verkleinern scharf bleibt. */
const VIEW = { width: 1800, height: 1300 };
/** Rand um die Landmassen, als Anteil ihrer Breite; negativ schneidet er Pazifik weg, damit die Kontinente groß sind. */
const MARGIN = -0.05;

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
/** Der Ausschnitt gilt für alle Jahre, damit beim Überblenden nichts springt. */
let crop = null;
for (const year of YEARS) {
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1 });
  await context.addInitScript(() => {
    localStorage.setItem('erascope:intro-seen', '1');
    localStorage.setItem('erascope:hint-seen', '1');
    localStorage.setItem('erascope:moments', 'off');
    localStorage.setItem('erascope:style', 'clear');
    // Ohne Namen: Die Bilder gelten für beide Sprachen und liegen ohnehin unter Text
    CanvasRenderingContext2D.prototype.fillText = () => {};
    CanvasRenderingContext2D.prototype.strokeText = () => {};
  });
  const page = await context.newPage();
  await page.goto(`${BASE}/?lang=en&year=${year}`);
  // Der Startbildschirm steht vor jeder Karte
  await page.locator('.intro').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.intro').waitFor({ state: 'detached' });
  await page.locator('.year-count').waitFor();
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(800);
  // Ganz hinaus: Die App passt sonst den Ausschnitt an die Staaten des Jahres an
  await page.mouse.move(VIEW.width / 2, VIEW.height / 2);
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(1200);
  crop ??= await page.evaluate(
    ([w, h, margin]) => {
      const c = document.querySelector('canvas.map-canvas');
      const { data, width, height } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
      // Alles, was nicht Meer ist: die Farbe in der Ecke
      const sea = [data[0], data[1], data[2]];
      let x0 = width;
      let y0 = height;
      let x1 = 0;
      let y1 = 0;
      for (let y = 0; y < height; y += 2) {
        for (let x = 0; x < width; x += 2) {
          const i = (y * width + x) * 4;
          if (Math.abs(data[i] - sea[0]) + Math.abs(data[i + 1] - sea[1]) + Math.abs(data[i + 2] - sea[2]) < 24)
            continue;
          x0 = Math.min(x0, x);
          y0 = Math.min(y0, y);
          x1 = Math.max(x1, x);
          y1 = Math.max(y1, y);
        }
      }
      let cw = (x1 - x0) * (1 + 2 * margin);
      let ch = (cw * h) / w;
      if (ch < (y1 - y0) * (1 + 2 * margin)) {
        ch = (y1 - y0) * (1 + 2 * margin);
        cw = (ch * w) / h;
      }
      return { x: (x0 + x1) / 2 - cw / 2, y: (y0 + y1) / 2 - ch / 2, w: cw, h: ch };
    },
    [W, H, MARGIN],
  );
  const data = await page.evaluate(
    ([w, h, r, q]) => {
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ctx = out.getContext('2d');
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--sea');
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(document.querySelector('canvas.map-canvas'), r.x, r.y, r.w, r.h, 0, 0, w, h);
      return out.toDataURL('image/webp', q);
    },
    [W, H, crop, QUALITY],
  );
  const file = path.join(OUT, `${year}.webp`);
  fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
  console.log(file, `${Math.round(fs.statSync(file).size / 1024)} KB`);
  await context.close();
}
await browser.close();
