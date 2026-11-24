// Zero-dependency pure-JS ZIP archive builder (STORE method 0, IEEE CRC-32, UTF-8 filenames).
// Works identically in browsers (Web Worker / main thread) and Node.js.

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

const textEncoder = new TextEncoder();

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toUint8Array(data) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return textEncoder.encode(String(data == null ? '' : data));
}

function dosDateTime(dateInput) {
  let d = dateInput instanceof Date ? dateInput : new Date(dateInput || Date.now());
  if (Number.isNaN(d.getTime())) d = new Date();
  const year = Math.max(0, Math.min(127, d.getFullYear() - 1980));
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const hours = d.getHours();
  const minutes = d.getMinutes();
  const seconds = Math.floor(d.getSeconds() / 2);
  const time = (hours << 11) | (minutes << 5) | seconds;
  const date = (year << 9) | (month << 5) | day;
  return { time, date };
}

function uniqueZipEntryName(name, usedNames) {
  const normalized = String(name || '')
    .replace(/\\/g, '/')
    .replace(/^[A-Za-z]:/, '')
    .split('/')
    .filter((seg) => seg && seg !== '.' && seg !== '..' && !/^[A-Za-z]:$/.test(seg))
    .map((seg) => seg.replace(/:/g, '_'))
    .join('/');
  const clean = normalized || 'file';
  if (!usedNames.has(clean)) {
    usedNames.add(clean);
    return clean;
  }
  const slash = clean.lastIndexOf('/');
  const dot = clean.lastIndexOf('.');
  const hasExt = dot > slash && dot > 0;
  const stem = hasExt ? clean.slice(0, dot) : clean;
  const ext = hasExt ? clean.slice(dot) : '';
  let idx = 2;
  let candidate = `${stem}_${idx}${ext}`;
  while (usedNames.has(candidate)) {
    idx += 1;
    candidate = `${stem}_${idx}${ext}`;
  }
  usedNames.add(candidate);
  return candidate;
}

/**
 * Build a standard ZIP archive (Uint8Array) from [{ name, data, date? }].
 */
export function buildZipBytes(entries, now = new Date()) {
  const { time, date } = dosDateTime(now);
  const localChunks = [];
  const centralChunks = [];
  const usedNames = new Set();
  let offset = 0;

  const normalizedEntries = (entries || []).filter((entry) => entry && entry.name);
  if (normalizedEntries.length > 0xffff) {
    throw new Error(`ZIP archive entry count (${normalizedEntries.length}) exceeds classic ZIP limit (65,535).`);
  }
  for (const entry of normalizedEntries) {
    const cleanName = uniqueZipEntryName(entry.name, usedNames);
    const nameBytes = textEncoder.encode(cleanName);
    const dataBytes = toUint8Array(entry.data);
    const crc = crc32(dataBytes);
    const size = dataBytes.length;
    const entryTs = (entry.date || entry.mtime) ? dosDateTime(entry.date || entry.mtime) : { time, date };

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed: 2.0
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // compression: 0 = STORE
    lv.setUint16(10, entryTs.time, true);
    lv.setUint16(12, entryTs.date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 filename flag
    cv.setUint16(10, 0, true); // STORE
    cv.setUint16(12, entryTs.time, true);
    cv.setUint16(14, entryTs.date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
    if (offset > 0xffffffff) {
      throw new Error('ZIP archive size exceeds 4 GB classic ZIP limit.');
    }
  }

  const centralOffset = offset;
  let centralSize = 0;
  for (const chunk of centralChunks) centralSize += chunk.length;

  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, normalizedEntries.length, true);
  ev.setUint16(10, normalizedEntries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, centralOffset, true);
  ev.setUint16(20, 0, true);

  const totalLength = centralOffset + centralSize + endRecord.length;
  if (totalLength > 0xffffffff) {
    throw new Error('ZIP archive total length exceeds 4 GB classic ZIP limit.');
  }
  const output = new Uint8Array(totalLength);
  let cursor = 0;
  for (const chunk of localChunks) {
    output.set(chunk, cursor);
    cursor += chunk.length;
  }
  for (const chunk of centralChunks) {
    output.set(chunk, cursor);
    cursor += chunk.length;
  }
  output.set(endRecord, cursor);
  return output;
}
