// Vocab Reader logosu ve uygulama ikonları — tek kaynaktan, bağımlılıksız.
//
// Logo: mor → mercan degradeli yuvarlak kare; içinde açık bir kitap, sağ sayfada sarıyla
// vurgulanmış bir satır (okurken işaretlenen kelime) ve köşede küçük bir pırıltı.
//
//   node scripts/make-icon.mjs
//
// Üretilenler:
//   docs/logo.svg            vektör logo (README ve web için)
//   docs/logo.png            256 px
//   desktop/build/icon.png   512 px (Windows ikonu bundan üretilir)
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// 512 birimlik tasarım tuvali
const BG_TOP = [0x7c, 0x5c, 0xff];
const BG_BOTTOM = [0xf2, 0x54, 0x5b];
const WHITE = [255, 255, 255];
const LINE = [0xd8, 0xcf, 0xff];
const HIGHLIGHT = [0xfa, 0xcc, 0x15];

const leftPage = [
  [108, 178],
  [246, 206],
  [246, 384],
  [108, 356],
];
const rightPage = [
  [266, 206],
  [404, 178],
  [404, 356],
  [266, 384],
];

/** Sayfa eğimini izleyen ince satır (paralelkenar) */
function pageLine(page, t, inset, thickness) {
  const [a, b, , d] = page; // üst-sol, üst-sağ, alt-sağ, alt-sol
  const lerp = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  const left = lerp(a, d, t);
  const right = lerp(b, page[2], t);
  const l = lerp(left, right, inset);
  const r = lerp(right, left, inset);
  return [l, r, [r[0], r[1] + thickness], [l[0], l[1] + thickness]];
}

const shapes = [
  { poly: leftPage, color: WHITE },
  { poly: rightPage, color: WHITE },
  ...[0.22, 0.4, 0.58, 0.76].map((t) => ({ poly: pageLine(leftPage, t, 0.14, 10), color: LINE })),
  ...[0.22, 0.58, 0.76].map((t) => ({ poly: pageLine(rightPage, t, 0.14, 10), color: LINE })),
  { poly: pageLine(rightPage, 0.36, 0.08, 22), color: HIGHLIGHT },
  // pırıltı: iki ince eşkenar dörtgen
  { poly: [[408, 72], [420, 112], [408, 152], [396, 112]], color: WHITE },
  { poly: [[368, 112], [408, 100], [448, 112], [408, 124]], color: WHITE },
];

function inPoly(x, y, poly) {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i];
    const [bx, by] = poly[(i + 1) % poly.length];
    const c = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    if (c !== 0) {
      if (sign === 0) sign = Math.sign(c);
      else if (Math.sign(c) !== sign) return false;
    }
  }
  return true;
}

function inRoundedRect(x, y) {
  const r = 112;
  const cx = Math.max(16 + r, Math.min(x, 496 - r));
  const cy = Math.max(16 + r, Math.min(y, 496 - r));
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

function sample(x, y) {
  if (!inRoundedRect(x, y)) return null;
  for (let i = shapes.length - 1; i >= 0; i--) if (inPoly(x, y, shapes[i].poly)) return shapes[i].color;
  const t = (x + y) / 1024;
  return BG_TOP.map((a, i) => Math.round(a + (BG_BOTTOM[i] - a) * t));
}

function renderPng(size) {
  const SS = 4;
  const scale = 512 / size;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0,
        g = 0,
        b = 0,
        hits = 0;
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const c = sample((x + (sx + 0.5) / SS) * scale, (y + (sy + 0.5) / SS) * scale);
          if (!c) continue;
          r += c[0];
          g += c[1];
          b += c[2];
          hits++;
        }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      if (hits) {
        raw[o] = Math.round(r / hits);
        raw[o + 1] = Math.round(g / hits);
        raw[o + 2] = Math.round(b / hits);
      }
      raw[o + 3] = Math.round((hits / (SS * SS)) * 255);
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function renderSvg() {
  const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  const pts = (poly) => poly.map(([x, y]) => `${+x.toFixed(1)},${+y.toFixed(1)}`).join(" ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Vocab Reader">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${hex(BG_TOP)}"/>
      <stop offset="1" stop-color="${hex(BG_BOTTOM)}"/>
    </linearGradient>
  </defs>
  <rect x="16" y="16" width="480" height="480" rx="112" fill="url(#bg)"/>
${shapes.map((s) => `  <polygon points="${pts(s.poly)}" fill="${hex(s.color)}"/>`).join("\n")}
</svg>
`;
}

const outputs = [
  ["docs/logo.png", 256],
  ["desktop/build/icon.png", 512],
];
for (const [rel, size] of outputs) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, renderPng(size));
  console.log(`yazıldı: ${rel} (${size}px)`);
}
fs.writeFileSync(path.join(root, "docs/logo.svg"), renderSvg());
console.log("yazıldı: docs/logo.svg");
