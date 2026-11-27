/**
 * A small reader for the list of files inside a .zip, written by hand so no library is needed.
 * It reads only the "central directory" at the end of the zip (names and sizes), never the photos themselves,
 * so a zip of hundreds of megabytes is not loaded into memory. Zip64 archives (over 4 GB) are not supported.
 */

export class ZipError extends Error {}

export interface ZipEntry {
  name: string;
  /** Size in bytes after unpacking. */
  size: number;
}

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const EOCD_MIN = 22;
const MAX_COMMENT = 0xffff;
const UTF8_FLAG = 0x0800;

const UNREADABLE = 'This zip file could not be read. Check that it is a real .zip file and is not password protected.';

/** Blob.arrayBuffer is in every current browser; FileReader covers older ones and the test browser. */
function bytesOf(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

function decodeName(bytes: Uint8Array, flags: number): string {
  if (flags & UTF8_FLAG) return new TextDecoder('utf-8').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** The files in a zip with their unpacked sizes. Folders are included (their names end with a slash and their size is 0). */
export async function readZipEntries(file: Blob): Promise<ZipEntry[]> {
  if (file.size < EOCD_MIN) throw new ZipError(UNREADABLE);

  const tailSize = Math.min(file.size, EOCD_MIN + MAX_COMMENT);
  const tailStart = file.size - tailSize;
  const tail = new DataView(await bytesOf(file.slice(tailStart)));

  let eocd = -1;
  for (let i = tailSize - EOCD_MIN; i >= 0; i--) {
    if (tail.getUint32(i, true) === EOCD_SIGNATURE) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ZipError(UNREADABLE);

  const count = tail.getUint16(eocd + 10, true);
  const directorySize = tail.getUint32(eocd + 12, true);
  const directoryStart = tail.getUint32(eocd + 16, true);
  if (count === 0xffff || directorySize === 0xffffffff || directoryStart === 0xffffffff) {
    throw new ZipError('This zip file is too large to read in the browser. Split the photos into smaller zips, for example one per class.');
  }
  if (directoryStart + directorySize > file.size) throw new ZipError(UNREADABLE);

  const buffer = await bytesOf(file.slice(directoryStart, directoryStart + directorySize));
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const entries: ZipEntry[] = [];
  let at = 0;
  for (let n = 0; n < count; n++) {
    if (at + 46 > buffer.byteLength || view.getUint32(at, true) !== CENTRAL_SIGNATURE) throw new ZipError(UNREADABLE);
    const flags = view.getUint16(at + 8, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const nameEnd = at + 46 + nameLength;
    if (nameEnd > buffer.byteLength) throw new ZipError(UNREADABLE);
    entries.push({ name: decodeName(bytes.subarray(at + 46, nameEnd), flags), size });
    at = nameEnd + extraLength + commentLength;
  }
  return entries;
}
