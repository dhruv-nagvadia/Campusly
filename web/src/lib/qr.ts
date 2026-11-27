/**
 * Small QR code encoder for the admission share link (Flow 10, screen 5). No library: the project adds no new dependency.
 *
 * Scope: byte mode (UTF-8), error correction level L, versions 1 to 6 (up to 134 bytes). That is enough for one
 * branch link such as https://school.example/admission/BOPAL?src=hoarding. Longer text throws QrTooLongError and the
 * screen shows the link only.
 *
 * Steps follow ISO/IEC 18004: bit stream, Reed-Solomon codewords over GF(256) (polynomial 0x11D), block interleave,
 * function patterns, zig-zag placement, eight masks scored by the penalty rules, format bits (BCH 15,5, xor 0x5412).
 * src/lib/qr.test.ts checks the format bits and the Reed-Solomon codewords against the published reference values and
 * decodes the matrix again.
 */

export interface QrCode {
  version: number;
  /** Modules per side: 17 + 4 * version. */
  size: number;
  mask: number;
  /** modules[row][column], true = dark. */
  modules: boolean[][];
}

export class QrTooLongError extends Error {
  constructor(public readonly length: number) {
    super(`The text is ${length} bytes; a QR code made here holds at most ${QR_MAX_BYTES}.`);
    this.name = 'QrTooLongError';
  }
}

interface VersionSpec {
  version: number;
  /** All codewords (data + error correction). */
  rawCodewords: number;
  /** Error correction codewords in each block. */
  eccPerBlock: number;
  blocks: number;
}

/** Level L only. */
export const QR_VERSIONS: readonly VersionSpec[] = [
  { version: 1, rawCodewords: 26, eccPerBlock: 7, blocks: 1 },
  { version: 2, rawCodewords: 44, eccPerBlock: 10, blocks: 1 },
  { version: 3, rawCodewords: 70, eccPerBlock: 15, blocks: 1 },
  { version: 4, rawCodewords: 100, eccPerBlock: 20, blocks: 1 },
  { version: 5, rawCodewords: 134, eccPerBlock: 26, blocks: 1 },
  { version: 6, rawCodewords: 172, eccPerBlock: 18, blocks: 2 },
];

export const dataCodewordsOf = (spec: VersionSpec): number => spec.rawCodewords - spec.eccPerBlock * spec.blocks;

/** Byte mode header is 4 + 8 bits for versions 1 to 9. */
export const QR_MAX_BYTES = dataCodewordsOf(QR_VERSIONS[QR_VERSIONS.length - 1] as VersionSpec) - 2;

/** ECC level L in the format bits. */
const ECC_L_BITS = 0b01;

// ---------------------------------------------------------------- Reed-Solomon over GF(256)

function gfMultiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function rsGenerator(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = gfMultiply(result[j] as number, root);
      if (j + 1 < result.length) result[j] = (result[j] as number) ^ (result[j + 1] as number);
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

/** Error correction codewords for one block of data codewords. */
export function rsEncode(data: readonly number[], degree: number): number[] {
  const divisor = rsGenerator(degree);
  const result = new Array<number>(degree).fill(0);
  for (const b of data) {
    const factor = b ^ (result.shift() as number);
    result.push(0);
    divisor.forEach((coef, i) => {
      result[i] = (result[i] as number) ^ gfMultiply(coef, factor);
    });
  }
  return result;
}

// ---------------------------------------------------------------- format bits

/** The 15 format bits for ECC level L and a mask (bit 0 is the least significant). */
export function qrFormatBits(mask: number): number {
  const data = (ECC_L_BITS << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

// ---------------------------------------------------------------- matrix

const bitOf = (value: number, i: number): boolean => ((value >>> i) & 1) !== 0;

interface Grid {
  size: number;
  modules: boolean[][];
  isFunction: boolean[][];
}

function emptyGrid(size: number): boolean[][] {
  return Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
}

function setFunction(g: Grid, x: number, y: number, dark: boolean): void {
  (g.modules[y] as boolean[])[x] = dark;
  (g.isFunction[y] as boolean[])[x] = true;
}

function drawFormat(g: Grid, mask: number): void {
  const bits = qrFormatBits(mask);
  const { size } = g;
  // First copy, around the top left finder
  for (let i = 0; i <= 5; i++) setFunction(g, 8, i, bitOf(bits, i));
  setFunction(g, 8, 7, bitOf(bits, 6));
  setFunction(g, 8, 8, bitOf(bits, 7));
  setFunction(g, 7, 8, bitOf(bits, 8));
  for (let i = 9; i < 15; i++) setFunction(g, 14 - i, 8, bitOf(bits, i));
  // Second copy, under the top right and beside the bottom left finder
  for (let i = 0; i < 8; i++) setFunction(g, size - 1 - i, 8, bitOf(bits, i));
  for (let i = 8; i < 15; i++) setFunction(g, 8, size - 15 + i, bitOf(bits, i));
  setFunction(g, 8, size - 8, true); // the always dark module
}

function drawFunctionPatterns(version: number): Grid {
  const size = 17 + 4 * version;
  const g: Grid = { size, modules: emptyGrid(size), isFunction: emptyGrid(size) };
  for (let i = 0; i < size; i++) {
    setFunction(g, 6, i, i % 2 === 0);
    setFunction(g, i, 6, i % 2 === 0);
  }
  const centers: [number, number][] = [
    [3, 3],
    [size - 4, 3],
    [3, size - 4],
  ];
  for (const [cx, cy] of centers) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && x < size && y >= 0 && y < size) setFunction(g, x, y, dist !== 2 && dist !== 4);
      }
    }
  }
  if (version > 1) {
    const c = size - 7; // 18, 22, 26, 30, 34 for versions 2 to 6
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) setFunction(g, c + dx, c + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }
  drawFormat(g, 0); // reserves the format modules; redrawn once the mask is chosen
  return g;
}

