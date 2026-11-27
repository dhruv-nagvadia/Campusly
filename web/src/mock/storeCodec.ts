/**
 * Small dependency-free LZ77 codec for the simulated database. localStorage holds about 5 million
 * characters per origin and the seed alone used to take 4.95 million, so the database is saved packed.
 *
 * Output is a string whose characters are all between 32 and 32799: no control characters, no
 * surrogates, so every browser stores it as it is. It is synchronous (getDb() stays sync).
 *
 * Bit format (15 bits go into one output character):
 *   header   32 bits: length of the original string
 *   literal  0 + 7 bits (character below 128), or 10 + 16 bits (any other character)
 *   match    11 + 4 bits (bit length of the offset - 1) + offset bits without the top bit + length - 4 as Elias gamma
 */

const MIN_MATCH = 4;
const MAX_MATCH = MIN_MATCH + 32766;
const WINDOW = 65535;
const CHAIN = 24;
const CHAR_BASE = 32;
const CHUNK_BITS = 15;

const bitLength = (v: number): number => 32 - Math.clz32(v);

export function lzPack(text: string): string {
  const n = text.length;
  const a = new Uint16Array(n);
  for (let i = 0; i < n; i++) a[i] = text.charCodeAt(i);

  const out: number[] = [];
  let acc = 0;
  let nbits = 0;
  const put = (value: number, count: number): void => {
    acc = (acc << count) | value;
    nbits += count;
    while (nbits >= CHUNK_BITS) {
      nbits -= CHUNK_BITS;
      out.push(((acc >>> nbits) & 0x7fff) + CHAR_BASE);
      acc &= (1 << nbits) - 1;
    }
  };

  put(n >>> 16, 16);
  put(n & 0xffff, 16);

  const head = new Int32Array(1 << 16).fill(-1);
  const prev = new Int32Array(n);
  const hashAt = (i: number): number => (Math.imul((a[i]! * 257 + a[i + 1]!) * 257 + a[i + 2]!, 0x9e3779b1) ^ Math.imul(a[i + 3]!, 40503)) >>> 16;
  const insert = (i: number): void => {
    if (i + 3 >= n) return;
    const h = hashAt(i);
    prev[i] = head[h]!;
    head[h] = i;
  };

  let i = 0;
  while (i < n) {
    let bestLen = 0;
    let bestOff = 0;
    if (i + 3 < n) {
      let p = head[hashAt(i)]!;
      const limit = Math.min(MAX_MATCH, n - i);
      for (let depth = 0; depth < CHAIN && p >= 0 && i - p <= WINDOW; depth++) {
        if (a[p + bestLen]! === a[i + bestLen]!) {
          let l = 0;
          while (l < limit && a[p + l] === a[i + l]) l++;
          if (l > bestLen) {
            bestLen = l;
            bestOff = i - p;
            if (l === limit) break;
          }
        }
        p = prev[p]!;
      }
    }
    if (bestLen >= MIN_MATCH) {
      const ob = bitLength(bestOff);
      put(3, 2);
      put(ob - 1, 4);
      if (ob > 1) put(bestOff & ((1 << (ob - 1)) - 1), ob - 1);
      const v = bestLen - MIN_MATCH + 1;
      const k = bitLength(v);
      if (k > 1) put(0, k - 1);
      put(v, k);
      for (let j = 0; j < bestLen; j++) insert(i + j);
      i += bestLen;
    } else {
      const c = a[i]!;
      if (c < 128) put(c, 8);
      else {
        put(2, 2);
        put(c, 16);
      }
      insert(i);
      i++;
    }
  }
  if (nbits > 0) put(0, CHUNK_BITS - nbits);
  return fromCodes(out);
}

export function lzUnpack(packed: string): string {
  let pos = 0;
  let acc = 0;
  let nbits = 0;
  const get = (count: number): number => {
    while (nbits < count) {
      acc = (acc << CHUNK_BITS) | (packed.charCodeAt(pos++) - CHAR_BASE);
      nbits += CHUNK_BITS;
    }
    nbits -= count;
    const v = (acc >>> nbits) & ((1 << count) - 1);
    acc &= (1 << nbits) - 1;
    return v;
  };

  const n = get(16) * 65536 + get(16);
  const out = new Uint16Array(n);
  let o = 0;
  while (o < n) {
    const first = get(1);
    if (first === 0) {
      out[o++] = get(7);
    } else if (get(1) === 0) {
      out[o++] = get(16);
    } else {
      const ob = get(4) + 1;
      const offset = ob > 1 ? (1 << (ob - 1)) | get(ob - 1) : 1;
      let k = 1;
      while (get(1) === 0) k++;
      const v = k > 1 ? (1 << (k - 1)) | get(k - 1) : 1;
      const len = v - 1 + MIN_MATCH;
      for (let j = 0; j < len; j++, o++) out[o] = out[o - offset]!;
    }
  }
  return fromCodes(out);
}

/** String.fromCharCode.apply has an argument limit, so long arrays go in blocks. */
function fromCodes(codes: ArrayLike<number>): string {
  const parts: string[] = [];
  for (let i = 0; i < codes.length; i += 8192) {
    parts.push(String.fromCharCode.apply(null, Array.prototype.slice.call(codes, i, i + 8192) as number[]));
  }
  return parts.join('');
}
