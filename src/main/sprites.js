'use strict';
// Custom pets: PNG sprite sheets dropped into <userData>/sprites.
// A sheet is one row of square frames, left to right:
//   idle, blink, happy, excited, sleepy   (missing frames fall back to idle)
// Frame size = image height (8 to 128 px). No Electron imports.

const fs = require('fs');
const path = require('path');
const PetArt = require('../shared/petArt');
const { renderArt } = require('./pixelIcon');

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_SHEETS = 30;

const README = `QuestPet custom sprites
=======================

Drop PNG sprite sheets in this folder, then pick one in QuestPet > Settings > Pet.

Format: one row of square frames, left to right:
  1. idle   2. blink   3. happy   4. excited   5. sleepy
Frame size is the image height (8 to 128 pixels). A 32 px pet with all five
frames is a 160 x 32 PNG. Missing frames fall back to idle. Use transparency
for the background. Keep files under 2 MB.

example-blob.png is the built-in pet in this format.
`;

// Width and height from a PNG header, or null if it isn't a PNG.
function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47 || buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function exampleSheet() {
  const frames = PetArt.FRAME_ORDER.map((name) => PetArt.FRAMES[name]);
  const rows = frames[0].map((_, y) => frames.map((f) => f[y]).join(''));
  return renderArt(rows, PetArt.PALETTE, 1).png;
}

function createSpriteLibrary(dir, { log = console } = {}) {
  function ensureFolder() {
    if (fs.existsSync(dir)) return;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'README.txt'), README);
    fs.writeFileSync(path.join(dir, 'example-blob.png'), exampleSheet());
  }

  function list() {
    try { ensureFolder(); } catch (err) { log.warn('[sprites]', err.message); return []; }
    const sheets = [];
    for (const file of fs.readdirSync(dir).filter((f) => /\.png$/i.test(f)).sort().slice(0, MAX_SHEETS)) {
      try {
        const full = path.join(dir, file);
        if (fs.statSync(full).size > MAX_BYTES) continue;
        const buf = fs.readFileSync(full);
        const size = pngSize(buf);
        if (!size || size.height < 8 || size.height > 128 || size.width < size.height) continue;
        sheets.push({
          id: file,
          name: file.replace(/\.png$/i, ''),
          frameSize: size.height,
          frames: Math.floor(size.width / size.height),
          dataUrl: `data:image/png;base64,${buf.toString('base64')}`,
        });
      } catch (err) {
        log.warn('[sprites] skipped', file, err.message);
      }
    }
    return sheets;
  }

  return { dir, list, ensureFolder };
}

module.exports = { createSpriteLibrary, pngSize, exampleSheet };
