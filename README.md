# N & A Nagelstudio Merseburg – Website

Statische Website mit Preisliste und Online-Terminbuchung für das N & A Nagelstudio im Merse-Center Merseburg.

- **Website**: reines HTML/CSS/JS, läuft kostenlos auf GitHub Pages. Sprachen: Deutsch, Tiếng Việt, English.
- **Inhalte & freie Plätze**: Google Sheet (Preise, Plätze pro Stunde, Ausnahmen pro Tag, Öffnungszeiten), vom Team ohne Programmierkenntnisse änderbar.
- **Buchungen**: Google Apps Script prüft die freien Plätze und trägt den Termin direkt in Google Calendar ein. Termine, die das Team selbst in den Kalender einträgt, zählen automatisch mit; gelöschte Termine geben den Platz wieder frei.
- **DSGVO**: Schriften selbst gehostet, keine Cookies, kein Tracking, keine eingebettete Karte, Einwilligung beim Buchen. Impressum und Datenschutz sind als Vorlagen enthalten (gelb markierte Stellen ausfüllen).

➡️ **Einrichtung und tägliche Bedienung:** [docs/ANLEITUNG.md](docs/ANLEITUNG.md) (Tiếng Việt)

Ohne eingetragene `API_URL` in `assets/js/config.js` läuft die Seite im Demo-Modus mit Beispielpreisen aus `data/demo.json`.

## Struktur

```
index.html              Startseite (Preise, Buchung, Anfahrt)
impressum.html          Impressum (Vorlage)
datenschutz.html        Datenschutzerklärung (Vorlage)
assets/css/style.css    Gestaltung
assets/js/config.js     API_URL der Apps-Script-Web-App
assets/js/i18n.js       Texte DE / VI / EN
assets/js/app.js        Logik: Preisliste, Buchungsschritte
assets/fonts/           Bricolage Grotesque (selbst gehostet, OFL)
data/demo.json          Beispieldaten für den Demo-Modus
apps-script/Code.gs     Backend für Google Sheets + Calendar
```

Lokal ansehen: `python3 -m http.server` im Ordner starten und `http://localhost:8000` öffnen.
