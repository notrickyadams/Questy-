'use strict';
// The pet window: one frameless, transparent, always-on-top window that
// switches between the 96x96 sprite and the 360x520 quest board.

const path = require('path');
const { BrowserWindow, screen } = require('electron');
const {
  COLLAPSED, clampToArea, defaultPosition, isValidPoint, expandedBounds, alertBounds,
} = require('./geometry');

function workAreaFor(pos, size = COLLAPSED) {
  return screen.getDisplayMatching({ ...pos, ...size }).workArea;
}

function createPetWindow(store) {
  const saved = store.get().window;
  let collapsedPos = isValidPoint(saved)
    ? clampToArea(saved, COLLAPSED, workAreaFor(saved))
    : defaultPosition(screen.getPrimaryDisplay().workArea);

  let expanded = false;
  let quitting = false;
  let drag = null;

  const win = new BrowserWindow({
    ...collapsedPos,
    ...COLLAPSED,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    title: 'QuestPet',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Sound effects (e.g. reminders) must play without a click first.
      autoplayPolicy: 'no-user-gesture-required',
    },
  });

  win.setAlwaysOnTop(true, 'floating');
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.showInactive());

  // Alt+F4 hides instead of quitting; Quit lives in the tray.
  win.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      win.hide();
    }
  });

  let blurGuard = 0;
  win.on('blur', () => {
    if (expanded && !drag && !blurGuard) win.webContents.send('pet:request-collapse');
  });

  // Run something that opens a dialog (e.g. folder picker) without the board
  // collapsing when the dialog takes focus.
  async function withoutBlurCollapse(fn) {
    blurGuard++;
    try {
      return await fn();
    } finally {
      setTimeout(() => { blurGuard--; if (expanded) win.focus(); }, 200);
    }
  }

  function savePosition() {
    store.update((s) => { s.window = { ...collapsedPos }; });
  }

  function setCollapsedBounds() {
    win.setBounds({ ...collapsedPos, ...COLLAPSED });
  }

  function expand() {
    if (!win.isVisible()) win.show();
    const { anchor, bounds } = expandedBounds(collapsedPos, workAreaFor(collapsedPos));
    expanded = true;
    win.setBounds(bounds);
    win.focus();
    return { anchor };
  }

  // Widen the window for the reminder bubble. Doesn't take focus.
  function alert() {
    if (expanded) return { side: null };
    if (!win.isVisible()) win.showInactive();
    const { side, bounds } = alertBounds(collapsedPos, workAreaFor(collapsedPos));
    win.setBounds(bounds);
    return { side };
  }

  function collapse() {
    expanded = false;
    setCollapsedBounds();
    return { ok: true };
  }

  // Dragging follows the real cursor from the main process, so fast moves
  // can't "lose" the window the way renderer mouse events can.
  function dragStart() {
    if (expanded || drag) return;
    const c = screen.getCursorScreenPoint();
    const [wx, wy] = win.getPosition();
    drag = { dx: c.x - wx, dy: c.y - wy };
    drag.timer = setInterval(() => {
      const p = screen.getCursorScreenPoint();
      win.setBounds({ x: p.x - drag.dx, y: p.y - drag.dy, ...COLLAPSED });
    }, 16);
  }

  function dragEnd() {
    if (!drag) return;
    clearInterval(drag.timer);
    drag = null;
    const b = win.getBounds();
    collapsedPos = clampToArea(b, COLLAPSED, workAreaFor(b));
    setCollapsedBounds();
    savePosition();
  }

  function moveCollapsedTo(pos) {
    collapsedPos = clampToArea(pos, COLLAPSED, workAreaFor(pos));
    if (!expanded) setCollapsedBounds();
    savePosition();
  }

  function show() {
    if (!win.isVisible()) win.showInactive();
  }

  function toggleVisible() {
    if (win.isVisible()) win.hide();
    else win.showInactive();
  }

  return {
    win,
    expand,
    alert,
    collapse,
    dragStart,
    dragEnd,
    moveCollapsedTo,
    withoutBlurCollapse,
    show,
    toggleVisible,
    isExpanded: () => expanded,
    getCollapsedPos: () => ({ ...collapsedPos }),
    setQuitting: () => { quitting = true; },
  };
}

module.exports = { createPetWindow };
