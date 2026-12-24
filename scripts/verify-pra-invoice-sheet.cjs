// PRA invoice spreadsheet reader: strict headers, per-row validation shared with
// the manual form, all-or-nothing results, byte/row caps and safe cell reading.
// No SRB or FBR tax rule is involved and no PRA portal format is assumed.
const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const Module = require('node:module'); const ts = require('typescript');
const ExcelJS = require('exceljs');
const rootDir = path.resolve(__dirname, '..');
function load(relative, replacements = {}) { const f = path.join(rootDir, relative); const m = new Module(f, module); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f)); const orig = m.require.bind(m); m.require = (id) => Object.hasOwn(replacements, id) ? replacements[id] : orig(id); m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, f); return m.exports; }

const work = load('lib/sales-tax/pra/workpapers.ts');
const sheet = load('lib/sales-tax/pra/invoice-sheet.ts', { './workpapers': work });
const HEADERS = sheet.PRA_INVOICE_SHEET_HEADERS;
// Advisory repeated-number detection must not conflate sales/purchases, mutate
// input, assume same-number means the same supplier, or miss unreadable records.
{
 const existing=[{schemaVersion:3,data:{direction:'SALES',number:' INV-1 '}},{schemaVersion:3,data:{direction:'PURCHASE',number:'P-1'}}];
 const incoming=[{number:'inv-1'},{number:' INV-1 '},{number:'P-1'}]; const before=JSON.stringify({existing,incoming});
 const warnings=sheet.praInvoiceImportRepeatWarnings('SALES',incoming,existing);
 assert.equal(warnings.length,2);assert.match(warnings.join(' '),/2 imported invoice row\(s\) have a number already saved/);assert.match(warnings.join(' '),/repeat a number within this file/);assert.match(warnings.join(' '),/not a confirmed duplicate/);
 assert.equal(JSON.stringify({existing,incoming}),before);assert.deepEqual(sheet.praInvoiceImportRepeatWarnings('PURCHASE',[{number:'INV-1'}],existing),[]);
 assert.match(sheet.praInvoiceImportRepeatWarnings('SALES',[],[{schemaVersion:99,data:{direction:'SALES',number:'X'}}]).join(' '),/could not be compared/);
}

const bytesOf = (text) => new TextEncoder().encode(text);

assert.equal(HEADERS.length, 17, 'every invoice workpaper field except direction becomes a column');
assert.equal(HEADERS.includes('Invoice direction'), false, 'the direction can never come from a file');
assert.deepEqual(HEADERS.slice(0, 2), ['Invoice number', 'Invoice date']);

const csvRow = (cells) => cells.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',');
const csvOf = (rows, headers = HEADERS) => [csvRow(headers), ...rows.map(csvRow)].join('\r\n');
const rowOf = (partial) => HEADERS.map((header) => partial[header] ?? '');
const good = { 'Invoice number': 'INV-1', 'Invoice date': '2026-11-04', 'Other party name': 'Buyer One', 'Value before tax (PKR)': '1000.00', 'Tax shown on invoice (PKR)': '150.00', 'Total shown on invoice (PKR)': '1150.00' };
const parse = (bytes, filename, direction = 'SALES') => sheet.parsePraInvoiceImport({ bytes, filename, direction });

