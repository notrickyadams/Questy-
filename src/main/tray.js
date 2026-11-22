'use strict';

const { Tray, Menu, nativeImage } = require('electron');
const PetArt = require('../shared/petArt');
const { renderArt } = require('./pixelIcon');

function trayImage() {
  const img = nativeImage.createEmpty();
  for (const scale of [1, 2]) {
    const { width, height, png } = renderArt(PetArt.FRAMES.idle, PetArt.PALETTE, scale);
    img.addRepresentation({ scaleFactor: scale, width, height, buffer: png });
  }
  return img;
}

function createTray({ ctl, onSettings, onQuit }) {
  const tray = new Tray(trayImage());
  tray.setToolTip('QuestPet');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Show / Hide', click: () => ctl.toggleVisible() },
    { label: 'Settings', click: onSettings },
    { type: 'separator' },
    { label: 'Quit QuestPet', click: onQuit },
  ]));
  tray.on('click', () => ctl.toggleVisible());
  return tray;
}

module.exports = { createTray };
