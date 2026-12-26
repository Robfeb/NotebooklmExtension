// Generates the extension icons (16/32/48/128 PNG) with a hand-rolled PNG
// encoder (no dependencies): a folder glyph in the accent color.
// Run with: npm run icons
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'icons');
mkdirSync(outDir, { recursive: true });

// --- CRC32 (PNG chunk checksums) ---
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter: none
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// --- Folder glyph with a white "R" (5x7 pixel font), drawn in a 128x128
// logical space and scaled to each size ---
const ACCENT = [0x0b, 0x57, 0xd0, 0xff];
const ACCENT_DARK = [0x08, 0x3f, 0xa8, 0xff];
const WHITE = [0xff, 0xff, 0xff, 0xff];

const GLYPH_R = [
  '11110',
  '10001',
  '10001',
  '11110',
  '10100',
  '10010',
  '10001',
];

function inRoundedRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const qx = x < x0 + r ? x0 + r : x > x1 - r ? x1 - r : x;
  const qy = y < y0 + r ? y0 + r : y > y1 - r ? y1 - r : y;
  const dx = x - qx;
  const dy = y - qy;
  return dx * dx + dy * dy <= r * r;
}

function drawIcon(size) {
  const scale = size / 128;
  const px = Buffer.alloc(size * size * 4); // RGBA, transparent
  const set = (x, y, c) => {
    const i = (y * size + x) * 4;
    px[i] = c[0];
    px[i + 1] = c[1];
    px[i + 2] = c[2];
    px[i + 3] = c[3];
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const lx = (x + 0.5) / scale;
      const ly = (y + 0.5) / scale;
      if (inRoundedRect(lx, ly, 14, 26, 58, 48, 6)) set(x, y, ACCENT_DARK); // tab
      if (inRoundedRect(lx, ly, 10, 40, 118, 106, 10)) set(x, y, ACCENT); // body
      // White "R" centered on the body (glyph cell = 8 logical units)
      const gx = Math.floor((lx - 44) / 8);
      const gy = Math.floor((ly - 48) / 8);
      if (gy >= 0 && gy < 7 && gx >= 0 && gx < 5 && GLYPH_R[gy][gx] === '1') {
        set(x, y, WHITE);
      }
    }
  }
  return px;
}

for (const size of [16, 32, 48, 128]) {
  const png = encodePng(size, size, drawIcon(size));
  const file = join(outDir, `icon${size}.png`);
  writeFileSync(file, png);
  console.log(`${file} (${png.length} bytes)`);
}
