import { describe, expect, it } from 'vitest';
import {
  dataCodewordsOf,
  encodeQr,
  qrFormatBits,
  qrFunctionModules,
  qrMaskFlips,
  QR_MAX_BYTES,
  QR_VERSIONS,
  QrTooLongError,
  qrToSvg,
  rsEncode,
  type QrCode,
} from './qr';

/** Format strings for ECC level L, masks 0 to 7, as printed in ISO/IEC 18004 (most significant bit first). */
const FORMAT_REFERENCE = [
  '111011111000100',
  '111001011110011',
  '111110110101010',
  '111100010011101',
  '110011000101111',
  '110001100011000',
  '110110001000001',
  '110100101110110',
];

const at = (m: boolean[][], r: number, c: number): boolean => (m[r] as boolean[])[c] as boolean;

/** Reads the code back the way a scanner does, without using the encoder's placement code. */
function decode(qr: QrCode): string {
  const { size, modules, version } = qr;
  const isFunction = qrFunctionModules(version);

  // Format: first copy
  const first: number[] = [];
  for (let i = 0; i <= 5; i++) first.push(at(modules, i, 8) ? 1 : 0);
  first.push(at(modules, 7, 8) ? 1 : 0, at(modules, 8, 8) ? 1 : 0, at(modules, 8, 7) ? 1 : 0);
  for (let i = 9; i < 15; i++) first.push(at(modules, 8, 14 - i) ? 1 : 0);
  const second: number[] = [];
  for (let i = 0; i < 8; i++) second.push(at(modules, 8, size - 1 - i) ? 1 : 0);
  for (let i = 8; i < 15; i++) second.push(at(modules, size - 15 + i, 8) ? 1 : 0);
  expect(second).toEqual(first);
  const value = first.reduce((sum, bit, i) => sum | (bit << i), 0);
  const mask = FORMAT_REFERENCE.findIndex((s) => parseInt(s, 2) === value);
  expect(mask).toBe(qr.mask);

  // Data bits, columns in pairs from the right, skipping column 6
  const bits: number[] = [];
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    const col = right <= 6 ? right - 1 : right;
    for (let step = 0; step < size; step++) {
      const y = upward ? size - 1 - step : step;
      for (const x of [col, col - 1]) {
        if (at(isFunction, y, x)) continue;
        bits.push(at(modules, y, x) !== qrMaskFlips(mask, y, x) ? 1 : 0);
      }
    }
    upward = !upward;
  }
  const spec = QR_VERSIONS[version - 1]!;
  const words: number[] = [];
  for (let i = 0; i + 8 <= bits.length && words.length < spec.rawCodewords; i += 8) words.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  expect(words).toHaveLength(spec.rawCodewords);

  // De-interleave and check every block's error correction
  const perBlock = dataCodewordsOf(spec) / spec.blocks;
  const data: number[] = [];
  for (let b = 0; b < spec.blocks; b++) {
    const block: number[] = [];
    for (let i = 0; i < perBlock; i++) block.push(words[i * spec.blocks + b]!);
    const ecc: number[] = [];
    for (let i = 0; i < spec.eccPerBlock; i++) ecc.push(words[perBlock * spec.blocks + i * spec.blocks + b]!);
    expect(rsEncode(block, spec.eccPerBlock)).toEqual(ecc);
    data.push(...block);
  }

  // Byte mode segment
  const stream = data.map((w) => w.toString(2).padStart(8, '0')).join('');
  expect(stream.slice(0, 4)).toBe('0100');
  const length = parseInt(stream.slice(4, 12), 2);
  const bytes: number[] = [];
  for (let i = 0; i < length; i++) bytes.push(parseInt(stream.slice(12 + i * 8, 20 + i * 8), 2));
  return new TextDecoder().decode(new Uint8Array(bytes));
}

describe('QR format bits', () => {
  it('match the standard for ECC level L and all eight masks', () => {
    for (let mask = 0; mask < 8; mask++) {
      expect(qrFormatBits(mask).toString(2).padStart(15, '0')).toBe(FORMAT_REFERENCE[mask]);
    }
  });
});

describe('QR Reed-Solomon', () => {
  it('gives the published error correction codewords for HELLO WORLD (version 1-Q)', () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236];
    expect(rsEncode(data, 13)).toEqual([168, 72, 22, 82, 217, 54, 156, 0, 46, 15, 180, 122, 16]);
  });

  it('has a zero remainder when the codeword is divided again (data + ecc)', () => {
    const data = [64, 20, 134, 22, 198, 198, 240, 236, 17, 236, 17, 236, 17, 236, 17, 236, 17, 236, 17];
    const ecc = rsEncode(data, 7);
    expect(ecc).toHaveLength(7);
    expect(rsEncode([...data, ...ecc], 7)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });
});

