import { expect, test, type Page } from '@playwright/test';

// Die Hauptwege durch Erascope, so wie jemand sie zum ersten Mal geht

/** Öffnet Erascope und wartet, bis die Karte steht; Fehler auf der Seite lassen den Test scheitern. */
async function open(page: Page, query = '') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?lang=de${query}`);
  await expect(page.locator('canvas').first()).toBeVisible();
  await expect(page.locator('.year-count')).toContainText(/Staaten/);
  return errors;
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
  await expect(page).toHaveURL(/zivi=rome/);
  expect(errors).toEqual([]);
});

test('Reiter im Panel: Klick und Pfeiltasten', async ({ page }) => {
  await open(page, '&jahr=117&zivi=rome');
  await expect(panelTitle(page)).toHaveText(/Römisches Reich/);
  const time = page.getByRole('tab', { name: 'Zeit' });
  await time.click();
  await expect(time).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toContainText('Lebenslauf');
  await time.press('ArrowLeft');
  await expect(page.getByRole('tab', { name: 'Steckbrief' })).toHaveAttribute('aria-selected', 'true');
});

test('Escape schließt das Panel', async ({ page }) => {
  await open(page, '&jahr=117&zivi=rome');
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
  await open(page, '&jahr=-3000');
  const year = page.locator('.year-num');
  const before = await year.textContent();
  await page.getByRole('button', { name: 'Abspielen' }).click();
  await expect(year).not.toHaveText(before ?? '');
  await page.getByRole('button', { name: 'Anhalten' }).click();
  const stopped = await year.textContent();
  await page.waitForTimeout(800);
  await expect(year).toHaveText(stopped ?? '');
});

test('Ein geteilter Link öffnet dieselbe Auswahl', async ({ page }) => {
  await open(page, '&jahr=1815&bezug=Q48314');
  await expect(panelTitle(page)).toHaveText(/Waterloo/);
  await expect(page.locator('.year-num')).toHaveText('1815');
});