/** Which modules are function patterns (not data) for a version. Used by the tests to decode again. */
export function qrFunctionModules(version: number): boolean[][] {
  return drawFunctionPatterns(version).isFunction;
}

/** True when the mask flips the module at row i, column j. */
export function qrMaskFlips(mask: number, i: number, j: number): boolean {
  switch (mask) {
    case 0:
      return (i + j) % 2 === 0;
    case 1:
      return i % 2 === 0;
    case 2:
      return j % 3 === 0;
    case 3:
      return (i + j) % 3 === 0;
    case 4:
      return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0;
    case 5:
      return ((i * j) % 2) + ((i * j) % 3) === 0;
    case 6:
      return (((i * j) % 2) + ((i * j) % 3)) % 2 === 0;
    default:
      return (((i + j) % 2) + ((i * j) % 3)) % 2 === 0;
  }
}

function placeData(g: Grid, codewords: readonly number[]): void {
  const { size } = g;
  const total = codewords.length * 8;
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // the timing column is skipped
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!(g.isFunction[y] as boolean[])[x] && i < total) {
          (g.modules[y] as boolean[])[x] = bitOf(codewords[i >>> 3] as number, 7 - (i & 7));
          i++;
        }
      }
    }
  }
}

function countOf(text: string, part: string): number {
  let n = 0;
  for (let at = text.indexOf(part); at !== -1; at = text.indexOf(part, at + 1)) n++;
  return n;
}

/** Penalty score of the four rules (lower is better to scan). */
function penaltyOf(m: boolean[][]): number {
  const n = m.length;
  const at = (y: number, x: number): boolean => (m[y] as boolean[])[x] as boolean;
  let score = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let a = 0; a < n; a++) {
      const line = Array.from({ length: n }, (_, b) => (pass === 0 ? at(a, b) : at(b, a)));
      let run = 1;
      for (let b = 1; b <= n; b++) {
        if (b < n && line[b] === line[b - 1]) run++;
        else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      const text = line.map((v) => (v ? '1' : '0')).join('');
      score += 40 * (countOf(text, '00001011101') + countOf(text, '10111010000'));
    }
  }
  for (let y = 0; y < n - 1; y++) {
    for (let x = 0; x < n - 1; x++) {
      if (at(y, x) === at(y, x + 1) && at(y, x) === at(y + 1, x) && at(y, x) === at(y + 1, x + 1)) score += 3;
    }
  }
  const dark = m.reduce((sum, row) => sum + row.filter(Boolean).length, 0);
  const total = n * n;
  score += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
  return score;
}

