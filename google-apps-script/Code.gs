/**
 * Buku Komplain Tamu — server sinkron di Google Sheet Anda.
 * 1) Ganti KUNCI di bawah dengan kata rahasia Anda sendiri.
 * 2) Deploy > New deployment > Web app: Execute as "Me", Who has access "Anyone".
 * 3) Salin link Web App (.../exec) dan KUNCI ke aplikasi: Sinkron online.
 */
const KUNCI = 'ganti-dengan-kunci-rahasia';
const SHEET = 'Komplain';
const HEAD = ['ID','Diubah','Dihapus','Tanggal','Jam','Villa','Tamu','Kategori','Prioritas','Via',
  'Komplain','PIC','Status','Selesai','Tindakan','Kompensasi','Dicatat oleh','DATA'];

function sheet_() {
  const ss = SpreadsheetApp.getActive();
  let s = ss.getSheetByName(SHEET);
  if (!s) {
    s = ss.insertSheet(SHEET);
    s.appendRow(HEAD);
    s.setFrozenRows(1);
    s.getRange(1, 1, 1, HEAD.length).setFontWeight('bold').setBackground('#0e4f5c').setFontColor('#ffffff');
    s.getRange('A:A').setNumberFormat('@');
    s.hideColumns(HEAD.length);
  }
  return s;
}
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function all_(s) {
  const last = s.getLastRow();
  if (last < 2) return [];
  return s.getRange(2, HEAD.length, last - 1, 1).getValues()
    .map(r => { try { return JSON.parse(r[0]); } catch (e) { return null; } })
    .filter(Boolean);
}
function fmt_(t, f) {
  return t ? Utilities.formatDate(new Date(Number(t)), Session.getScriptTimeZone(), f) : '';
}
function row_(it) {
  const log = (it.log || []).map(l => fmt_(l.t, 'dd/MM HH:mm') + ' ' + l.text + (l.by ? ' (' + l.by + ')' : '')).join('\n');
  return [String(it.id), Number(it.updatedAt) || 0, it.deleted ? 'YA' : '',
    fmt_(it.waktu, 'dd/MM/yyyy'), fmt_(it.waktu, 'HH:mm'), it.villa || '', it.tamu || '', it.kategori || '',
    it.prioritas || '', it.via || '', it.deskripsi || '', it.pic || '', it.deleted ? 'Dihapus' : (it.status || ''),
    fmt_(it.selesaiAt, 'dd/MM/yyyy HH:mm'), log, it.kompensasi || '', it.pencatat || '', JSON.stringify(it)];
}
function doGet(e) {
  if (((e && e.parameter && e.parameter.key) || '') !== KUNCI) return json_({ ok: false, error: 'kunci' });
  return json_({ ok: true, items: all_(sheet_()) });
}
function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (x) { return json_({ ok: false, error: 'format' }); }
  if (body.key !== KUNCI) return json_({ ok: false, error: 'kunci' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const s = sheet_();
    const last = s.getLastRow();
    const idx = {};
    if (last >= 2) s.getRange(2, 1, last - 1, 2).getValues()
      .forEach((r, i) => { idx[String(r[0])] = { row: i + 2, t: Number(r[1]) || 0 }; });
    (body.items || []).forEach(it => {
      if (!it || !it.id) return;
      const cur = idx[String(it.id)];
      if (cur && cur.t >= (Number(it.updatedAt) || 0)) return;
      const row = row_(it);
      if (cur) { s.getRange(cur.row, 1, 1, row.length).setValues([row]); cur.t = row[1]; }
      else { s.appendRow(row); idx[String(it.id)] = { row: s.getLastRow(), t: row[1] }; }
    });
    SpreadsheetApp.flush();
    return json_({ ok: true, items: all_(s) });
  } finally {
    lock.releaseLock();
  }
}
