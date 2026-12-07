# Zählerablesung Steffens Wohnen

Web-App für iPhone und iPad zum Ablesen von Wasser-, Strom-, Gas- und Wärmezählern. Sie läuft ohne Netz und speichert alle Ablesungen und Fotos nur auf dem Gerät.

**In diesem Repository liegt nur die leere App.** Zählerlisten, Ablesungen und Fotos gehören nie hierher (siehe `.gitignore`). Unter `app/testdaten/` liegen nur erfundene Beispieldaten.

## Ablauf

1. Das Büro schickt die Zählerliste (`ablesepaket-2026.json`) per E-Mail.
2. Die App wird über Safari geöffnet und zum Home-Bildschirm hinzugefügt.
3. Zählerliste laden, Namen wählen, Wirtschaftseinheit (WI) wählen: Die App zeigt alle Zähler der WI, beim Zähler steht die genaue Lage (UVE, Adresse, Hinweis aus der Liste).
4. „Ans Büro übergeben“ erzeugt eine Excel-Datei im Aufbau der Masterliste und die Fotos als einzelne JPG-Dateien (nur die noch nicht übergebenen). Alles wird über die Upload-Seite in CenterDevice abgelegt.

## Entwicklung

```bash
cd app
npm install
npm test          # Rechenkern, alle Testfälle aus dem Auftrag
npm run build
npx playwright test --trace off   # Oberflächentests in iPhone- und iPad-Größe
```

Technik: Vite, TypeScript, Preact, IndexedDB (`idb`), ExcelJS, fflate. Alles wird mitgeliefert, die Content-Security-Policy erlaubt keine Verbindungen nach außen.

- `app/src/kern/`: Rechenregeln ohne Oberfläche (Verbrauch, Überlauf, Zählerwechsel, Plausibilität, Vollständigkeit, Dateinamen)
- `app/src/daten/`: Speicher auf dem Gerät, Fotos, Übergabe. Hier kann später eine Synchronisierung mit einem Server im Firmennetz ansetzen.
- `app/src/ui/`: Oberfläche

Jeder Push baut die App und veröffentlicht sie über GitHub Pages.
