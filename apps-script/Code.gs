/**
 * N & A Nagelstudio – Buchungs-Backend (Google Apps Script)
 *
 * Diese Datei gehört in ein Google Sheet: Erweiterungen → Apps Script.
 * Danach im Menü "💅 Nagelstudio" → "Tabellen einrichten" ausführen.
 * Anleitung: docs/ANLEITUNG.md im GitHub-Repository.
 *
 * Tabellenblätter (werden automatisch angelegt):
 *   Leistungen     – Preisliste (Kategorie, Leistung, Preis, Dauer, Beschreibung, Anzeigen)
 *   Plätze Woche   – Standard: wie viele Kundinnen pro Stunde an jedem Wochentag
 *   Plätze Tage    – Ausnahmen für ein bestimmtes Datum (überschreibt "Plätze Woche")
 *   Einstellungen  – Name, Adresse, Telefon, Öffnungszeiten, Kalender usw.
 *   Buchungen      – Protokoll aller Online-Buchungen (wird automatisch gefüllt)
 */

const SHEETS = {
  services: 'Leistungen',
  week: 'Plätze Woche',
  days: 'Plätze Tage',
  settings: 'Einstellungen',
  log: 'Buchungen'
};
const WEEK_COLS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const WEEKDAYS_DE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const TZ = 'Europe/Berlin';

/* ===================== Menü ===================== */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('💅 Nagelstudio')
    .addItem('Tabellen einrichten (nur einmal)', 'setup')
    .addItem('Heute: alle Plätze auf 0 (geschlossen)', 'closeToday')
    .addItem('Test: freie Plätze anzeigen', 'showAvailabilityTest')
    .addToUi();
}

/* ===================== Web-App ===================== */

function doGet(e) {
  try {
    return json_(Object.assign({ ok: true }, publicData_()));
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'bad_request' });
  }
  // Honeypot: Bots füllen das unsichtbare Feld "website" aus
  if (body.website) return json_({ ok: true });

  const v = validate_(body);
  if (v) return json_({ ok: false, error: v });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json_({ ok: false, error: 'busy' });
  try {
    const settings = readSettings_();
    const services = readServices_();
    const chosen = services.filter(s => body.services.indexOf(s.name) !== -1);
    if (!chosen.length) return json_({ ok: false, error: 'service' });

    // Freie Plätze für genau diese Stunde neu prüfen (verhindert Doppelbuchung)
    const day = availabilityFor_(body.date, body.date, settings)[0];
    const slot = day && day.slots.filter(s => s.time === body.time)[0];
    if (!slot || slot.free <= 0) return json_({ ok: false, error: 'full' });

    const minutes = chosen.reduce((a, s) => a + (Number(s.duration) || 0), 0) || 60;
    const start = toDate_(body.date, body.time);
    const end = new Date(start.getTime() + minutes * 60000);
    const names = chosen.map(s => s.name).join(', ');
    const description = [
      'Kundin/Kunde: ' + body.name,
      'Telefon: ' + body.phone,
      body.email ? 'E-Mail: ' + body.email : '',
      'Leistungen: ' + names,
      body.note ? 'Wünsche: ' + body.note : '',
      '',
      'Online gebucht am ' + Utilities.formatDate(new Date(), TZ, 'dd.MM.yyyy HH:mm'),
      'Absagen = diesen Termin im Kalender löschen. Der Platz ist dann wieder frei.'
    ].filter(x => x !== '').join('\n');

    const event = calendar_(settings).createEvent('💅 ' + body.name + ' – ' + names, start, end, { description: description });
    event.setTag('nails', 'online');

    sheet_(SHEETS.log).appendRow([
      new Date(), Utilities.formatDate(start, TZ, 'dd.MM.yyyy'), body.time, body.name,
      "'" + body.phone, body.email || '', names, body.note || '', event.getId()
    ]);

    sendMails_(settings, body, start, names);
    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server' });
  } finally {
    lock.releaseLock();
  }
}

