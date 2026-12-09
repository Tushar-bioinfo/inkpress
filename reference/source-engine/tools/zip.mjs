import zlib from 'node:zlib';

const DOS_TIME = 0x0000;
const DOS_DATE = 0x5a21; // 2025-01-01 00:00:00
const UTF8_FLAG = 0x0800;
const METHOD_DEFLATE = 8;

function toBuffer(data) {
  if (Buffer.isBuffer(data)) return data;
  if (data instanceof Uint8Array) return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  if (data == null) return Buffer.alloc(0);
  return Buffer.from(String(data), 'utf8');
}

function normalizeName(name) {
  const clean = String(name ?? '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!clean) throw new Error('zip: entry name must not be empty');
  return clean;
}

/**
 * Pack entries into a standard Deflate ZIP buffer using Node built-ins.
 * @param {Array<{name: string, data: Buffer | Uint8Array | string}>} entries
 * @returns {Buffer}
 */
export function zip(entries) {
  if (!Array.isArray(entries)) {
    throw new TypeError('zip: entries must be an array');
  }

  const seen = new Set();
  const localParts = [];
  const cdParts = [];
  let offset = 0;

  for (const entry of entries) {
    const name = normalizeName(entry?.name);
    if (seen.has(name)) {
      throw new Error(`zip: duplicate entry "${name}"`);
    }
    seen.add(name);

    const nameBuf = Buffer.from(name, 'utf8');
    const rawBuf = toBuffer(entry.data);
    const crc = zlib.crc32(rawBuf) >>> 0;
    const compBuf = zlib.deflateRawSync(rawBuf);

    const localHeader = Buffer.allocUnsafe(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(UTF8_FLAG, 6);
    localHeader.writeUInt16LE(METHOD_DEFLATE, 8);
    localHeader.writeUInt16LE(DOS_TIME, 10);
    localHeader.writeUInt16LE(DOS_DATE, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compBuf.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const cdHeader = Buffer.allocUnsafe(46);
    cdHeader.writeUInt32LE(0x02014b50, 0);
    cdHeader.writeUInt16LE(20, 4);
    cdHeader.writeUInt16LE(20, 6);
    cdHeader.writeUInt16LE(UTF8_FLAG, 8);
    cdHeader.writeUInt16LE(METHOD_DEFLATE, 10);
    cdHeader.writeUInt16LE(DOS_TIME, 12);
    cdHeader.writeUInt16LE(DOS_DATE, 14);
    cdHeader.writeUInt32LE(crc, 16);
    cdHeader.writeUInt32LE(compBuf.length, 20);
    cdHeader.writeUInt32LE(rawBuf.length, 24);
    cdHeader.writeUInt16LE(nameBuf.length, 28);
    cdHeader.writeUInt16LE(0, 30);
    cdHeader.writeUInt16LE(0, 32);
    cdHeader.writeUInt16LE(0, 34);
    cdHeader.writeUInt16LE(0, 36);
    cdHeader.writeUInt32LE(0, 38);
    cdHeader.writeUInt32LE(offset, 42);

    localParts.push(localHeader, nameBuf, compBuf);
    cdParts.push(cdHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compBuf.length;
  }

  let cdSize = 0;
  for (const part of cdParts) cdSize += part.length;

  const eocd = Buffer.allocUnsafe(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(seen.size, 8);
  eocd.writeUInt16LE(seen.size, 10);
  eocd.writeUInt32LE(cdSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...cdParts, eocd]);
}
