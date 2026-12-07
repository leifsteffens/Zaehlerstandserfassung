// Oberflächentest mit erfundenen Daten (testdaten/beispielpaket.json).
import { expect, test, type Download, type Page } from '@playwright/test';
import ExcelJS from 'exceljs';
import { unzipSync } from 'fflate';
import fs from 'node:fs';

const PAKET = 'testdaten/beispielpaket.json';
const FOTO = 'testdaten/zaehlerfoto.jpg';

async function tippe(page: Page, ziffern: string) {
  const block = page.getByRole('group', { name: 'Ziffernblock' });
  for (const c of ziffern) await block.getByRole('button', { name: c, exact: true }).click();
}

async function einrichten(page: Page) {
  await page.goto('/');
  await page.locator('[data-test=paket]').setInputFiles(PAKET);
  await page.getByRole('button', { name: /T\. Tester/ }).click();
  await expect(page.getByRole('heading', { name: 'Zählerablesung' })).toBeVisible();
}

test('Objekt ablesen: Foto, Hinweis bei Abweichung, Überlauf, Objekt fertig', async ({ page }) => {
  await einrichten(page);
  const naehe = page.locator('section', { has: page.getByRole('heading', { name: /In Ihrer Nähe/ }) });
  await expect(naehe.locator('.objekt-knopf').first()).toContainText('900.01');
  await expect(naehe.locator('.objekt-knopf').first()).toContainText('0 von 3 abgelesen');

  // Tipp 1: Objekt antippen, der erste offene Zähler erscheint
  await naehe.locator('.objekt-knopf').first().click();
  await expect(page.locator('.verbraucher')).toHaveText('Allgemeinstrom');
  await expect(page.locator('.nummer-ende')).toHaveText('3456');

  // 3.250 kWh, erwartet anteilig zum Ablesedatum (am 31.12. wären es 2.600): Hinweis „… % mehr“
  await tippe(page, '48460');
  await page.locator('#kamera-eingabe').setInputFiles(FOTO); // Tipp 2 (Kamera)
  await expect(page.getByText('Foto ist da')).toBeVisible();
  await page.getByRole('button', { name: 'Speichern' }).click(); // Tipp 3
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('Bitte Zählerstand prüfen.');
  await expect(dialog).toContainText(/Verbrauch 3\.250 kWh, erwartet etwa [\d.]+ kWh\. Das sind \d+ % mehr\./);
  await dialog.getByRole('button', { name: 'Stimmt so' }).click();

  // Zweiter Zähler kommt automatisch: nur Foto und Speichern
  await expect(page.locator('.verbraucher')).toHaveText('Wasser');
  await tippe(page, '2950');
  await page.locator('#kamera-eingabe').setInputFiles(FOTO);
  await expect(page.getByText('Foto ist da')).toBeVisible();
  await page.getByRole('button', { name: 'Speichern' }).click();

  // Zwischenzähler ohne Stellenzahl: 9.700 → 150, vier Stellen angenommen, automatisch
  await expect(page.locator('.verbraucher')).toHaveText('Zwischenzähler Heizungsstrom');
  await tippe(page, '150');
  await page.locator('#kamera-eingabe').setInputFiles(FOTO);
  await expect(page.getByText('Foto ist da')).toBeVisible();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'vier Stellen angenommen' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Objekt 900.01 ist vollständig.' })).toBeVisible();
});