/* ===================== Daten für die Website ===================== */

function publicData_() {
  const settings = readSettings_();
  const services = readServices_();
  const today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const daysAhead = Math.max(1, Number(settings['Tage im Voraus buchbar']) || 14);
  const last = Utilities.formatDate(new Date(Date.now() + (daysAhead - 1) * 86400000), TZ, 'yyyy-MM-dd');
  return {
    settings: {
      name: settings['Name'] || '',
      address: settings['Adresse'] || '',
      phone: settings['Telefon'] || '',
      notice: settings['Hinweis nach der Buchung'] || '',
      openingHours: WEEKDAYS_DE.slice(1).concat('Sonntag').map(d => [d, String(settings[d] || 'geschlossen')])
    },
    services: services.map(s => ({ category: s.category, name: s.name, price: s.price, duration: s.duration, description: s.description })),
    days: availabilityFor_(today, last, settings)
  };
}

/** Freie Plätze pro Stunde für alle Tage von isoFrom bis isoTo (inklusive). */
function availabilityFor_(isoFrom, isoTo, settings) {
  const week = readWeek_();
  const overrides = readOverrides_();
  const leadMin = Number(settings['Mindestvorlauf in Minuten']);
  const lead = (isNaN(leadMin) ? 60 : leadMin) * 60000;
  const from = toDate_(isoFrom, '00:00');
  const to = new Date(toDate_(isoTo, '00:00').getTime() + 86400000);

  // Alle Termine im Kalender zählen – auch die, die das Team selbst einträgt (z. B. Telefonbuchungen)
  const booked = {};
  calendar_(settings).getEvents(from, to).forEach(ev => {
    if (ev.isAllDayEvent()) return;
    const key = Utilities.formatDate(ev.getStartTime(), TZ, 'yyyy-MM-dd HH');
    booked[key] = (booked[key] || 0) + 1;
  });

  const result = [];
  const now = Date.now();
  for (let d = new Date(from); d < to; d = new Date(d.getTime() + 86400000)) {
    const iso = Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
    const wdIndex = (Number(Utilities.formatDate(d, TZ, 'u')) + 6) % 7; // 0 = Mo
    const ov = overrides[iso] || {};
    const slots = [];
    Object.keys(week).sort().forEach(time => {
      let cap = week[time][wdIndex];
      if (ov.allDay !== undefined) cap = ov.allDay;
      if (ov[time] !== undefined) cap = ov[time];
      if (!(cap > 0)) return;
      if (toDate_(iso, time).getTime() - now < lead) return;
      const used = booked[iso + ' ' + time.slice(0, 2)] || 0;
      slots.push({ time: time, free: Math.max(0, cap - used) });
    });
    // Zusätzliche Stunden, die nur in "Plätze Tage" stehen
    Object.keys(ov).forEach(time => {
      if (time === 'allDay' || week[time] || !(ov[time] > 0)) return;
      if (toDate_(iso, time).getTime() - now < lead) return;
      const used = booked[iso + ' ' + time.slice(0, 2)] || 0;
      slots.push({ time: time, free: Math.max(0, ov[time] - used) });
    });
    slots.sort((a, b) => a.time < b.time ? -1 : 1);
    result.push({ date: iso, slots: slots });
  }
  return result;
}

/* ===================== Tabellen lesen ===================== */

function readSettings_() {
  const out = {};
  sheet_(SHEETS.settings).getDataRange().getValues().slice(1).forEach(r => {
    if (r[0]) out[String(r[0]).trim()] = typeof r[1] === 'string' ? r[1].trim() : r[1];
  });
  return out;
}

