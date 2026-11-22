'use strict';
// Generates the app icons from the built-in pet art (no image editor needed):
//   assets/icons/icon.png  256x256
//   assets/icons/icon.ico  16, 32, 48 and 256 px (PNG-compressed ICO entries)
// Run with `npm run icons` (also runs before `npm run dist`).

const fs = require('fs');
const path = require('path');
const PetArt = require('../src/shared/petArt');
const { renderArt } = require('../src/main/pixelIcon');

// Idle pet, trimmed of empty rows and padded to a 16x16 square.
function iconRows() {
  const rows = PetArt.compose(PetArt.FRAMES.idle, 0, {}).rows.filter((r) => /[^.]/.test(r));
  const width = rows[0].length;
  while (rows.length < width) {
    if (rows.length % 2) rows.unshift('.'.repeat(width)); else rows.push('.'.repeat(width));
  }
  return rows;
}

// Scale up with whole pixels and centre inside a size x size canvas.
function iconPng(size) {
  const rows = iconRows();
  const scale = Math.max(1, Math.floor(size / rows.length));
  const pad = Math.floor((size - rows.length * scale) / (2 * scale));
  const padded = rows.length * scale === size ? rows : (() => {
    const cells = Math.ceil(size / scale);
    const blank = '.'.repeat(cells);
    const side = '.'.repeat(pad);
    const out = [];
    for (let i = 0; i < pad; i++) out.push(blank);
    for (const r of rows) out.push((side + r).padEnd(cells, '.'));
    while (out.length < cells) out.push(blank);
    return out;
  })();
  const art = renderArt(padded, PetArt.PALETTE, scale);
  if (art.width !== size) throw new Error(`icon ${size}: got ${art.width}px`);
  return art.png;
}

function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  const dir = Buffer.alloc(16 * images.length);
  let offset = 6 + dir.length;
  images.forEach(({ size, png }, i) => {
    const o = i * 16;
    dir[o] = size >= 256 ? 0 : size;     // 0 means 256
    dir[o + 1] = size >= 256 ? 0 : size;
    dir.writeUInt16LE(1, o + 4);          // colour planes
    dir.writeUInt16LE(32, o + 6);         // bits per pixel
    dir.writeUInt32LE(png.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += png.length;
  });
  return Buffer.concat([header, dir, ...images.map((i) => i.png)]);
}

const outDir = path.join(__dirname, '..', 'assets', 'icons');
fs.mkdirSync(outDir, { recursive: true });
const sizes = [16, 32, 48, 256];
const images = sizes.map((size) => ({ size, png: iconPng(size) }));
fs.writeFileSync(path.join(outDir, 'icon.png'), images[images.length - 1].png);
fs.writeFileSync(path.join(outDir, 'icon.ico'), ico(images));
console.log(`icons written to ${path.relative(process.cwd(), outDir)} (${sizes.join(', ')} px)`);