describe('QR sizes', () => {
  it('uses the right data capacity for each version', () => {
    expect(QR_VERSIONS.map(dataCodewordsOf)).toEqual([19, 34, 55, 80, 108, 136]);
    expect(QR_MAX_BYTES).toBe(134);
  });

  it('picks the smallest version that holds the text', () => {
    expect(encodeQr('a'.repeat(17)).version).toBe(1);
    expect(encodeQr('a'.repeat(18)).version).toBe(2);
    expect(encodeQr('a'.repeat(32)).version).toBe(2);
    expect(encodeQr('a'.repeat(53)).version).toBe(3);
    expect(encodeQr('a'.repeat(78)).version).toBe(4);
    expect(encodeQr('a'.repeat(106)).version).toBe(5);
    expect(encodeQr('a'.repeat(134)).version).toBe(6);
    expect(encodeQr('a'.repeat(134)).size).toBe(41);
  });

  it('refuses text that is too long', () => {
    expect(() => encodeQr('a'.repeat(135))).toThrow(QrTooLongError);
  });
});

describe('QR code structure', () => {
  const qr = encodeQr('https://campusly.example/admission/BOPAL?src=hoarding');

  it('has finder patterns, timing lines and the dark module', () => {
    const m = qr.modules;
    const corners: [number, number][] = [
      [0, 0],
      [0, qr.size - 7],
      [qr.size - 7, 0],
    ];
    for (const [r, c] of corners) {
      for (let i = 0; i < 7; i++) {
        expect(at(m, r, c + i)).toBe(true);
        expect(at(m, r + 6, c + i)).toBe(true);
        expect(at(m, r + i, c)).toBe(true);
        expect(at(m, r + i, c + 6)).toBe(true);
      }
      expect(at(m, r + 3, c + 3)).toBe(true);
      expect(at(m, r + 1, c + 1)).toBe(false);
    }
    for (let i = 8; i < qr.size - 8; i++) {
      expect(at(m, 6, i)).toBe(i % 2 === 0);
      expect(at(m, i, 6)).toBe(i % 2 === 0);
    }
    expect(at(m, qr.size - 8, 8)).toBe(true);
  });

  it('has an alignment pattern from version 2', () => {
    expect(qr.version).toBeGreaterThanOrEqual(2);
    const c = qr.size - 7;
    expect(at(qr.modules, c, c)).toBe(true);
    expect(at(qr.modules, c - 1, c)).toBe(false);
    expect(at(qr.modules, c - 2, c - 2)).toBe(true);
  });

  it('is the same every time for the same text', () => {
    expect(encodeQr('https://campusly.example/admission/BOPAL?src=hoarding').modules).toEqual(qr.modules);
  });
});

describe('QR decode round trip', () => {
  const samples = [
    'A',
    'https://campusly.example/admission/BOPAL',
    'https://campusly.example/admission/BOPAL?src=hoarding',
    'https://campusly.example/admission/BOPAL?src=newspaper-june-2027&utm=a&x=' + 'y'.repeat(30),
    'x'.repeat(100),
    'https://campusly.example/admission/BOPAL?ref=' + 'z'.repeat(88),
    'Campusly éગ',
  ];
  it.each(samples)('reads back %s', (text) => {
    expect(decode(encodeQr(text))).toBe(text);
  });

  it('reads back every length from 1 to 134 bytes', () => {
    for (let n = 1; n <= QR_MAX_BYTES; n++) {
      const text = Array.from({ length: n }, (_, i) => String.fromCharCode(97 + ((i * 7) % 26))).join('');
      expect(decode(encodeQr(text))).toBe(text);
    }
  });
});

describe('QR svg', () => {
  it('draws a dark on light picture with the quiet zone and an accessible name', () => {
    const qr = encodeQr('https://campusly.example/admission/BOPAL');
    const svg = qrToSvg(qr, { title: 'QR code for Bopal Branch' });
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain(`viewBox="0 0 ${qr.size + 8} ${qr.size + 8}"`);
    expect(svg).toContain('aria-label="QR code for Bopal Branch"');
    expect(svg).toContain('fill="#ffffff"');
    expect(svg).toContain('fill="#000000"');
    // Every dark module is in the path: count the area of the runs
    const area = [...svg.matchAll(/h(\d+)v1/g)].reduce((sum, m) => sum + Number(m[1]), 0);
    expect(area).toBe(qr.modules.flat().filter(Boolean).length);
  });

  it('escapes the title', () => {
    const svg = qrToSvg(encodeQr('a'), { title: 'A & "B" <c>' });
    expect(svg).toContain('A &amp; &quot;B&quot; &lt;c&gt;');
  });
});
