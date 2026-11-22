'use strict';
// Windows- and Obsidian-safe file names.

// Illegal on Windows: < > : " / \ | ? * and control characters.
// Also replaced: # ^ [ ] which break Obsidian links.
const BAD_CHARS = /[<>:"/\\|?*\u0000-\u001f#^[\]]/g;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const MAX_LENGTH = 100;

function sanitizeFilename(name, { maxLength = MAX_LENGTH, fallback = 'Untitled' } = {}) {
  let s = String(name ?? '')
    .replace(BAD_CHARS, '-')
    .replace(/\s+/g, ' ')
    .trim();
  // Count characters, not UTF-16 units, so emoji aren't cut in half.
  const chars = Array.from(s);
  if (chars.length > maxLength) s = chars.slice(0, maxLength).join('');
  // Windows drops trailing dots and spaces, which would change the name.
  s = s.replace(/[. ]+$/, '').replace(/^[ ]+/, '');
  if (!s || /^-+$/.test(s)) s = fallback;
  if (RESERVED.test(s)) s = `${s}_`;
  return s;
}

// First free "<base>.md", "<base> (2).md", ... Calls isFree(fileName) for each candidate.
function uniqueName(base, ext, isFree, limit = 1000) {
  for (let i = 1; i <= limit; i++) {
    const name = i === 1 ? `${base}${ext}` : `${base} (${i})${ext}`;
    if (isFree(name)) return name;
  }
  throw new Error(`No free file name for ${base}`);
}

module.exports = { sanitizeFilename, uniqueName, MAX_LENGTH };
