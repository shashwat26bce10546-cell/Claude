/**
 * Potdar Organics - Expense Tracker: shared online database.
 *
 * This script runs on the Google Sheet "Potdar Organics - Expenses".
 * The Android app and the PC app send requests to it.
 *
 * SETUP (one time):
 * 1. Open the sheet > Extensions > Apps Script. Paste this whole file.
 * 2. Change API_KEY below to your own secret key (keep it private).
 * 3. Deploy > New deployment > type "Web app".
 *    Execute as: Me.  Who has access: Anyone.
 * 4. Copy the Web app URL. Type that URL and the key into each app once.
 */

const API_KEY = 'CHANGE_ME';
const SHEET_NAME = 'Expenses';
const FIELDS = ['id', 'date', 'category', 'vendor', 'description',
                'amount', 'gst', 'payment_mode', 'bill_no', 'added_by', 'created_at'];

function doGet(e) {
  return handle_(e.parameter || {});
}

function doPost(e) {
  let p = e.parameter || {};
  if (e.postData && e.postData.contents) {
    try { p = Object.assign({}, p, JSON.parse(e.postData.contents)); } catch (err) {}
  }
  return handle_(p);
}

function handle_(p) {
  if (API_KEY === 'CHANGE_ME') return out_({ ok: false, error: 'Set API_KEY in the script first.' });
  if (p.key !== API_KEY) return out_({ ok: false, error: 'Wrong key' });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = sheet_();
    switch (p.action) {
      case 'ping':
        return out_({ ok: true, message: 'Connected' });
      case 'list':
        return out_({ ok: true, rows: readAll_(sheet) });
      case 'add': {
        // data = one expense object or a list of them (JSON text)
        let items = typeof p.data === 'string' ? JSON.parse(p.data) : p.data;
        if (!Array.isArray(items)) items = [items];
        const ids = new Set(readAll_(sheet).map(r => String(r.id)));
        let added = 0;
        items.forEach(item => {
          const id = String(item.id || '');
          if (!id || ids.has(id)) return;          // skip duplicates (safe to retry)
          item.created_at = item.created_at || new Date().toISOString();
          sheet.appendRow(FIELDS.map(f => clean_(f, item[f])));
          ids.add(id);
          added++;
        });
        return out_({ ok: true, added: added });
      }
      case 'delete': {
        const id = String(p.id || '');
        const values = sheet.getDataRange().getValues();
        for (let i = values.length - 1; i >= 1; i--) {
          if (String(values[i][0]) === id) {
            sheet.deleteRow(i + 1);
            return out_({ ok: true, deleted: 1 });
          }
        }
        return out_({ ok: true, deleted: 0 });
      }
      default:
        return out_({ ok: false, error: 'Unknown action' });
    }
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.getSheets()[0];
    sheet.setName(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(FIELDS);
    sheet.getRange(1, 1, 1, FIELDS.length)
      .setFontWeight('bold').setBackground('#2e6b2e').setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    // Keep ids, dates and bill numbers as plain text.
    sheet.getRange('A:B').setNumberFormat('@');
    sheet.getRange('I:I').setNumberFormat('@');
  }
  return sheet;
}

function readAll_(sheet) {
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  const head = values[0];
  return values.slice(1).filter(r => r[0] !== '').map(r => {
    const o = {};
    head.forEach((h, i) => {
      let v = r[i];
      if (v instanceof Date) v = Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      o[h] = v;
    });
    o.id = String(o.id);
    o.amount = Number(o.amount) || 0;
    o.gst = Number(o.gst) || 0;
    return o;
  });
}

function clean_(field, v) {
  if (v === undefined || v === null) return '';
  if (field === 'amount' || field === 'gst') return Number(v) || 0;
  return String(v);
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Run this once from the editor to test the sheet setup. */
function testSetup() {
  sheet_();
  Logger.log('Sheet ready. Rows: ' + readAll_(sheet_()).length);
}