(async () => {
  // --- a valid CSV -----------------------------------------------------------
  let result = await parse(bytesOf(csvOf([rowOf(good)])), 'invoices.csv');
  assert.equal(result.ok, true);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].direction, 'SALES', 'the step, not the file, sets the direction');
  assert.equal(result.rows[0].number, 'INV-1');
  assert.equal(result.rows[0].date, '2026-11-04');
  assert.equal(result.rows[0].value, '1000.00');
  assert.deepEqual(result.warnings, [], 'a clean sheet produces no warnings');

  result = await parse(bytesOf(csvOf([rowOf(good)])), 'invoices.csv', 'PURCHASE');
  assert.equal(result.rows[0].direction, 'PURCHASE');

  // The newly added return grouping column is optional for previously downloaded sheets.
  const oldHeaders = HEADERS.filter(h => !['Return grouping (your selection)', 'Invoice tax rate (%)'].includes(h));
  const oldCells = oldHeaders.map(h => good[h] ?? '');
  result = await parse(bytesOf(csvOf([oldCells], oldHeaders)), 'old-template.csv');
  assert.equal(result.ok, true, 'older 15-column templates still import');
  assert.equal(Object.hasOwn(result.rows[0], 'returnGroup'), false, 'an old sheet is never silently classified');
  const phase3bHeaders = HEADERS.filter(h => h !== 'Invoice tax rate (%)');
  result = await parse(bytesOf(csvOf([phase3bHeaders.map(h => good[h] ?? '')], phase3bHeaders)), 'phase3b.csv');
  assert.equal(result.ok, true, 'the previous 16-column template imports'); assert.equal(Object.hasOwn(result.rows[0], 'invoiceRate'), false);
  result = await parse(bytesOf(csvOf([rowOf({...good, 'Invoice tax rate (%)':'16.50'})])), 'rate.csv');
  assert.equal(result.ok, true); assert.equal(result.rows[0].invoiceRate, '16.50'); assert.equal(result.rows[0].tax, '150.00', 'import does not rewrite tax');
  result = await parse(bytesOf(csvOf([rowOf({...good, 'Invoice tax rate (%)':'100.01'})])), 'bad-rate.csv');
  assert.equal(result.ok, false, 'above 100 percent rejected');
  result = await parse(bytesOf(csvOf([rowOf({...good, 'Return grouping (your selection)':'Service export — review for return'})])), 'export.csv');
  assert.equal(result.ok, true); assert.equal(result.rows[0].returnGroup, 'EXPORT_SERVICE');
  result = await parse(bytesOf(csvOf([rowOf({...good, 'Return grouping (your selection)':'EXPORT_SERVICE'})])), 'wrong-direction.csv', 'PURCHASE');
  assert.equal(result.ok, false, 'an export group cannot be stored as a purchase');
  result = await parse(bytesOf(csvOf([rowOf({...good, 'Return grouping (your selection)':'IMPORTED_GOODS'})])), 'wrong-direction.csv', 'SALES');
  assert.equal(result.ok, false, 'an import group cannot be stored as a sale');

  // --- formatting is normalised, and every normalisation is reported ----------
  result = await parse(bytesOf(csvOf([rowOf({ ...good, 'Invoice date': '04/11/2026', 'Value before tax (PKR)': 'Rs 1,000.00', 'Tax treatment as manually recorded': 'Taxable — user recorded', 'Supplier ATL information (user recorded)': 'reported active' })])), 'invoices.csv');
  assert.equal(result.ok, true);
  assert.equal(result.rows[0].date, '2026-11-04', 'day/month/year becomes ISO');
  assert.equal(result.rows[0].value, '1000.00', 'currency labels and separators are stripped');
  assert.equal(result.rows[0].treatment, 'TAXABLE', 'a select accepts its on-screen label');
  assert.equal(result.rows[0].supplierAtl, 'REPORTED_ACTIVE');
  assert.equal(result.warnings.length, 1, 'one warning per row, listing every conversion in it');
  assert.ok(result.warnings[0].startsWith('Row 2 —'), 'the warning names the sheet row');
  assert.match(result.warnings[0], /Invoice date:.*Other|Invoice date:/, 'the converted fields are named');
  assert.match(result.warnings.join(' '), /converted to YYYY-MM-DD/);
  assert.match(result.warnings.join(' '), /currency label were removed/);
  assert.match(result.warnings.join(' '), /matched by its on-screen label/);

  // --- the template round-trips, and its note rows are skipped loudly ---------
  const template = sheet.buildPraInvoiceImportTemplate('SALES');
  assert.match(template, /^\uFEFF"Invoice number","Invoice date"/, 'the template starts with the exact headers');
  assert.equal(template.includes('Invoice direction'), false);
  result = await parse(bytesOf(template + csvRow(rowOf(good)) + '\r\n'), 'template.csv');
  assert.equal(result.ok, true, 'the shipped template imports without editing');
  assert.equal(result.rows.length, 1);
  assert.deepEqual(result.skippedCommentRows, [2, 3, 4], 'note rows are counted');
  assert.match(result.warnings.join(' '), /Skipped template note row\(s\): 2, 3, 4\./);

  // --- blank and note rows never become records -------------------------------
  const mixedText = [
    csvRow(HEADERS),
    csvRow(rowOf(good)),
    csvRow(rowOf({})),
    '"# a template note row"',
    csvRow(rowOf({ ...good, 'Invoice number': 'INV-2' })),
  ].join('\r\n');
  result = await parse(bytesOf(mixedText), 'mixed.csv');
  assert.equal(result.ok, true);
  assert.deepEqual(result.rows.map((row) => row.number), ['INV-1', 'INV-2']);
  assert.equal(result.skippedBlankRows, 0, 'a fully empty CSV line never reaches the row loop');
  assert.equal(result.skippedCommentRows.length, 1);

  // A row with content outside the template columns is reported, never trimmed.
  const raggedText = [csvRow(HEADERS), csvRow([...rowOf(good), 'stray value'])].join('\r\n');
  result = await parse(bytesOf(raggedText), 'ragged.csv');
  assert.equal(result.ok, false);
  assert.match(result.rowErrors[0].message, /columns outside the template/);
  assert.match(result.rowErrors[0].message, /stray value/);
  // A real invoice whose number starts with "#" is data, not a comment.
  result = await parse(bytesOf(csvOf([rowOf({ ...good, 'Invoice number': '#12' })])), 'hash.csv');
  assert.equal(result.ok, true);
  assert.equal(result.rows[0].number, '#12', 'a row with other values is never dropped as a note');

  // --- header discipline ------------------------------------------------------
  result = await parse(bytesOf(csvOf([rowOf(good)], [...HEADERS.slice(0, 5), 'PRA service code', ...HEADERS.slice(5)])), 'unknown.csv');
  assert.equal(result.ok, false);
  assert.match(result.error, /Unrecognised column\(s\): pra service code/);
  assert.equal(result.rows, undefined, 'nothing is returned for a rejected file');

  result = await parse(bytesOf(csvOf([rowOf(good)], HEADERS.filter((header) => header !== 'Supplier ATL information (user recorded)'))), 'missing.csv');
  assert.equal(result.ok, false);
  assert.match(result.error, /Missing column\(s\): Supplier ATL information/);

  result = await parse(bytesOf(csvOf([rowOf(good)], ['Invoice direction', ...HEADERS])), 'direction.csv');
  assert.equal(result.ok, false);
  assert.match(result.error, /Remove the “Invoice direction” column/);
  assert.match(result.error, /sales invoices only/);

  // Column order does not matter: the header names decide.
  const shuffled = [...HEADERS].reverse();
  result = await parse(bytesOf([csvRow(shuffled), csvRow(shuffled.map((header) => good[header] ?? ''))].join('\r\n')), 'shuffled.csv');
  assert.equal(result.ok, true);
  assert.equal(result.rows[0].number, 'INV-1');
  assert.equal(result.rows[0].total, '1150.00');

  // --- per-row validation is the manual form's validation ---------------------
  result = await parse(bytesOf(csvOf([rowOf(good), rowOf({ ...good, 'Invoice number': '' }), rowOf({ ...good, 'Invoice date': 'not a date' })])), 'bad.csv');
  assert.equal(result.ok, false);
  assert.match(result.error, /2 row\(s\) could not be accepted, so nothing was imported/);
  assert.deepEqual(result.rowErrors.map((row) => row.rowNumber), [3, 4], 'sheet row numbers, header is row 1');
  assert.match(result.rowErrors[0].message, /Invoice number is required/);
  assert.match(result.rowErrors[1].message, /Invoice date/);
  assert.equal(result.rows, undefined, 'all-or-nothing: a partly valid file imports nothing');

  result = await parse(bytesOf(csvOf([rowOf({ ...good, 'Value before tax (PKR)': '1000.0.0' })])), 'money.csv');
  assert.equal(result.ok, false);
  assert.match(result.rowErrors[0].message, /non-negative number with up to two decimal places/);

  result = await parse(bytesOf(csvOf([rowOf({ ...good, 'Tax treatment as manually recorded': 'MAYBE' })])), 'select.csv');
  assert.equal(result.ok, false);
  assert.match(result.rowErrors[0].message, /Choose a valid tax treatment as manually recorded/);

  result = await parse(bytesOf(csvOf([rowOf({ ...good, 'Other party name': 'x'.repeat(200) })])), 'long.csv');
  assert.equal(result.ok, false);
  assert.match(result.rowErrors[0].message, /Other party name is too long/);

  // Control characters are stripped rather than stored.
  result = await parse(bytesOf(csvOf([rowOf({ ...good, 'Other party name': 'Buy\u0000er\u0007 One' })])), 'control.csv');
  assert.equal(result.ok, true);
  assert.equal(result.rows[0].counterparty, 'Buy er  One');

  // --- caps and file-type guards ---------------------------------------------
  const many = Array.from({ length: sheet.MAX_PRA_IMPORT_ROWS + 1 }, (unused, index) => rowOf({ ...good, 'Invoice number': `INV-${index}` }));
  result = await parse(bytesOf(csvOf(many)), 'many.csv');
  assert.equal(result.ok, false);
  assert.match(result.error, new RegExp(`limit is ${sheet.MAX_PRA_IMPORT_ROWS} per import`));

  result = await parse(new Uint8Array(sheet.MAX_PRA_IMPORT_BYTES + 1), 'huge.csv');
  assert.equal(result.ok, false);
  assert.match(result.error, /exceeds the 4 MB limit/);

  result = await parse(bytesOf(''), 'empty.csv');
  assert.equal(result.ok, false);
  assert.match(result.error, /empty/);

  result = await parse(bytesOf(csvOf([rowOf(good)])), 'invoice.pdf');
  assert.equal(result.ok, false);
  assert.match(result.error, /PDF, JPG and PNG invoices are added with the document upload above/);

  result = await parse(bytesOf('not a workbook at all'), 'fake.xlsx');
  assert.equal(result.ok, false);
  assert.match(result.error, /does not look like a valid Excel/);

  result = await parse(bytesOf(csvOf([])), 'header-only.csv');
  assert.equal(result.ok, false);
  assert.match(result.error, /No invoice rows were found below the header row/);

  result = await parse(bytesOf(csvOf([rowOf(good)])), 'invoices.csv', 'OTHER');
  assert.equal(result.ok, false);
  assert.match(result.error, /Choose the sales or purchase invoice step first/);

  // --- a real .xlsx workbook --------------------------------------------------
  let workbook = new ExcelJS.Workbook();
  let worksheet = workbook.addWorksheet('Invoices');
  worksheet.addRow(HEADERS);
  worksheet.addRow(HEADERS.map((header) => {
    if (header === 'Invoice number') return 'INV-X1';
    if (header === 'Invoice date') return new Date(Date.UTC(2026, 10, 4));
    if (header === 'Value before tax (PKR)') return 1250.5;
    if (header === 'Other party name') return { richText: [{ text: 'Rich ' }, { text: 'Text Party' }] };
    if (header === 'Tax shown on invoice (PKR)') return { formula: 'A1*2', result: 187.58 };
    return '';
  }));
  result = await parse(new Uint8Array(await workbook.xlsx.writeBuffer()), 'invoices.xlsx');
  assert.equal(result.ok, true);
  assert.equal(result.rows[0].number, 'INV-X1');
  assert.equal(result.rows[0].date, '2026-11-04', 'a real Excel date cell becomes ISO text');
  assert.equal(result.rows[0].value, '1250.5');
  assert.equal(result.rows[0].counterparty, 'Rich Text Party');
  assert.equal(result.rows[0].tax, '187.58', 'a formula contributes its cached result only');
  assert.equal(result.rows[0].direction, 'SALES');

  // A second sheet is ignored: only the first is read, like the SRB importer.
  workbook = new ExcelJS.Workbook();
  worksheet = workbook.addWorksheet('Invoices');
  worksheet.addRow(HEADERS);
  worksheet.addRow(rowOf(good));
  workbook.addWorksheet('Other').addRow(['anything']);
  result = await parse(new Uint8Array(await workbook.xlsx.writeBuffer()), 'two-sheets.xlsx');
  assert.equal(result.ok, true);
  assert.equal(result.rows.length, 1);

  // An .xlsm is accepted by extension and still checked for the ZIP signature.
  result = await parse(bytesOf(csvOf([rowOf(good)]).replace(/,/g, ';')), 'renamed.xlsm');
  assert.equal(result.ok, false);
  assert.match(result.error, /does not look like a valid Excel/);

  console.log('PRA invoice sheet reader: strict headers, shared per-row validation, all-or-nothing, normalisation warnings, note/blank row reporting, caps, file-type guards and real xlsx cells passed.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
