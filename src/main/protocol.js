'use strict';
// questpet:// links, used by the buttons on Windows notifications.
// Windows launches the app with the link; the single-instance lock forwards
// it to the running copy.

const PROTOCOL = 'questpet';
const OPS = new Set(['open', 'start', 'snooze', 'complete']);

function actionUrl(op, id) {
  return `${PROTOCOL}://${op}?id=${encodeURIComponent(id)}`;
}

function findActionUrl(argv) {
  return (argv || []).find((a) => typeof a === 'string' && a.toLowerCase().startsWith(`${PROTOCOL}:`)) || null;
}

// Returns { op, id } or null for anything unexpected.
function parseAction(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== `${PROTOCOL}:`) return null;
  const op = (u.hostname || u.pathname.replace(/^\/+/, '')).replace(/\/+$/, '').toLowerCase();
  const id = u.searchParams.get('id');
  if (!OPS.has(op)) return null;
  if (op !== 'open' && !id) return null;
  if (id && !/^[\w-]{1,64}$/.test(id)) return null;
  return { op, id };
}

module.exports = { PROTOCOL, actionUrl, findActionUrl, parseAction };
