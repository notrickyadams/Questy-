'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('zlib');
const PetArt = require('../src/shared/petArt');
const { renderArt } = require('../src/main/pixelIcon');

test('every sprite frame is a full 16x16 grid using palette colours', () => {
  for (const [name, rows] of Object.entries(PetArt.FRAMES)) {
    assert.equal(rows.length, PetArt.SIZE, `${name} height`);
    rows.forEach((row, i) => {
      assert.equal(row.length, PetArt.SIZE, `${name} row ${i} width`);
      for (const ch of row) assert.ok(ch === '.' || ch in PetArt.PALETTE, `${name} row ${i} has unknown '${ch}'`);
    });
  }
});

test('tray icon renders as a valid PNG at 1x and 2x', () => {
  for (const scale of [1, 2]) {
    const { width, height, png } = renderArt(PetArt.FRAMES.idle, PetArt.PALETTE, scale);
    assert.equal(width, 16 * scale);
    assert.equal(height, 16 * scale);
    assert.equal(png.subarray(1, 4).toString('ascii'), 'PNG');
    // IDAT inflates to one filter byte plus 4 bytes per pixel per row.
    const idatStart = png.indexOf('IDAT') + 4;
    const idatLen = png.readUInt32BE(idatStart - 8);
    const raw = zlib.inflateSync(png.subarray(idatStart, idatStart + idatLen));
    assert.equal(raw.length, (width * 4 + 1) * height);
  }
});
