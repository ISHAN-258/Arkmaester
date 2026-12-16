/**
 * ARKMaester — reviews backend on Google Sheets.
 *
 * SETUP (one time, ~3 minutes):
 * 1. Make a new Google Sheet (name it "ARKMaester Reviews").
 * 2. Extensions → Apps Script → delete everything in Code.gs → paste this whole file → Save.
 * 3. Deploy → New deployment → ⚙ Select type: Web app
 *      Execute as: Me      Who has access: Anyone      → Deploy → Authorize.
 * 4. Copy the Web app URL (ends with /exec) and send it to Claude, or put it in
 *    Vercel → Settings → Environment Variables as  VITE_REVIEWS_URL  and redeploy.
 *
 * HOW IT WORKS
 * - New reviews arrive with "Approved" unticked, so nothing shows on the site until you tick it.
 *   (Set AUTO_APPROVE = true below if you want reviews to appear instantly.)
 * - Untick "Approved" any time to hide a review. Edit the text/name right in the sheet if needed.
 * - Later edits to this file: Deploy → Manage deployments → ✏ Edit → Version: New version → Deploy
 *   (keeps the same /exec URL).
 */

const AUTO_APPROVE = false;
const HEADERS = ["Name", "Role", "Rating", "Review", "Date", "Approved"];

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function getSheet() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  if (sh.getLastRow() === 0 || sh.getRange(1, 1).getValue() !== "Name") {
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight("bold");
    sh.setFrozenRows(1);
    sh.setColumnWidth(4, 420);
  }
  return sh;
}

// Trim, cap length, and stop text from running as a formula in the sheet.
function clean(v, max) {
  let s = String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

// GET → approved reviews, newest first
function doGet() {
  const sh = getSheet();
  const last = sh.getLastRow();
  if (last < 2) return out({ ok: true, reviews: [] });
  const rows = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
  const reviews = [];
  rows.forEach((r) => {
    const approved = r[5] === true || String(r[5]).toUpperCase() === "TRUE";
    if (!approved || !String(r[0]).trim() || !String(r[3]).trim()) return;
    const d = r[4] instanceof Date ? r[4] : new Date(r[4]);
    reviews.push({
      name: String(r[0]).replace(/^'/, ""),
      role: String(r[1]).replace(/^'/, ""),
      rating: Math.min(5, Math.max(1, Math.round(Number(r[2]) || 5))),
      text: String(r[3]).replace(/^'/, ""),
      date: isNaN(d) ? "" : d.toISOString(),
    });
  });
  reviews.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  return out({ ok: true, reviews: reviews.slice(0, 60) });
}

// POST {name, role, rating, text, website(honeypot)} → saved as pending
function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (body.website) return out({ ok: true }); // bot filled the hidden field
    const name = clean(body.name, 40);
    const text = clean(body.text, 400);
    if (name.length < 2 || text.length < 5) return out({ ok: false, error: "Name and review are required." });
    const role = clean(body.role, 60);
    const rating = Math.min(5, Math.max(1, Math.round(Number(body.rating) || 5)));

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sh = getSheet();
      sh.appendRow([name, role, rating, text, new Date(), AUTO_APPROVE]);
      sh.getRange(sh.getLastRow(), 6).insertCheckboxes();
      if (AUTO_APPROVE) sh.getRange(sh.getLastRow(), 6).check();
    } finally {
      lock.releaseLock();
    }
    return out({ ok: true, pending: !AUTO_APPROVE });
  } catch (err) {
    return out({ ok: false, error: "Could not save review." });
  }
}
