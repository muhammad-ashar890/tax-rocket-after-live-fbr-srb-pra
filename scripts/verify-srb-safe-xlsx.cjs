/* Synthetic adversarial archive checks; no customer files, no live services. */
const assert = require('node:assert/strict');
const XLSX = require('@e965/xlsx');
const JSZip = require('jszip');
const { load } = require('./lib/sales-tax-test-kit.cjs');
const { prepareSrbBankXlsx } = load('lib/sales-tax/srb/safe-bank-xlsx.ts');
const { parseSalesTaxBankSpreadsheet } = load('lib/sales-tax/bank-extract.ts');
const limits = { maxRows: 3000, maxColumns: 100, maxCells: 150000 };
const period = { year: 2026, month: 9 };
const mkbook = () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Date', 'Description', 'Debit'], ['2026-09-01', 'Supplier', 100]]), 'Statement');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', compression: true });
};
const generate = zip => zip.generateAsync({type:'nodebuffer', compression:'DEFLATE'});
const assertRejected = (buffer, pattern = /BANK_XLSX_(INVALID|LIMIT)/) => assert.rejects(() => prepareSrbBankXlsx(buffer), pattern);
function centralEntries(buf) {
  const eocd = buf.length - 22;
  assert.equal(buf.readUInt32LE(eocd), 0x06054b50);
  const count = buf.readUInt16LE(eocd+10), start = buf.readUInt32LE(eocd+16), result = [];
  let c = start;
  for (let i=0; i<count; i++) {
    assert.equal(buf.readUInt32LE(c),0x02014b50);
    const n = buf.readUInt16LE(c+28), e = buf.readUInt16LE(c+30), cm = buf.readUInt16LE(c+32);
    result.push({at:c, local:buf.readUInt32LE(c+42), name:buf.toString('ascii',c+46,c+46+n)});
    c += 46+n+e+cm;
  }
  return result;
}
(async () => {
 const normal = mkbook();
 const sanitized = await prepareSrbBankXlsx(normal);
 assert.equal(parseSalesTaxBankSpreadsheet(sanitized, period, limits).transactions[0].debit, 100);
 const withDescriptor = await JSZip.loadAsync(normal).then(zip => zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',streamFiles:true}));
 assert.equal(parseSalesTaxBankSpreadsheet(await prepareSrbBankXlsx(withDescriptor),period,limits).transactions.length,1,'standard data descriptors work');
 const zip = await JSZip.loadAsync(normal);
 zip.file('xl/huge.bin',Buffer.alloc(4*1024*1024+1,65));
 const bomb = await generate(zip);
 assert.ok(bomb.length < 100000,'compressed bomb fixture is small');
 await assertRejected(bomb,/BANK_XLSX_LIMIT/);
 // Underreported sizes must not defeat the actual inflate bound. Update both
 // local and central headers so that only bounded decompression can stop it.
 const forged = Buffer.from(bomb), h = centralEntries(forged).find(e=>e.name==='xl/huge.bin');
 forged.writeUInt32LE(1,h.at+24); forged.writeUInt32LE(1,h.local+22);
 await assertRejected(forged);
 const total = await JSZip.loadAsync(normal);
 for (let i=0;i<4;i++) total.file(`xl/chunk${i}.bin`,Buffer.alloc(3*1024*1024+1,65));
 await assertRejected(await generate(total), /BANK_XLSX_LIMIT/);
 const many = await JSZip.loadAsync(normal);
 for(let i=0;i<130;i++) many.file(`xl/extra${i}`, 'x');
 await assertRejected(await generate(many), /BANK_XLSX_LIMIT/);
 const traversal = await JSZip.loadAsync(normal); traversal.file('../outside','x');
 await assertRejected(await generate(traversal));
 const corrupt = Buffer.from(normal), entry = centralEntries(corrupt).find(e=>e.name==='xl/workbook.xml');
 corrupt.writeUInt32LE(0,entry.at+16); corrupt.writeUInt32LE(0,entry.local+14);
 await assertRejected(corrupt);
 const truncated = normal.subarray(0,normal.length-5); await assertRejected(truncated);
 const wrongMethod = Buffer.from(normal); const part = centralEntries(wrongMethod)[0];
 wrongMethod.writeUInt16LE(12,part.at+10); wrongMethod.writeUInt16LE(12,part.local+8); await assertRejected(wrongMethod);
 const encrypted = Buffer.from(normal); const first = centralEntries(encrypted)[0];
 encrypted.writeUInt16LE(encrypted.readUInt16LE(first.at+8)|1,first.at+8); await assertRejected(encrypted);
 const zip64 = Buffer.from(normal); zip64.writeUInt16LE(0xffff,zip64.length-12); await assertRejected(zip64);
 const overlap = Buffer.from(normal); const entries = centralEntries(overlap); overlap.writeUInt32LE(entries[0].local,entries[1].at+42); await assertRejected(overlap);
 const duplicate = await JSZip.loadAsync(normal); duplicate.file('XL/WORKBOOK.XML','duplicate'); await assertRejected(await generate(duplicate));
 console.log('SRB bounded XLSX checks passed: real workbook, data descriptor, forged-size bomb, total/part/count caps, malformed, CRC, paths and ZIP format rejection.');
})().catch(e=>{console.error(e);process.exitCode=1});
