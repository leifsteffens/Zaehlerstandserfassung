// Oberflächentest mit erfundenen Daten (testdaten/beispielpaket.json).
import { expect, test, type Download, type Page } from '@playwright/test';
import ExcelJS from 'exceljs';
import fs from 'node:fs';

const PAKET = 'testdaten/beispielpaket.json';
const FOTO = 'testdaten/zaehlerfoto.jpg';

async function tippe(page: Page, ziffern: string) {
  const block = page.getByRole('group', { name: 'Ziffernblock' });
  for (const c of ziffern) await block.getByRole('button', { name: c === ',' ? 'Komma' : c, exact: true }).click();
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

/** WI über die Suche öffnen. */
async function wiOeffnen(page: Page, wi: string) {
  await page.getByLabel('WI oder Adresse').fill(wi);
  const suche = page.locator('section', { has: page.getByRole('heading', { name: /WI suchen/ }) });
  await suche.locator('.objekt-knopf', { hasText: `WI ${wi}` }).click();
  await expect(page.getByRole('heading', { name: `WI ${wi}`, exact: true })).toBeVisible();
}

const zaehlerKnopf = (page: Page, text: string) => page.locator('.zaehler-knopf', { hasText: text });

/** Allgemeinstrom (UVE 01) mit Foto ablesen und zurück zum Start. */
async function einenZaehlerAblesen(page: Page) {
  await wiOeffnen(page, '900');
  await zaehlerKnopf(page, 'Allgemeinstrom').click();
  await expect(page.locator('.verbraucher')).toHaveText('Allgemeinstrom');
  await tippe(page, '47640');
  await page.locator('#kamera-eingabe').setInputFiles(FOTO);
  await expect(page.getByText('Foto ist da')).toBeVisible();
  await page.getByRole('button', { name: 'Speichern' }).click();
  // je nach Datum des Testlaufs kann ein Hinweis zur Abweichung kommen
  const stimmt = page.getByRole('alertdialog').getByRole('button', { name: 'Stimmt so' });
  await stimmt.waitFor({ timeout: 1500 }).then(() => stimmt.click(), () => undefined);
  await expect(page.locator('.verbraucher')).toHaveText('Wasser');
  await page.getByRole('button', { name: '‹ Alle Zähler' }).click();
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

test('WI ablesen: alle Zähler mit Lage, Foto, Hinweis bei Abweichung, Überlauf', async ({ page }) => {
  await einrichten(page);
  // Start: eine Zeile je Wirtschaftseinheit, nicht je Haus
  const naehe = page.locator('section', { has: page.getByRole('heading', { name: /In Ihrer Nähe/ }) });
  await expect(naehe.locator('.objekt-knopf')).toHaveCount(1); // TST hat nur WI 900
  await expect(naehe.locator('.objekt-knopf').first()).toContainText('WI 900');
  await expect(naehe.locator('.objekt-knopf').first()).toContainText('0 von 6 Zählern abgelesen');
  await page.screenshot({ path: `test-results/start-${test.info().project.name}.png`, fullPage: true });

  // WI antippen: alle sechs Zähler, jeder mit UVE, Adresse und Lage-Hinweis
  await naehe.locator('.objekt-knopf').first().click();
  await expect(page.getByRole('heading', { name: 'WI 900', exact: true })).toBeVisible();
  await expect(page.locator('.zaehler-knopf')).toHaveCount(6);
  await expect(page.locator('.zaehler-knopf').first()).toContainText('Ganze Anlage · Musterweg 1-3, Heizzentrale');
  await expect(zaehlerKnopf(page, 'Allgemeinstrom')).toContainText('UVE 01 · Musterweg 1');
  await expect(zaehlerKnopf(page, 'Allgemeinstrom')).toContainText('Keller, Zählerschrank links');
  await expect(zaehlerKnopf(page, '…0001')).toContainText('UVE 02 · Musterweg 3');
  await page.screenshot({ path: `test-results/wi-${test.info().project.name}.png`, fullPage: true });

  // Zähler antippen: genaue Lage steht beim Zähler
  await zaehlerKnopf(page, 'Allgemeinstrom').click();
  await expect(page.locator('.verbraucher')).toHaveText('Allgemeinstrom');
  await expect(page.locator('.nummer-ende')).toHaveText('3456');
  await expect(page.locator('.lage-kasten')).toContainText('UVE 01 · Musterweg 1, Beispielstadt');
  await expect(page.locator('.lage-kasten')).toContainText('Keller, Zählerschrank links');
  await expect(page.getByText('Zähler 2 von 6')).toBeVisible();
  await page.screenshot({ path: `test-results/zaehler-${test.info().project.name}.png`, fullPage: true });

  // 3.250 kWh, erwartet anteilig zum Ablesedatum (am 31.12. wären es 2.600): Hinweis „… % mehr“
  await tippe(page, '48460');
  await page.locator('#kamera-eingabe').setInputFiles(FOTO);
  await expect(page.getByText('Foto ist da')).toBeVisible();
  await page.getByRole('button', { name: 'Speichern' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('Bitte Zählerstand prüfen.');
  await expect(dialog).toContainText(/Verbrauch 3\.250 kWh, erwartet etwa [\d.]+ kWh\. Das sind \d+ % mehr\./);
  await dialog.getByRole('button', { name: 'Stimmt so' }).click();

  // Nächster Zähler der WI kommt automatisch
  await expect(page.locator('.verbraucher')).toHaveText('Wasser');
  await expect(page.locator('.lage-kasten')).toContainText('Hausanschlussraum');
  await tippe(page, '2950');
  await page.locator('#kamera-eingabe').setInputFiles(FOTO);
  await expect(page.getByText('Foto ist da')).toBeVisible();
  await page.getByRole('button', { name: 'Speichern' }).click();

  // Zwischenzähler ohne Stellenzahl: 9.700 → 150, vier Stellen angenommen, automatisch
  await expect(page.locator('.verbraucher')).toHaveText('Zwischenzähler Heizungsstrom');
  await expect(page.locator('.lage-kasten')).toContainText('Treppenhaus 1. OG');
  await tippe(page, '150');
  await page.locator('#kamera-eingabe').setInputFiles(FOTO);
  await expect(page.getByText('Foto ist da')).toBeVisible();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'vier Stellen angenommen' })).toBeVisible();

  // Danach geht es im nächsten Haus derselben WI weiter
  await expect(page.getByRole('heading', { name: 'Wurde dieser Zähler getauscht?' })).toBeVisible();
  await expect(page.locator('.lage-kasten')).toContainText('UVE 02 · Musterweg 3');

  // Innerhalb der WI kein Hinweis, beim Verlassen schon
  await page.getByRole('button', { name: '‹ Alle Zähler' }).click();
  await expect(page.getByText('3 von 6 Zählern abgelesen')).toBeVisible();
  await page.getByRole('button', { name: '‹ Start' }).click();
  const hinweis = page.getByRole('alertdialog');
  await expect(hinweis).toContainText('WI 900 ist noch nicht vollständig.');
  await expect(hinweis).toContainText('3 von 6 Zählern fehlen');
  await expect(hinweis).toContainText('Ganze Anlage, Musterweg 1-3, Heizzentrale');
  await hinweis.getByRole('button', { name: 'Später' }).click();
  const angefangen = page.locator('section', { has: page.getByRole('heading', { name: /Angefangen/ }) });
  await expect(angefangen.locator('.objekt-knopf')).toContainText('3 von 6 Zählern abgelesen');
});

test('WI fertig: alle Zähler abgelesen oder kein Zugang', async ({ page }) => {
  await einrichten(page);
  await wiOeffnen(page, '901'); // gehört einem anderen Ableser, die Suche findet sie trotzdem
  await zaehlerKnopf(page, 'Stromzähler PV').click();
  await page.getByRole('button', { name: 'Kein Zugang' }).click();
  await page.getByRole('button', { name: 'Raum verschlossen' }).click();
  await expect(page.locator('.verbraucher')).toHaveText('E-Mobilität');
  await page.getByRole('button', { name: 'Kein Zugang' }).click();
  await page.getByRole('button', { name: 'Zähler zugestellt' }).click();
  await expect(page.getByRole('heading', { name: 'WI 901 ist vollständig.' })).toBeVisible();
  await expect(page.getByText('0 abgelesen, 2 ohne Zugang.')).toBeVisible();
});

test('Hinweis auf fehlende Zähler, Zählerwechsel, Übergabe, Daten bleiben erhalten', async ({ page }, info) => {
  await einrichten(page);
  await wiOeffnen(page, '900');
  await zaehlerKnopf(page, '…0001').click();

  // Geplanter Wechsel: zuerst die Frage
  await expect(page.getByRole('heading', { name: 'Wurde dieser Zähler getauscht?' })).toBeVisible();
  await page.getByRole('button', { name: /Nein, es ist noch der Zähler/ }).click();
  await tippe(page, '2400');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Ohne Foto speichern' }).click();

  // Wechsel 2026 schon erfolgt: startet direkt im Ablauf „Zählerwechsel“
  await expect(page.getByText('Zählerwechsel · Schritt 1 von 3')).toBeVisible();
  await expect(page.getByLabel('Nummer des alten Zählers')).toHaveValue('400001');

  // WI verlassen, obwohl Zähler fehlen
  await page.getByRole('button', { name: '‹ Alle Zähler' }).click();
  await page.getByRole('button', { name: '‹ Start' }).click();
  const hinweis = page.getByRole('alertdialog');
  await expect(hinweis).toContainText('WI 900 ist noch nicht vollständig.');
  await expect(hinweis).toContainText('5 von 6 Zählern fehlen');
  await hinweis.getByRole('button', { name: 'Jetzt ablesen' }).click();
  // erster offener Zähler der WI: der Wärmezähler der ganzen Anlage
  await expect(page.locator('.lage-kasten')).toContainText('Ganze Anlage · Musterweg 1-3, Heizzentrale');
  await page.getByRole('button', { name: '‹ Alle Zähler' }).click();
  await zaehlerKnopf(page, '…0002').click();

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
  // (5.600 − 5.480) + (900 − 124) = 896; erwartet anteilig etwa 817–875: kein Hinweis, weiter zum nächsten offenen Zähler
  await expect(page.locator('.lage-kasten')).toContainText('Ganze Anlage');
  await page.getByRole('button', { name: '‹ Alle Zähler' }).click();
  await page.getByRole('button', { name: '‹ Start' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Später' }).click();

  // Daten bleiben nach dem Neuladen erhalten
  await page.reload();
  // Beim Öffnen erinnert die App an die angefangene WI
  await expect(page.getByRole('alertdialog')).toContainText('WI 900 ist noch nicht vollständig.');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Später' }).click();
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

test('Zwei Zählwerke: zwei Fotos mit Zählwerk im Dateinamen, Nachkommastellen', async ({ page }) => {
  await einrichten(page);
  await wiOeffnen(page, '901');
  await zaehlerKnopf(page, 'Stromzähler PV').click();
  await expect(page.getByText('Foto 1.8.0 (Bezug)')).toBeVisible();
  await expect(page.getByText('Foto 2.8.0 (Einspeisung)')).toBeVisible();

  // Nachkommastellen bei jedem Zähler, höchstens drei
  await tippe(page, '978,5');
  await page.getByRole('button', { name: /Neuer Stand 2\.8\.0/ }).click();
  await tippe(page, '2006,2555');
  await expect(page.locator('.standfeld-wert').nth(0)).toHaveText('978,5');
  await expect(page.locator('.standfeld-wert').nth(1)).toHaveText('2006,255');
  await page.getByRole('button', { name: 'Letzte Ziffer löschen' }).click();
  await page.getByRole('button', { name: 'Letzte Ziffer löschen' }).click();
  await expect(page.locator('.standfeld-wert').nth(1)).toHaveText('2006,2');
  await tippe(page, '5');

  // Foto für 1.8.0, dann fragt die App beim Speichern nach dem Foto für 2.8.0
  await page.locator('#kamera-eingabe').setInputFiles(FOTO);
  await expect(page.getByText('Foto ist da')).toHaveCount(1);
  await page.getByRole('button', { name: 'Speichern' }).click();
  const frage = page.getByRole('alertdialog');
  await expect(frage).toContainText('Bitte machen Sie ein Foto von 2.8.0 (Einspeisung).');
  const auswahl = page.waitForEvent('filechooser');
  await frage.getByText('Foto aufnehmen').click();
  await (await auswahl).setFiles(FOTO);
  await expect(page.getByText('Foto ist da')).toHaveCount(2);
  await page.screenshot({ path: `test-results/zwei-zaehlwerke-${test.info().project.name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Speichern' }).click();
  const stimmt = page.getByRole('alertdialog').getByRole('button', { name: 'Stimmt so' });
  await stimmt.waitFor({ timeout: 1500 }).then(() => stimmt.click(), () => undefined);
  await expect(page.locator('.verbraucher')).toHaveText('E-Mobilität');

  // Übergabe: zwei Fotos, im Namen steht das Zählwerk
  await page.getByRole('button', { name: '‹ Alle Zähler' }).click();
  await page.getByRole('button', { name: '‹ Start' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Später' }).click();
  await page.getByRole('button', { name: 'Ans Büro übergeben' }).click();
  await page.getByRole('button', { name: 'Dateien erstellen' }).click();
  const dateien = await dateienSichern(page, 3, () => page.getByRole('button', { name: 'Dateien sichern' }).click());
  const namen = dateien.map((d) => d.suggestedFilename()).filter((n) => n.endsWith('.jpg')).sort();
  expect(namen[0]).toMatch(/^901\.01_1LGZ0000000004_50000000001_1\.8\.0_\d{4}-\d{2}-\d{2}\.jpg$/);
  expect(namen[1]).toMatch(/^901\.01_1LGZ0000000004_50000000001_2\.8\.0_\d{4}-\d{2}-\d{2}\.jpg$/);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(await dateien.find((d) => d.suggestedFilename().endsWith('.xlsx'))!.path());
  const zeile = wb.worksheets[0].getRow(8);
  expect(zeile.getCell(15).value).toBe('978,5\n-------\n2006,25');
  expect(zeile.getCell(34).value).toBe(namen[0]);
  expect(zeile.getCell(35).value).toBe(namen[1]);
});

/** Kamera mit Licht vortäuschen (im Testbrowser gibt es keine). */
async function kameraVortaeuschen(page: Page, mitLicht: boolean) {
  await page.addInitScript((geht: boolean) => {
    const w = window as unknown as { licht: { aufrufe: number; torch: boolean[]; gestoppt: number } };
    w.licht = { aufrufe: 0, torch: [], gestoppt: 0 };
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => {
          w.licht.aufrufe++;
          const leinwand = document.createElement('canvas');
          leinwand.width = 2;
          leinwand.height = 2;
          leinwand.getContext('2d');
          const stream = leinwand.captureStream();
          const t = stream.getVideoTracks()[0] as MediaStreamTrack & Record<string, unknown>;
          t.getCapabilities = () => (geht ? { torch: true } : {});
          t.applyConstraints = async (c: { advanced: { torch: boolean }[] }) => {
            w.licht.torch.push(c.advanced[0].torch);
          };
          const stop = t.stop.bind(t);
          t.stop = () => {
            w.licht.gestoppt++;
            stop();
          };
          return stream;
        },
      },
    });
  }, mitLicht);
}

const lichtStand = (page: Page) => page.evaluate(() => (window as unknown as { licht: { aufrufe: number; torch: boolean[]; gestoppt: number } }).licht);

test('Taschenlampe: Licht an beim Zähler, aus beim Verlassen', async ({ page }) => {
  await kameraVortaeuschen(page, true);
  await einrichten(page);
  await wiOeffnen(page, '900');
  await zaehlerKnopf(page, 'Allgemeinstrom').click();
  const licht = page.getByRole('button', { name: 'Licht', exact: true });
  await expect(licht).toHaveAttribute('aria-pressed', 'false');
  await licht.click();
  const aus = page.getByRole('button', { name: 'Licht aus' });
  await expect(aus).toHaveAttribute('aria-pressed', 'true');
  expect((await lichtStand(page)).torch).toEqual([true]);
  await page.screenshot({ path: `test-results/licht-an-${test.info().project.name}.png` });

  // bleibt an beim nächsten Zähler der WI
  await page.getByRole('button', { name: '‹ Alle Zähler' }).click();
  await zaehlerKnopf(page, 'Hausanschlussraum').click();
  await expect(page.getByRole('button', { name: 'Licht aus' })).toBeVisible();

  // zurück zum Start: Licht aus
  await page.getByRole('button', { name: '‹ Alle Zähler' }).click();
  await page.getByRole('button', { name: '‹ Start' }).click();
  await expect.poll(async () => (await lichtStand(page)).gestoppt).toBe(1);
  await wiOeffnen(page, '900');
  await zaehlerKnopf(page, 'Allgemeinstrom').click();
  await expect(page.getByRole('button', { name: 'Licht', exact: true })).toHaveAttribute('aria-pressed', 'false');
});

test('Taschenlampe: kurze Anleitung, wenn das Gerät es nicht erlaubt', async ({ page }) => {
  await kameraVortaeuschen(page, false);
  await einrichten(page);
  await wiOeffnen(page, '900');
  await zaehlerKnopf(page, 'Allgemeinstrom').click();
  const licht = page.getByRole('button', { name: 'Licht', exact: true });
  await licht.click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('Bitte schalten Sie die Taschenlampe am Gerät ein.');
  await expect(dialog).toContainText('Wischen Sie von der oberen rechten Ecke nach unten');
  await dialog.getByRole('button', { name: 'Verstanden' }).click();
  // beim zweiten Mal nicht noch einmal nach der Kamera fragen
  await licht.click();
  await expect(page.getByRole('alertdialog')).toContainText('Bitte schalten Sie die Taschenlampe am Gerät ein.');
  expect((await lichtStand(page)).aufrufe).toBe(1);
});
