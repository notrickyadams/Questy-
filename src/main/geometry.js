'use strict';
// Pure window-placement maths (no Electron imports, unit-tested).

const COLLAPSED = { width: 96, height: 96 };
const EXPANDED = { width: 360, height: 520 };

// Keep a rect of `size` fully inside `area`.
function clampToArea(pos, size, area) {
  const maxX = area.x + area.width - size.width;
  const maxY = area.y + area.height - size.height;
  return {
    x: Math.round(Math.min(Math.max(pos.x, area.x), maxX)),
    y: Math.round(Math.min(Math.max(pos.y, area.y), maxY)),
  };
}

// Default spot: bottom-right of the work area, with a small margin.
function defaultPosition(area, size = COLLAPSED, margin = 24) {
  return {
    x: area.x + area.width - size.width - margin,
    y: area.y + area.height - size.height - margin,
  };
}

function isValidPoint(p) {
  return p != null && Number.isFinite(p.x) && Number.isFinite(p.y);
}

// Where the board opens, given the collapsed sprite position.
// The board grows to the right of the sprite if it fits, otherwise to the left,
// so the sprite stays in the board's top corner on the same side.
function expandedBounds(spritePos, area) {
  const fitsRight = spritePos.x + EXPANDED.width <= area.x + area.width;
  const anchor = fitsRight ? 'left' : 'right';
  const x = fitsRight ? spritePos.x : spritePos.x + COLLAPSED.width - EXPANDED.width;
  const pos = clampToArea({ x, y: spritePos.y }, EXPANDED, area);
  return { anchor, bounds: { ...pos, ...EXPANDED } };
}

// Reminder pop-out: the pet plus a speech bubble beside it, on whichever side fits.
const ALERT = { width: 300, height: 96 };
function alertBounds(spritePos, area) {
  const fitsRight = spritePos.x + ALERT.width <= area.x + area.width;
  const side = fitsRight ? 'right' : 'left'; // where the bubble goes
  const x = fitsRight ? spritePos.x : spritePos.x + COLLAPSED.width - ALERT.width;
  const pos = clampToArea({ x, y: spritePos.y }, ALERT, area);
  return { side, bounds: { ...pos, ...ALERT } };
}

module.exports = {
  COLLAPSED, EXPANDED, ALERT, clampToArea, defaultPosition, isValidPoint, expandedBounds, alertBounds,
};
