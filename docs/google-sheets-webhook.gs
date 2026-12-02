/**
 * Audacious Dreams Foundation — Google Sheets Form Webhook (Apps Script)
 *
 * Setup:
 * 1. Open your Google Sheet -> Extensions -> Apps Script.
 * 2. Replace any existing code in Code.gs with this script.
 * 3. Optional security: Project Settings -> Script Properties -> Add:
 *      Property: WEBHOOK_SECRET
 *      Value:    <same value as GOOGLE_SHEETS_WEBHOOK_SECRET in your .env.local / Vercel>
 * 4. Click Deploy -> New deployment -> Select type: Web app
 *      - Execute as: Me
 *      - Who has access: Anyone
 * 5. Copy the Web app URL and set it as GOOGLE_SHEETS_WEBHOOK_URL.
 */

var SHEET_NAME = "Enquiries";

var HEADERS = [
  "Submitted At (IST)",
  "ISO Timestamp",
  "Source",
  "Full Name",
  "Email Address",
  "Phone Number",
  "Organisation / Institution",
  "Designation",
  "Enquiry Type",
  "Message",
];

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ success: false, error: "Empty request body" });
    }

    var data = JSON.parse(e.postData.contents);

    // Optional shared-secret verification
    var expectedSecret =
      PropertiesService.getScriptProperties().getProperty("WEBHOOK_SECRET");
    if (expectedSecret && data.secret !== expectedSecret) {
      return jsonResponse({ success: false, error: "Unauthorized" });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_NAME);
    if (!sheet) {
      var defaultSheet = ss.getSheetByName("Sheet1");
      if (defaultSheet && defaultSheet.getLastRow() === 0) {
        defaultSheet.setName(SHEET_NAME);
        sheet = defaultSheet;
      } else {
        sheet = ss.insertSheet(SHEET_NAME);
      }
    }

    // Create header row on first run
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADERS);
      var headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
      headerRange.setFontWeight("bold");
      headerRange.setBackground("#0B1220");
      headerRange.setFontColor("#F6F3EE");
      sheet.setFrozenRows(1);
    }

    var rowValues = [
      sanitizeCell(data.submittedAtIST),
      sanitizeCell(data.timestamp),
      sanitizeCell(data.source),
      sanitizeCell(data.fullName),
      sanitizeCell(data.email),
      sanitizeCell(data.phone),
      sanitizeCell(data.organisation),
      sanitizeCell(data.designation),
      sanitizeCell(data.enquiryType),
      sanitizeCell(data.message),
    ];

    var nextRow = sheet.getLastRow() + 1;
    var rowRange = sheet.getRange(nextRow, 1, 1, rowValues.length);
    // Format cells as Plain Text before writing so phone numbers (+91...)
    // keep their plus sign and formula injection characters are neutralized.
    rowRange.setNumberFormat("@");
    rowRange.setValues([rowValues]);

    return jsonResponse({ success: true, row: nextRow });
  } catch (err) {
    return jsonResponse({
      success: false,
      error: err && err.message ? err.message : String(err),
    });
  } finally {
    lock.releaseLock();
  }
}

function sanitizeCell(value) {
  if (value === null || value === undefined) return "";
  var str = String(value).trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
