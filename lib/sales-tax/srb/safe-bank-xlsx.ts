import { inflateRawSync } from "node:zlib";
import JSZip from "jszip";

// Conservative limits specific to SRB bank uploads, not a general XLSX sanitizer.
const MAX_ENTRIES = 128;
const MAX_ENTRY_BYTES = 4 * 1024 * 1024;
const MAX_EXPANDED_BYTES = 12 * 1024 * 1024;
const MAX_ARCHIVE_BYTES = 8 * 1024 * 1024;
const invalid = () => new Error("BANK_XLSX_INVALID");
const tooLarge = () => new Error("BANK_XLSX_LIMIT");

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let bit = 0; bit < 8; bit++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  return c >>> 0;
});
function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Inspect the ZIP directory, inflate each part with a hard actual-output bound,
 * check sizes and CRCs, then rebuild a STORE-only archive for SheetJS. Never pass
 * the original untrusted ZIP to SheetJS. ZIP64, encrypted, multi-disk, duplicate,
 * unsafe-path and unsupported-compression archives are deliberately rejected.
 * This reduces archive expansion risks but is not parser isolation or rate limiting.
 */
export async function prepareSrbBankXlsx(bytes: Buffer): Promise<Buffer> {
  if (bytes.length > MAX_ARCHIVE_BYTES) throw tooLarge();
  if (bytes.length < 22) throw invalid();
  let end = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 65557); at--) {
    if (bytes.readUInt32LE(at) === 0x06054b50 && at + 22 + bytes.readUInt16LE(at + 20) === bytes.length) { end = at; break; }
  }
  if (end < 0 || bytes.readUInt16LE(end + 4) !== 0 || bytes.readUInt16LE(end + 6) !== 0) throw invalid();
  const count = bytes.readUInt16LE(end + 10);
  const directoryLength = bytes.readUInt32LE(end + 12);
  const directoryStart = bytes.readUInt32LE(end + 16);
  if (count !== bytes.readUInt16LE(end + 8) || count === 0 || count === 0xffff || directoryLength === 0xffffffff || directoryStart === 0xffffffff) throw invalid();
  if (count > MAX_ENTRIES) throw tooLarge();
  if (directoryStart + directoryLength !== end) throw invalid();

  const out = new JSZip();
  const names = new Set<string>();
  const spans: Array<[number, number]> = [];
  let cursor = directoryStart, total = 0;
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > end || bytes.readUInt32LE(cursor) !== 0x02014b50) throw invalid();
    const flags = bytes.readUInt16LE(cursor + 8), method = bytes.readUInt16LE(cursor + 10);
    const crc = bytes.readUInt32LE(cursor + 16), packed = bytes.readUInt32LE(cursor + 20), expanded = bytes.readUInt32LE(cursor + 24);
    const nameLength = bytes.readUInt16LE(cursor + 28), extraLength = bytes.readUInt16LE(cursor + 30), commentLength = bytes.readUInt16LE(cursor + 32);
    const disk = bytes.readUInt16LE(cursor + 34), local = bytes.readUInt32LE(cursor + 42);
    const next = cursor + 46 + nameLength + extraLength + commentLength;
    if (next > end || !nameLength || nameLength > 255 || disk !== 0 || packed === 0xffffffff || expanded === 0xffffffff || local === 0xffffffff || (flags & ~0x080e) !== 0 || (method !== 0 && method !== 8)) throw invalid();
    const rawName = bytes.subarray(cursor + 46, cursor + 46 + nameLength);
    const name = rawName.toString("ascii");
    // OOXML part paths are ASCII; reject aliases, traversal, and ambiguous paths.
    if (!/^[\x21-\x7e]+$/.test(name) || rawName.some((b) => b > 0x7e) || name.includes("\\") || name.startsWith("/") || name.split("/").some((p, j, a) => p === "." || p === ".." || (!p && j !== a.length - 1))) throw invalid();
    const canonical = name.toLowerCase();
    if (names.has(canonical)) throw invalid();
    names.add(canonical);
    if (expanded > MAX_ENTRY_BYTES || total + expanded > MAX_EXPANDED_BYTES) throw tooLarge();
    if (local + 30 > directoryStart || bytes.readUInt32LE(local) !== 0x04034b50) throw invalid();
    const localNameLength = bytes.readUInt16LE(local + 26), localExtraLength = bytes.readUInt16LE(local + 28);
    const dataStart = local + 30 + localNameLength + localExtraLength, dataEnd = dataStart + packed;
    if (bytes.readUInt16LE(local + 6) !== flags || bytes.readUInt16LE(local + 8) !== method || dataEnd > directoryStart || dataStart < local || !bytes.subarray(local + 30, local + 30 + localNameLength).equals(rawName)) throw invalid();
    if (!(flags & 8) && (bytes.readUInt32LE(local + 14) !== crc || bytes.readUInt32LE(local + 18) !== packed || bytes.readUInt32LE(local + 22) !== expanded)) throw invalid();
    if (spans.some(([start, stop]) => local < stop && dataEnd > start)) throw invalid();
    spans.push([local, dataEnd]);
    const input = bytes.subarray(dataStart, dataEnd);
    let contents: Buffer;
    try {
      contents = method === 0 ? input : inflateRawSync(input, { maxOutputLength: Math.min(MAX_ENTRY_BYTES, MAX_EXPANDED_BYTES - total) || 1 });
    } catch { throw invalid(); }
    if (contents.length > MAX_ENTRY_BYTES || total + contents.length > MAX_EXPANDED_BYTES) throw tooLarge();
    if (contents.length !== expanded || crc32(contents) !== crc || (name.endsWith("/") && contents.length !== 0)) throw invalid();
    total += contents.length;
    if (!name.endsWith("/")) out.file(name, contents, { binary: true, createFolders: false, compression: "STORE" });
    cursor = next;
  }
  if (cursor !== end || !names.has("[content_types].xml") || !names.has("xl/workbook.xml")) throw invalid();
  return out.generateAsync({ type: "nodebuffer", compression: "STORE" });
}