/** Data codewords of one byte mode segment: header, bytes, terminator, padding. */
function dataCodewordsFor(bytes: readonly number[], capacity: number): number[] {
  const bits: number[] = [];
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, 8);
  bytes.forEach((b) => push(b, 8));
  push(0, Math.min(4, capacity * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  const words: number[] = [];
  for (let i = 0; i < bits.length; i += 8) words.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; words.length < capacity; pad ^= 0xec ^ 0x11) words.push(pad);
  return words;
}

/** Splits into blocks, adds error correction and interleaves. */
function withEcc(data: readonly number[], spec: VersionSpec): number[] {
  const { blocks, eccPerBlock, rawCodewords } = spec;
  const shortBlocks = blocks - (rawCodewords % blocks);
  const shortLength = Math.floor(rawCodewords / blocks) - eccPerBlock;
  const parts: { data: number[]; ecc: number[] }[] = [];
  for (let b = 0, at = 0; b < blocks; b++) {
    const length = shortLength + (b < shortBlocks ? 0 : 1);
    const part = data.slice(at, at + length);
    at += length;
    parts.push({ data: part, ecc: rsEncode(part, eccPerBlock) });
  }
  const out: number[] = [];
  for (let i = 0; i <= shortLength; i++) {
    parts.forEach((p, b) => {
      if (i !== shortLength || b >= shortBlocks) out.push(p.data[i] as number);
    });
  }
  for (let i = 0; i < eccPerBlock; i++) parts.forEach((p) => out.push(p.ecc[i] as number));
  return out;
}

/** Makes the smallest QR code (version 1 to 6, level L) that holds the text. Throws QrTooLongError when it is too long. */
export function encodeQr(text: string): QrCode {
  const bytes = Array.from(new TextEncoder().encode(text));
  const spec = QR_VERSIONS.find((v) => bytes.length <= dataCodewordsOf(v) - 2);
  if (!spec) throw new QrTooLongError(bytes.length);

  const codewords = withEcc(dataCodewordsFor(bytes, dataCodewordsOf(spec)), spec);
  const base = drawFunctionPatterns(spec.version);
  placeData(base, codewords);

  let best: { mask: number; modules: boolean[][]; score: number } | null = null;
  for (let mask = 0; mask < 8; mask++) {
    const g: Grid = { size: base.size, modules: base.modules.map((row) => row.slice()), isFunction: base.isFunction };
    for (let y = 0; y < g.size; y++) {
      for (let x = 0; x < g.size; x++) {
        if (!(g.isFunction[y] as boolean[])[x] && qrMaskFlips(mask, y, x)) {
          const line = g.modules[y] as boolean[];
          line[x] = !line[x];
        }
      }
    }
    drawFormat(g, mask);
    const score = penaltyOf(g.modules);
    if (!best || score < best.score) best = { mask, modules: g.modules, score };
  }
  const chosen = best as { mask: number; modules: boolean[][] };
  return { version: spec.version, size: base.size, mask: chosen.mask, modules: chosen.modules };
}

// ---------------------------------------------------------------- SVG

export interface QrSvgOptions {
  /** Quiet zone in modules; the standard asks for 4. */
  margin?: number;
  dark?: string;
  light?: string;
  /** Accessible name. */
  title?: string;
  /** Pixel size when the file is saved; the screen sizes the picture with CSS. */
  pixels?: number;
}

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** SVG text of the code: one path, dark modules joined in runs. Dark on light always, so a scanner reads it in either theme. */
export function qrToSvg(qr: QrCode, options: QrSvgOptions = {}): string {
  const { margin = 4, dark = '#000000', light = '#ffffff', title = 'QR code', pixels } = options;
  const full = qr.size + margin * 2;
  let path = '';
  for (let y = 0; y < qr.size; y++) {
    const line = qr.modules[y] as boolean[];
    let x = 0;
    while (x < qr.size) {
      if (!line[x]) {
        x++;
        continue;
      }
      let end = x;
      while (end < qr.size && line[end]) end++;
      path += `M${x + margin} ${y + margin}h${end - x}v1h-${end - x}z`;
      x = end;
    }
  }
  const sizeAttrs = pixels ? ` width="${pixels}" height="${pixels}"` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}"${sizeAttrs} role="img" aria-label="${escapeXml(title)}" shape-rendering="crispEdges">` +
    `<title>${escapeXml(title)}</title>` +
    `<rect width="${full}" height="${full}" fill="${light}"/>` +
    `<path d="${path}" fill="${dark}"/>` +
    `</svg>`
  );
}