test('Hinweis auf fehlende Zähler, Zählerwechsel, Übergabe, Daten bleiben erhalten', async ({ page }, info) => {
  await einrichten(page);
  await page.getByLabel('WI, Objekt oder Adresse').fill('900.02');
  const suche = page.locator('section', { has: page.getByRole('heading', { name: /Objekt suchen/ }) });
  await suche.locator('.objekt-knopf', { hasText: '900.02' }).click();

  // Geplanter Wechsel: zuerst die Frage
  await expect(page.getByRole('heading', { name: 'Wurde dieser Zähler getauscht?' })).toBeVisible();
  await page.getByRole('button', { name: /Nein, es ist noch der Zähler/ }).click();
  await tippe(page, '2400');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Ohne Foto speichern' }).click();

  // Wechsel 2026 schon erfolgt: startet direkt im Ablauf „Zählerwechsel“
  await expect(page.getByText('Zählerwechsel · Schritt 1 von 3')).toBeVisible();
  await expect(page.getByLabel('Nummer des alten Zählers')).toHaveValue('400001');

  // Objekt verlassen, obwohl ein Zähler fehlt
  await page.getByRole('button', { name: '‹ Start' }).click();
  const hinweis = page.getByRole('alertdialog');
  await expect(hinweis).toContainText('Objekt 900.02 ist noch nicht vollständig.');
  await expect(hinweis).toContainText('1 von 2 Zählern fehlt');
  await hinweis.getByRole('button', { name: 'Jetzt ablesen' }).click();

  // Wechsel: Endstand alt, neue Nummer (vorbelegt), Anfangsstand 124 (vorbelegt), aktueller Stand
  await expect(page.getByText('Zählerwechsel · Schritt 1 von 3')).toBeVisible();
  await tippe(page, '5600');
  await page.locator('#kamera-alt').setInputFiles(FOTO);
  await expect(page.getByText('Foto ist da')).toBeVisible();
  await page.getByRole('button', { name: 'Weiter zum neuen Zähler' }).click();
  await expect(page.getByLabel('Nummer des neuen Zählers')).toHaveValue('8PIP0000000002');
  await expect(page.locator('.standfeld-wert')).toHaveText('124');
  await page.getByRole('button', { name: 'Weiter zum aktuellen Stand' }).click();
  await tippe(page, '900');
  await page.locator('#kamera-neu').setInputFiles(FOTO);
  await expect(page.getByText('Foto ist da')).toBeVisible();
  await page.getByRole('button', { name: 'Speichern' }).click();
  // (5.600 − 5.480) + (900 − 124) = 896; erwartet anteilig etwa 817–875: kein Hinweis
  await expect(page.getByRole('heading', { name: /ist vollständig/ })).toBeVisible();

  // Daten bleiben nach dem Neuladen erhalten
  await page.reload();
  await expect(page.getByText('2 Ablesungen sind noch nicht ans Büro übergeben.')).toBeVisible();

  // Übergabe: Excel und Foto-ZIP als zwei Dateien
  await page.getByRole('button', { name: 'Ans Büro übergeben' }).click();
  await page.getByRole('button', { name: 'Dateien erstellen' }).click();
  const downloads: Download[] = [];
  page.on('download', (d) => downloads.push(d));
  await page.getByRole('button', { name: 'Dateien sichern' }).click();
  await expect.poll(() => downloads.length).toBe(2);
  const excel = downloads.find((d) => d.suggestedFilename().endsWith('.xlsx'))!;
  const zip = downloads.find((d) => d.suggestedFilename().endsWith('.zip'))!;
  expect(excel.suggestedFilename()).toMatch(/^Zaehlerablesung_TST_/);
  expect(zip.suggestedFilename()).toMatch(/^Fotos_TST_/);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(await excel.path());
  const ws = wb.worksheets[0];
  expect(ws.getRow(1).getCell(1).value).toBe('WI');
  expect(ws.getRow(1).getCell(18).value).toBe('Referenz');
  // gleiche Zeile wie in der Masterdatei: Zeile 5 = geplanter Wechsel, Zeile 6 = erfolgter Wechsel
  expect(ws.getRow(5).getCell(15).value).toBe(2400);
  expect(ws.getRow(5).getCell(34).value).toBe('Foto fehlt');
  expect(ws.getRow(6).getCell(15).value).toBe(900);
  expect(ws.getRow(6).getCell(18).value).toBe('900.02');
  expect(ws.getRow(6).getCell(28).value).toBe('400001'); // alte Zählernummer als Text
  expect(ws.getRow(6).getCell(21).value).toBe(896); // Verbrauch über den Wechsel
  expect(ws.getRow(3).getCell(10).value).toBe('0012 345/6'); // Zählernummer als Text
  expect(ws.getRow(2).getCell(19).value).toBe('offen');

  const inhalt = unzipSync(new Uint8Array(fs.readFileSync(await zip.path())));
  const namen = Object.keys(inhalt).filter((n) => n.endsWith('.jpg')).sort();
  expect(namen).toHaveLength(2);
  expect(namen[0]).toMatch(/^900\.02_400001_ohne-MaLo_2026-03-03\.jpg$/);
  expect(namen[1]).toMatch(/^900\.02_8PIP0000000002_ohne-MaLo_\d{4}-\d{2}-\d{2}\.jpg$/);
  for (const n of namen) expect(inhalt[n].length).toBeLessThan(250 * 1024);

  await expect(page.getByText(/Alle Ablesungen sind ans Büro übergeben|Dateien sichern|Noch einmal sichern/).first()).toBeVisible();
  await page.screenshot({ path: `test-results/uebergabe-${info.project.name}.png`, fullPage: true });
});
