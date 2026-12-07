// Oberflächentest mit erfundenen Daten (testdaten/beispielpaket.json).
import { expect, test, type Download, type Page } from '@playwright/test';
import ExcelJS from 'exceljs';
import fs from 'node:fs';

const PAKET = 'testdaten/beispielpaket.json';
const FOTO = 'testdaten/zaehlerfoto.jpg';

async function tippe(page: Page, ziffern: string) {
  const block = page.getByRole('group', { name: 'Ziffernblock' });
  for (const c of ziffern) await block.getByRole('button', { name: c, exact: true }).click();
}

/** Lädt alle Dateien, die ein Klick auslöst (ohne Teilen-Menü lädt die App jede Datei einzeln herunter). */
async function dateienSichern(page: Page, anzahl: number, klick: () => Promise<void>): Promise<Download[]> {
  const downloads: Download[] = [];
  const mitschreiben = (d: Download) => downloads.push(d);
  page.on('download', mitschreiben);
  await klick();
  await expect.poll(() => downloads.length).toBe(anzahl);
  await page.waitForTimeout(800); // keine weiteren Dateien
  page.off('download', mitschreiben);
  expect(downloads).toHaveLength(anzahl);
  return downloads;
}

/** Ersten Zähler von 900.01 mit Foto ablesen und zurück zum Start. */
async function einenZaehlerAblesen(page: Page) {
  await page.getByLabel('WI, Objekt oder Adresse').fill('900.01');
  const suche = page.locator('section', { has: page.getByRole('heading', { name: /Objekt suchen/ }) });
  await suche.locator('.objekt-knopf', { hasText: '900.01' }).click();
  await expect(page.locator('.verbraucher')).toHaveText('Allgemeinstrom');
  await tippe(page, '47640');
  await page.locator('#kamera-eingabe').setInputFiles(FOTO);
  await expect(page.getByText('Foto ist da')).toBeVisible();
  await page.getByRole('button', { name: 'Speichern' }).click();
  // je nach Datum des Testlaufs kann ein Hinweis zur Abweichung kommen
  const stimmt = page.getByRole('alertdialog').getByRole('button', { name: 'Stimmt so' });
  await stimmt.waitFor({ timeout: 1500 }).then(() => stimmt.click(), () => undefined);
  await expect(page.locator('.verbraucher')).toHaveText('Wasser');
  await page.getByRole('button', { name: '‹ Start' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Später' }).click();
  await expect(page.getByRole('heading', { name: 'Zählerablesung' })).toBeVisible();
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

  // Übergabe: die Excel-Datei und die Fotos als einzelne Dateien, keine ZIP
  await page.getByRole('button', { name: 'Ans Büro übergeben' }).click();
  await expect(page.getByLabel('Auch die Fotos mitgeben, die schon übergeben wurden')).toHaveCount(0);
  await page.getByRole('button', { name: 'Dateien erstellen' }).click();
  await expect(page.getByText(/Excel-Datei und 2 Fotos \([\d,]+ MB\)/)).toBeVisible();
  const erste = await dateienSichern(page, 3, () => page.getByRole('button', { name: 'Dateien sichern' }).click());
  expect(erste.filter((d) => d.suggestedFilename().endsWith('.zip'))).toHaveLength(0);
  const excel = erste.find((d) => d.suggestedFilename().endsWith('.xlsx'))!;
  expect(excel.suggestedFilename()).toMatch(/^Zaehlerablesung_TST_/);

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

  const fotos = erste.filter((d) => d.suggestedFilename().endsWith('.jpg'));
  const namen = fotos.map((d) => d.suggestedFilename()).sort();
  expect(namen[0]).toMatch(/^900\.02_400001_ohne-MaLo_2026-03-03\.jpg$/);
  expect(namen[1]).toMatch(/^900\.02_8PIP0000000002_ohne-MaLo_\d{4}-\d{2}-\d{2}\.jpg$/);
  expect(ws.getRow(6).getCell(34).value).toBe(namen[0]);
  expect(ws.getRow(6).getCell(35).value).toBe(namen[1]);
  for (const d of fotos) {
    const daten = fs.readFileSync(await d.path());
    expect(daten.length).toBeLessThan(250 * 1024);
    expect([daten[0], daten[1]]).toEqual([0xff, 0xd8]); // echtes JPG
  }
  await expect(page.getByRole('button', { name: 'Noch einmal sichern' })).toBeVisible();
  await page.screenshot({ path: `test-results/uebergabe-${info.project.name}.png`, fullPage: true });

  // Zweite Übergabe: Excel-Datei wieder vollständig, aber nur das neue Foto
  await page.getByRole('button', { name: '‹ Start' }).click();
  await expect(page.getByText('Alle Ablesungen sind ans Büro übergeben.')).toBeVisible();
  await einenZaehlerAblesen(page);
  await expect(page.getByText('1 Ablesung ist noch nicht ans Büro übergeben.')).toBeVisible();
  await page.getByRole('button', { name: 'Ans Büro übergeben' }).click();
  await expect(page.getByLabel('Auch die Fotos mitgeben, die schon übergeben wurden')).not.toBeChecked();
  await page.getByRole('button', { name: 'Dateien erstellen' }).click();
  await expect(page.getByText(/Excel-Datei und 1 Foto \(/)).toBeVisible();
  const zweite = await dateienSichern(page, 2, () => page.getByRole('button', { name: 'Dateien sichern' }).click());
  const neuesFoto = zweite.find((d) => d.suggestedFilename().endsWith('.jpg'))!;
  expect(neuesFoto.suggestedFilename()).toMatch(/^900\.01_1ESY1160123456_51234567890_/);
  const wb2 = new ExcelJS.Workbook();
  await wb2.xlsx.readFile(await zweite.find((d) => d.suggestedFilename().endsWith('.xlsx'))!.path());
  expect(wb2.worksheets[0].getRow(6).getCell(34).value).toBe(namen[0]); // gleicher Name wie beim ersten Mal
  expect(wb2.worksheets[0].getRow(6).getCell(15).value).toBe(900);

  // Alle Fotos noch einmal: über „Noch einmal übergeben“
  await page.getByRole('button', { name: '‹ Start' }).click();
  await page.getByRole('button', { name: 'Noch einmal übergeben' }).click();
  await expect(page.getByLabel('Auch die Fotos mitgeben, die schon übergeben wurden')).toBeChecked();
  await page.getByRole('button', { name: 'Dateien erstellen' }).click();
  await expect(page.getByText(/Excel-Datei und 3 Fotos/)).toBeVisible();
  await page.getByRole('button', { name: '‹ Start' }).click();
  await expect(page.getByText('Alle Ablesungen sind ans Büro übergeben.')).toBeVisible();
});

test('Teilen-Menü nimmt nicht alle Dateien auf einmal: in Teilen sichern', async ({ page }) => {
  // Teilen-Menü wie auf dem iPhone, das beim ersten Mal ablehnt
  await page.addInitScript(() => {
    const w = window as unknown as { geteilt: string[][] };
    w.geteilt = [];
    let erstesMal = true;
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async ({ files }: { files: File[] }) => {
        if (erstesMal) {
          erstesMal = false;
          throw new DOMException('zu viele Dateien', 'NotAllowedError');
        }
        w.geteilt.push(files.map((f) => f.name));
      },
    });
  });
  await einrichten(page);
  await einenZaehlerAblesen(page);
  await page.getByRole('button', { name: 'Ans Büro übergeben' }).click();
  await page.getByRole('button', { name: 'Dateien erstellen' }).click();
  await page.getByRole('button', { name: 'Dateien sichern' }).click();
  await expect(page.getByText('So viele Dateien gehen nicht auf einmal.')).toBeVisible();
  await page.getByRole('button', { name: 'Teil 1 von 1 sichern (2 Dateien)' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { geteilt: string[][] }).geteilt.length)).toBe(1);
  const geteilt = await page.evaluate(() => (window as unknown as { geteilt: string[][] }).geteilt[0]);
  expect(geteilt[0]).toMatch(/^Zaehlerablesung_TST_.*\.xlsx$/);
  expect(geteilt[1]).toMatch(/^900\.01_1ESY1160123456_51234567890_.*\.jpg$/);
  await page.getByRole('button', { name: '‹ Start' }).click();
  await expect(page.getByText('Alle Ablesungen sind ans Büro übergeben.')).toBeVisible();
});
