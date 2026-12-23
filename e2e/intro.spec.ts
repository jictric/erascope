import { expect, test, type Page } from '@playwright/test';

// Der Startbildschirm: bei jedem Laden und Neuladen, zwei Schritte, jeder Weg führt auf die Karte

const intro = (page: Page) => page.locator('.intro');
// Hinter dem Dialog ist die App inert; Playwright sucht dort trotzdem, darum im Dialog
const dialog = (page: Page) => page.getByRole('dialog');

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function toPick(page: Page) {
  await dialog(page).getByRole('button', { name: 'Starten' }).click();
  await expect(dialog(page).getByRole('heading', { name: 'In welches Jahr willst du?' })).toBeVisible();
}

test('Titel, Jahr eingeben, Los: die Karte im gewählten Jahr; nach dem Neuladen wieder der Titel', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?lang=de');
  await expect(dialog(page).getByRole('heading', { name: 'Erascope' })).toBeVisible();
  await toPick(page);
  await dialog(page).getByLabel('Jahr', { exact: true }).fill('1492');
  await dialog(page).getByRole('button', { name: 'Los' }).click();
  await expect(intro(page)).toHaveCount(0);
  await expect(page.locator('.year-num')).toHaveText('1492');
  await expect(page.locator('.year-count')).toContainText(/Staaten/);
  await expect(page.locator('.hint')).toContainText('Willkommen im Jahr 1492');
  await expect(page).toHaveURL(/year=1492/);

  await page.reload();
  await expect(dialog(page).getByRole('heading', { name: 'Erascope' })).toBeVisible();
  // Escape führt an ihm vorbei, die Karte steht, wo sie war
  await page.keyboard.press('Escape');
  await expect(intro(page)).toHaveCount(0);
  await expect(page.locator('.year-num')).toHaveText('1492');
  expect(errors).toEqual([]);
});

test('v. Chr. gilt für eine Zahl ohne Zusatz, ein falsches Jahr sagt es', async ({ page }) => {
  await page.goto('/?lang=de');
  await toPick(page);
  const field = dialog(page).getByLabel('Jahr', { exact: true });
  await field.fill('Rom');
  await dialog(page).getByRole('button', { name: 'Los' }).click();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('.intro-range')).toContainText('Gib ein Jahr ein');
  await field.fill('44');
  await dialog(page).getByRole('button', { name: 'v. Chr.', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Los' }).click();
  await expect(page.locator('.year-num')).toHaveText('44');
  await expect(page.locator('.year-era')).toHaveText('v. Chr.');
});

test('Ein Moment führt in sein Kapitel, auch wenn er gewählt wird, bevor die Karte geladen ist', async ({ page }) => {
  const errors = watchErrors(page);
  // Die Grenzen kommen langsam: Der Startbildschirm steht schon und nimmt die Wahl an
  await page.route('**/data/polities.json', async (route) => {
    await new Promise((r) => setTimeout(r, 2500));
    await route.continue();
  });
  await page.goto('/?lang=de');
  await toPick(page);
  await dialog(page)
    .getByRole('button', { name: /Rom ist am größten/ })
    .click();
  await expect(intro(page)).toHaveCount(0);
  await expect(page.locator('.caption')).toContainText('Rom ist am größten');
  await expect(page.locator('.year-num')).toHaveText('117');
  expect(errors).toEqual([]);
});

test('Geführte Tour beginnt beim ersten Kapitel und spielt', async ({ page }) => {
  await page.goto('/?lang=de');
  await toPick(page);
  await dialog(page).getByRole('button', { name: 'Geführte Tour' }).click();
  await expect(page.locator('.caption')).toContainText('Die Schrift entsteht');
  await expect(page.getByRole('button', { name: /Weiter|Anhalten/ }).first()).toBeVisible();
});

test('Geburtsjahr zeigt die eigene Lebenszeit', async ({ page }) => {
  await page.goto('/?lang=de');
  await toPick(page);
  await dialog(page).getByRole('button', { name: 'Was war, als du geboren wurdest?' }).click();
  const born = dialog(page).getByLabel('Dein Geburtsjahr');
  await born.fill('1850');
  await dialog(page).getByRole('button', { name: 'Zeigen' }).click();
  await expect(dialog(page).getByRole('alert')).toContainText('1900');
  await born.fill('2010');
  await dialog(page).getByRole('button', { name: 'Zeigen' }).click();
  await expect(page).toHaveURL(/born=2010/);
  await expect(page.locator('.year-num')).toHaveText('2010');
});

test('Suchen öffnet die Karte mit dem Suchfeld im Fokus', async ({ page }) => {
  await page.goto('/?lang=de');
  await toPick(page);
  await dialog(page).getByRole('button', { name: 'Suchen' }).click();
  await expect(page.getByRole('combobox')).toBeFocused();
});

test('Ein geteilter Link beginnt mit dem Titel, „Starten“ führt zu seiner Ansicht', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?lang=de&year=117&civ=rome');
  await expect(dialog(page).getByRole('heading', { name: 'Erascope' })).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Starten' }).click();
  await expect(intro(page)).toHaveCount(0);
  await expect(page.locator('.panel .panel-head h2')).toHaveText(/Römisches Reich/);
  await expect(page.locator('.year-num')).toHaveText('117');

  // Das Logo holt den Titel zurück; von dort geht es zur Frage nach dem Jahr oder zurück zur Karte
  await page.getByRole('button', { name: 'Erascope' }).click();
  await toPick(page);
  await dialog(page).getByRole('button', { name: 'Zurück zur Karte' }).click();
  await expect(intro(page)).toHaveCount(0);
  await expect(page.locator('.year-num')).toHaveText('117');

  // Wer neu lädt, hat die Ansicht schon gesehen: „Starten“ fragt nach dem Jahr
  await page.reload();
  await toPick(page);
  expect(errors).toEqual([]);
});

test('Sprache wechseln auf der Karte: Sie bleibt, ohne Titel davor', async ({ page }) => {
  await page.goto('/?lang=de&year=1492');
  await page.keyboard.press('Escape');
  await expect(intro(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('.year-count')).toContainText(/states/);
  await expect(intro(page)).toHaveCount(0);
  await expect(page.locator('.year-num')).toHaveText('1492');
});

test('Sprache wechseln auf dem Titel: Er bleibt, nun auf Englisch', async ({ page }) => {
  await page.goto('/?lang=de');
  await dialog(page).getByRole('button', { name: 'English' }).click();
  await expect(dialog(page).getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  await expect(dialog(page).getByText('World history on one map, year by year')).toBeVisible();
});
