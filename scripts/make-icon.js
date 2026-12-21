// Dibuja el ícono de LoL Recorder y lo guarda como assets/icon.ico (+ icon.png).
// Sin dependencias: pinta píxeles con supermuestreo, codifica PNG con zlib y arma el ICO.
// Uso: node scripts/make-icon.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const C = {
  tile: [28, 28, 30],
  edge: [48, 48, 52],
  housing: [15, 15, 16],
  rec: [255, 69, 58],
  recHi: [255, 128, 118],
  track: [58, 58, 61],
  amber: [232, 163, 61],
};

// Formas en coordenadas 0..1. Devuelve el color del píxel o null (transparente).
function shade(x, y, size, opts = {}) {
  const small = opts.tray || size <= 24;
  const lamp = opts.lamp || C.rec;
  const inRound = (x0, y0, x1, y1, r) => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    const cx = Math.min(Math.max(x, x0 + r), x1 - r);
    const cy = Math.min(Math.max(y, y0 + r), y1 - r);
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  };
  const inCircle = (cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;

  if (!inRound(0.03, 0.03, 0.97, 0.97, 0.22)) return null;
  let col = inRound(0.05, 0.05, 0.95, 0.95, 0.2) ? C.tile : C.edge;

  if (small) {
    // A 16-24 px solo se lee la luz REC
    if (inCircle(0.5, 0.5, 0.3)) col = C.housing;
    if (inCircle(0.5, 0.5, 0.22)) col = lamp;
    return col;
  }
  const cy = 0.42;
  if (inCircle(0.5, cy, 0.25)) col = C.housing;
  if (inCircle(0.5, cy, 0.19)) col = C.rec;
  if (inCircle(0.44, cy - 0.06, 0.06)) col = C.recHi; // brillo de la lámpara
  // línea de tiempo con el tramo visto en ámbar y el cursor
  if (inRound(0.2, 0.74, 0.8, 0.8, 0.03)) col = x < 0.56 ? C.amber : C.track;
  if (inRound(0.545, 0.69, 0.575, 0.85, 0.012)) col = C.amber;
  return col;
}

function render(size, opts) {
  const ss = 4; // supermuestreo para bordes suaves
  const px = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let pxx = 0; pxx < size; pxx++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const c = shade((pxx + (sx + 0.5) / ss) / size, (py + (sy + 0.5) / ss) / size, size, opts);
          if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
        }
      }
      const i = (py * size + pxx) * 4;
      if (a) { px[i] = r / a; px[i + 1] = g / a; px[i + 2] = b / a; px[i + 3] = (a / (ss * ss)) * 255; }
    }
  }
  return px;
}

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf) {
  let c = -1;
  for (const byte of buf) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, opts) {
  const px = render(size, opts);
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 bits, RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function ico(sizes, opts) {
  const pngs = sizes.map((s) => png(s, opts));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
  let offset = 6 + 16 * sizes.length;
  const entries = sizes.map((s, i) => {
    const e = Buffer.alloc(16);
    e[0] = s >= 256 ? 0 : s; e[1] = s >= 256 ? 0 : s;
    e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
    e.writeUInt32LE(pngs[i].length, 8); e.writeUInt32LE(offset, 12);
    offset += pngs[i].length;
    return e;
  });
  return Buffer.concat([header, ...entries, ...pngs]);
}

const out = path.join(__dirname, '..', 'assets');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'icon.ico'), ico([16, 24, 32, 48, 64, 128, 256]));
fs.writeFileSync(path.join(out, 'icon.png'), png(256));
// Bandeja del sistema: la luz REC gris en reposo y roja mientras graba
fs.writeFileSync(path.join(out, 'tray-idle.ico'), ico([16, 20, 24, 32, 40, 48], { tray: true, lamp: [120, 120, 126] }));
fs.writeFileSync(path.join(out, 'tray-rec.ico'), ico([16, 20, 24, 32, 40, 48], { tray: true }));
console.log('Íconos listos en assets/');