function readServices_() {
  return sheet_(SHEETS.services).getDataRange().getValues().slice(1)
    .filter(r => r[1] && String(r[5]).trim().toLowerCase() !== 'nein')
    .map(r => ({
      category: String(r[0] || 'Sonstiges').trim(),
      name: String(r[1]).trim(),
      price: typeof r[2] === 'number' ? formatEuro_(r[2]) : String(r[2]).trim(),
      duration: Number(r[3]) || 0,
      description: String(r[4] || '').trim()
    }));
}

/** { "09:00": [Mo, Di, Mi, Do, Fr, Sa, So], ... } */
function readWeek_() {
  const out = {};
  sheet_(SHEETS.week).getDataRange().getValues().slice(1).forEach(r => {
    const time = normTime_(r[0]);
    if (!time) return;
    out[time] = WEEK_COLS.map((_, i) => Number(r[i + 1]) || 0);
  });
  return out;
}

/** { "2026-12-24": { allDay: 0, "10:00": 1 } } */
function readOverrides_() {
  const out = {};
  sheet_(SHEETS.days).getDataRange().getValues().slice(1).forEach(r => {
    const iso = normDate_(r[0]);
    if (!iso || r[2] === '' || r[2] === null) return;
    out[iso] = out[iso] || {};
    const time = normTime_(r[1]);
    out[iso][time || 'allDay'] = Number(r[2]) || 0;
  });
  return out;
}

/* ===================== Hilfsfunktionen ===================== */

function validate_(b) {
  if (!b || !/^\d{4}-\d{2}-\d{2}$/.test(b.date) || !/^\d{2}:\d{2}$/.test(b.time)) return 'date';
  if (!Array.isArray(b.services) || !b.services.length || b.services.length > 10) return 'service';
  if (!b.name || String(b.name).trim().length < 2 || String(b.name).length > 80) return 'name';
  if (!b.phone || String(b.phone).replace(/\D/g, '').length < 6 || String(b.phone).length > 30) return 'phone';
  if (b.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)) return 'email';
  if (b.consent !== true) return 'consent';
  ['name', 'phone', 'email', 'note'].forEach(k => { if (b[k]) b[k] = String(b[k]).slice(0, k === 'note' ? 300 : 100).replace(/[<>]/g, ''); });
  return null;
}

function sendMails_(settings, b, start, names) {
  const when = Utilities.formatDate(start, TZ, 'dd.MM.yyyy') + ' um ' + b.time + ' Uhr';
  const studio = settings['Name'] || 'Nagelstudio';
  try {
    if (b.email && String(settings['Bestätigung per E-Mail an Kunden']).toLowerCase() !== 'nein') {
      MailApp.sendEmail({
        to: b.email,
        subject: 'Ihr Termin bei ' + studio + ' am ' + when,
        body: 'Hallo ' + b.name + ',\n\nIhr Termin ist gebucht:\n\n' + when + '\n' + names + '\n\n' +
          (settings['Adresse'] || '') + '\nTelefon: ' + (settings['Telefon'] || '') + '\n\n' +
          (settings['Hinweis nach der Buchung'] || '') + '\n\nBis bald!\n' + studio,
        name: studio
      });
    }
    const notify = settings['Benachrichtigung an (E-Mail Studio)'];
    if (notify) {
      MailApp.sendEmail(notify, 'Neue Online-Buchung: ' + when + ' – ' + b.name,
        b.name + '\nTel: ' + b.phone + '\n' + (b.email || '') + '\n' + names + '\n' + (b.note || ''));
    }
  } catch (err) {
    console.warn('E-Mail nicht gesendet: ' + err);
  }
}

function calendar_(settings) {
  const id = String(settings['Kalender-ID'] || '').trim();
  const cal = id ? CalendarApp.getCalendarById(id) : CalendarApp.getDefaultCalendar();
  if (!cal) throw new Error('Kalender nicht gefunden. Bitte Kalender-ID in "Einstellungen" prüfen.');
  return cal;
}

function sheet_(name) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error('Tabellenblatt "' + name + '" fehlt. Bitte Menü 💅 Nagelstudio → Tabellen einrichten.');
  return sh;
}

