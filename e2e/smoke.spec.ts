import { expect, test, type Page } from '@playwright/test';

// Die Hauptwege durch Erascope, so wie jemand sie zum ersten Mal geht

/**
 * Öffnet Erascope und wartet, bis die Karte steht; Fehler auf der Seite lassen den Test scheitern. Vor jeder Karte
 * steht der Startbildschirm, Escape führt an ihm vorbei (e2e/intro.spec.ts prüft ihn).
 */
async function open(page: Page, query = '') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?lang=de${query}`);
  await skipIntro(page);
  await expect(page.locator('canvas').first()).toBeVisible();
  await expect(page.locator('.year-count')).toContainText(/Staaten/);
  return errors;
}

async function skipIntro(page: Page) {
  // Hinter dem Dialog ist die App inert; Playwright sucht dort trotzdem, darum im Dialog
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Erascope' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.intro')).toHaveCount(0);
}

const panelTitle = (page: Page) => page.locator('.panel .panel-head h2');

test('Start: die Karte der Gegenwart', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('.year-num')).toHaveText('2024');
  expect(errors).toEqual([]);
});

test('Suche „Rom“ öffnet das Römische Reich', async ({ page }) => {
  const errors = await open(page);
  const search = page.getByRole('combobox');
  await search.click();
  await search.fill('Rom');
  await expect(page.getByRole('option').first()).toContainText('Römisches Reich');
  await search.press('Enter');
  await expect(panelTitle(page)).toHaveText(/Römisches Reich/);
  await expect(page).toHaveURL(/civ=rome/);
  expect(errors).toEqual([]);
});

test('Reiter im Panel: Klick und Pfeiltasten', async ({ page }) => {
  await open(page, '&year=117&civ=rome');
  await expect(panelTitle(page)).toHaveText(/Römisches Reich/);
  const time = page.getByRole('tab', { name: 'Zeit' });
  await time.click();
  await expect(time).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toContainText('Lebenslauf');
  await time.press('ArrowLeft');
  await expect(page.getByRole('tab', { name: 'Steckbrief' })).toHaveAttribute('aria-selected', 'true');
});

test('Escape schließt das Panel', async ({ page }) => {
  await open(page, '&year=117&civ=rome');
  await expect(panelTitle(page)).toBeVisible();
  await page.locator('canvas').first().focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('.panel')).toHaveCount(0);
});

test('Sprache wechseln und zurück', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('combobox')).toHaveAttribute('placeholder', /Search/);
  await page.getByRole('button', { name: 'Deutsch' }).click();
  await expect(page.getByRole('combobox')).toHaveAttribute('placeholder', /Suche/);
});

test('Abspielen und anhalten', async ({ page }) => {
  await open(page, '&year=-3000');
  const year = page.locator('.year-num');
  const before = await year.textContent();
  await page.getByRole('button', { name: 'Abspielen' }).click();
  await expect(year).not.toHaveText(before ?? '');
  await page.getByRole('button', { name: 'Anhalten' }).click();
  const stopped = await year.textContent();
  await page.waitForTimeout(800);
  await expect(year).toHaveText(stopped ?? '');
});

test('Ein geteilter Link öffnet dieselbe Auswahl, auch mit den alten deutschen Namen', async ({ page }) => {
  await open(page, '&jahr=1815&bezug=Q48314');
  await expect(panelTitle(page)).toHaveText(/Waterloo/);
  await expect(page.locator('.year-num')).toHaveText('1815');
});

test('Escape schließt das Panel auch nach einem Klick auf einen Reiter', async ({ page }) => {
  await open(page, '&year=117&civ=rome');
  await page.getByRole('tab', { name: 'Steckbrief' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.panel')).toHaveCount(0);
});

test('Ohne Verbindung: eine Meldung schon auf dem Startbildschirm und ein zweiter Versuch, der klappt', async ({
  page,
}) => {
  await page.route('**/data/polities.json', (route) => route.abort('internetdisconnected'));
  await page.goto('/?lang=de&year=2024');
  const alert = page.getByRole('dialog').getByRole('alert');
  await expect(alert).toContainText('Die Karte konnte nicht geladen werden');
  await expect(alert).toContainText('keine Verbindung');
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Zur Karte' })).toHaveCount(0);
  await page.unroute('**/data/polities.json');
  await alert.getByRole('button', { name: 'Noch einmal versuchen' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Zur Karte' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.year-count')).toContainText(/Staaten/);
});

test('Der Hinweis für den ersten Besuch: nicht bei geteilten Links, weg beim Suchen', async ({ page }) => {
  await open(page, '&year=117');
  await expect(page.locator('.hint')).toHaveCount(0);
  await page.evaluate(() => localStorage.clear());
  await page.goto('/?lang=de');
  await skipIntro(page);
  await expect(page.locator('.hint')).toBeVisible();
  await page.getByRole('combobox').click();
  await expect(page.locator('.hint')).toHaveCount(0);
});

test('Ohne Wikipedia: das Panel sagt es und bietet einen neuen Versuch an', async ({ page }) => {
  await page.route(/wikipedia\.org|wikidata\.org|wikimedia\.org/, (route) => route.abort('internetdisconnected'));
  await open(page, '&jahr=1815&bezug=Q48314');
  await expect(page.locator('.panel')).toContainText('Wikipedia ist gerade nicht erreichbar');
  await page.getByRole('tab', { name: 'Steckbrief' }).click();
  await expect(page.getByRole('tabpanel')).toContainText('Wikidata ist gerade nicht erreichbar');
  await expect(page.getByRole('tabpanel').getByRole('button', { name: 'Noch einmal versuchen' })).toBeVisible();
});

test('Zurück führt zur vorigen Auswahl', async ({ page }) => {
  await open(page, '&year=117&civ=rome');
  await expect(panelTitle(page)).toHaveText(/Römisches Reich/);
  const search = page.getByRole('combobox');
  await search.click();
  await search.fill('Schlacht bei Waterloo');
  await expect(page.getByRole('option').first()).toContainText('Waterloo');
  await search.press('Enter');
  await expect(panelTitle(page)).toHaveText(/Waterloo/);
  await expect(page).toHaveURL(/ref=Q48314/);
  await page.goBack();
  await expect(panelTitle(page)).toHaveText(/Römisches Reich/);
  await expect(page.locator('.year-num')).toHaveText('117');
});