function toDate_(iso, time) {
  // Datum in deutscher Zeit (berücksichtigt Sommer-/Winterzeit)
  return Utilities.parseDate(iso + ' ' + time, TZ, 'yyyy-MM-dd HH:mm');
}

function normTime_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'HH:mm');
  const m = String(v || '').match(/(\d{1,2})(?:[:.](\d{2}))?/);
  return m ? ('0' + m[1]).slice(-2) + ':' + (m[2] || '00') : '';
}

function normDate_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  const m = String(v || '').match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : '';
}

function formatEuro_(n) {
  return (n % 1 ? n.toFixed(2).replace('.', ',') : String(n)) + ' €';
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ===================== Menü-Aktionen ===================== */

function closeToday() {
  const sh = sheet_(SHEETS.days);
  sh.appendRow([Utilities.formatDate(new Date(), TZ, 'dd.MM.yyyy'), '', 0, 'Heute geschlossen']);
  SpreadsheetApp.getUi().alert('Heute ist online nichts mehr buchbar. Zum Rückgängig-Machen die letzte Zeile in "Plätze Tage" löschen.');
}

function showAvailabilityTest() {
  const settings = readSettings_();
  const today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const next = Utilities.formatDate(new Date(Date.now() + 2 * 86400000), TZ, 'yyyy-MM-dd');
  const text = availabilityFor_(today, next, settings).map(d =>
    d.date + ': ' + (d.slots.map(s => s.time + ' (' + s.free + ')').join(', ') || 'keine Termine')).join('\n');
  SpreadsheetApp.getUi().alert('Freie Plätze (Uhrzeit (frei)):\n\n' + text);
}

/* ===================== Einrichtung ===================== */

function setup() {
  const ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone(TZ);

  make_(ss, SHEETS.services, ['Kategorie', 'Leistung', 'Preis', 'Dauer (Min.)', 'Beschreibung', 'Anzeigen (Ja/Nein)'], [
    ['Neumodellage', 'Gel Neumodellage (natur oder farbig)', '35 €', 75, 'Verlängerung mit Schablone oder Tips', 'Ja'],
    ['Neumodellage', 'Acryl Neumodellage', '38 €', 75, '', 'Ja'],
    ['Neumodellage', 'French oder Babyboomer', '+ 5 €', 15, 'Aufpreis zur Modellage', 'Ja'],
    ['Auffüllen', 'Gel Auffüllen', '28 €', 60, 'Nach 3–4 Wochen empfohlen', 'Ja'],
    ['Auffüllen', 'Acryl Auffüllen', '30 €', 60, '', 'Ja'],
    ['Shellac', 'Shellac Hände', '25 €', 45, 'Inklusive kleiner Maniküre', 'Ja'],
    ['Shellac', 'Shellac Füße', '25 €', 45, '', 'Ja'],
    ['Maniküre', 'Maniküre', '15 €', 30, 'Nagelhaut, Form, Pflege', 'Ja'],
    ['Maniküre', 'Maniküre mit Lack', '20 €', 40, '', 'Ja'],
    ['Pediküre', 'Pediküre', '25 €', 45, 'Fußbad, Hornhaut, Nagelpflege', 'Ja'],
    ['Pediküre', 'Pediküre mit Shellac', '35 €', 60, '', 'Ja'],
    ['Extras', 'Nail Art', 'ab 2 € / Nagel', 10, 'Steinchen, Glitzer, Motive', 'Ja'],
    ['Extras', 'Ablösen Gel / Acryl', '10 €', 20, '', 'Ja']
  ]);

  const weekRows = [];
  for (let h = 9; h <= 18; h++) {
    const t = ('0' + h).slice(-2) + ':00';
    weekRows.push([t, 3, 3, 3, 3, 3, h <= 15 ? 3 : 0, 0]);
  }
  make_(ss, SHEETS.week, ['Uhrzeit'].concat(WEEK_COLS), weekRows);

  make_(ss, SHEETS.days, ['Datum (TT.MM.JJJJ)', 'Uhrzeit (leer = ganzer Tag)', 'Plätze', 'Notiz'], [
    ['24.12.' + new Date().getFullYear(), '', 0, 'Beispiel: Heiligabend geschlossen'],
    ['31.12.' + new Date().getFullYear(), '', 0, 'Beispiel: Silvester geschlossen']
  ]);

  make_(ss, SHEETS.settings, ['Einstellung', 'Wert', 'Erklärung'], [
    ['Name', 'N & A Nagelstudio', 'Name des Studios'],
    ['Adresse', 'Querfurter Str. 16, 06217 Merseburg (im Merse-Center)', ''],
    ['Telefon', '03461 375200', ''],
    ['Montag', '09:00–19:00', 'Öffnungszeiten, so wie sie auf der Website stehen'],
    ['Dienstag', '09:00–19:00', ''],
    ['Mittwoch', '09:00–19:00', ''],
    ['Donnerstag', '09:00–19:00', ''],
    ['Freitag', '09:00–19:00', ''],
    ['Samstag', '09:00–16:00', ''],
    ['Sonntag', 'geschlossen', ''],
    ['Kalender-ID', '', 'Leer = Hauptkalender dieses Google-Kontos. Besser: eigener Kalender "Nagelstudio Termine" (ID in den Kalender-Einstellungen).'],
    ['Tage im Voraus buchbar', 14, 'Wie viele Tage die Website anzeigt'],
    ['Mindestvorlauf in Minuten', 60, 'So kurzfristig kann man frühestens buchen'],
    ['Bestätigung per E-Mail an Kunden', 'Ja', 'Ja oder Nein'],
    ['Benachrichtigung an (E-Mail Studio)', '', 'Optional: E-Mail-Adresse, die bei jeder Buchung informiert wird'],
    ['Hinweis nach der Buchung', 'Bitte kommen Sie 5 Minuten vor Ihrem Termin. Kann ein Termin nicht wahrgenommen werden, rufen Sie uns bitte kurz an.', 'Wird nach der Buchung und in der E-Mail angezeigt']
  ]);

  make_(ss, SHEETS.log, ['Gebucht am', 'Datum', 'Uhrzeit', 'Name', 'Telefon', 'E-Mail', 'Leistungen', 'Wünsche', 'Kalender-Event-ID'], []);

  const extra = ss.getSheetByName('Tabelle1') || ss.getSheetByName('Sheet1');
  if (extra && ss.getSheets().length > 1 && extra.getLastRow() === 0) ss.deleteSheet(extra);
  SpreadsheetApp.getUi().alert('Fertig! Jetzt "Bereitstellen → Neue Bereitstellung → Web-App" ausführen (siehe Anleitung).');
}

function make_(ss, name, header, rows) {
  let sh = ss.getSheetByName(name);
  if (sh && sh.getLastRow() > 1) return; // vorhandene Daten nie überschreiben
  if (!sh) sh = ss.insertSheet(name);
  sh.clear();
  sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold').setBackground('#F3E8EE');
  // Uhrzeit/Datum als Text, damit Google Sheets sie nicht umwandelt
  if (name === SHEETS.week) sh.getRange('A:A').setNumberFormat('@');
  if (name === SHEETS.days) sh.getRange('A:B').setNumberFormat('@');
  if (rows.length) sh.getRange(2, 1, rows.length, header.length).setValues(rows);
  sh.setFrozenRows(1);
  if (name === SHEETS.week) {
    const rule = SpreadsheetApp.newConditionalFormatRule().whenNumberEqualTo(0).setBackground('#EEEEEE').setFontColor('#999999')
      .setRanges([sh.getRange(2, 2, rows.length, 7)]).build();
    sh.setConditionalFormatRules([rule]);
  }
  sh.autoResizeColumns(1, header.length);
}
