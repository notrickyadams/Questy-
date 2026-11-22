// Built-in placeholder pet, drawn as a 16x16 grid. Shared by the renderer
// (canvas sprite) and the main process (tray icon). Works as a CommonJS
// module and as a classic <script> that sets window.PetArt.
(function (root) {
  'use strict';

  // Sweetie 16 palette by GrafxKid.
  const PALETTE = {
    K: '#1a1c2c', // outline
    B: '#41a6f6', // body
    L: '#73eff7', // highlight
    D: '#3b5dc9', // shade
    W: '#f4f4f4', // eye white
    C: '#ef7d57', // cheeks
    G: '#38b764', // leaf
    g: '#a7f070', // light leaf
    Y: '#ffcd75', // gold
    R: '#b13e53', // red
    N: '#29366f', // night blue
    P: '#5d275d', // purple
    O: '#ef7d57', // orange
  };

  const IDLE = [
    '................',
    '.....KKKKKK.....',
    '...KKLLBBBBKK...',
    '..KLLBBBBBBBBK..',
    '.KLBBBBBBBBBBBK.',
    '.KLBBWWBBBBWWBK.',
    'KBBBBWKBBBBWKBBK',
    'KBBBBWKBBBBWKBBK',
    'KBCCBBBBBBBBCCBK',
    'KBBBBBBKKBBBBBBK',
    'KBBBBBBBBBBBBBBK',
    'KDBBBBBBBBBBBBDK',
    '.KDDBBBBBBBBDDK.',
    '..KKDDDDDDDDKK..',
    '....KKKKKKKK....',
    '................',
  ];

  // Copy a frame and change single pixels: [[row, col, char], ...]
  function patch(rows, changes) {
    const grid = rows.map((r) => [...r]);
    for (const [r, c, ch] of changes) grid[r][c] = ch;
    return grid.map((r) => r.join(''));
  }

  const BLINK = patch(IDLE, [
    [5, 5, 'B'], [5, 6, 'B'], [5, 11, 'B'], [5, 12, 'B'],
    [6, 5, 'B'], [6, 6, 'B'], [6, 11, 'B'], [6, 12, 'B'],
    [7, 5, 'K'], [7, 6, 'K'], [7, 11, 'K'], [7, 12, 'K'],
  ]);

  // ^ ^ eyes and an open smile.
  const HAPPY = patch(BLINK, [
    [7, 5, 'B'], [7, 6, 'B'], [7, 11, 'B'], [7, 12, 'B'],
    [5, 5, 'K'], [5, 6, 'K'], [5, 11, 'K'], [5, 12, 'K'],
    [6, 4, 'K'], [6, 7, 'K'], [6, 10, 'K'], [6, 13, 'K'],
    [9, 6, 'K'], [9, 9, 'K'], [10, 7, 'C'], [10, 8, 'C'], [10, 6, 'K'], [10, 9, 'K'], [11, 7, 'K'], [11, 8, 'K'],
  ]);

  // Wide eyes and an "O" mouth, for reminders.
  const EXCITED = patch(IDLE, [
    [4, 5, 'W'], [4, 6, 'W'], [4, 11, 'W'], [4, 12, 'W'],
    [10, 6, 'K'], [10, 7, 'R'], [10, 8, 'R'], [10, 9, 'K'], [11, 7, 'K'], [11, 8, 'K'],
  ]);

  // Half-closed eyes, for when quests have been waiting a long time.
  const SLEEPY = patch(IDLE, [
    [5, 5, 'B'], [5, 6, 'B'], [5, 11, 'B'], [5, 12, 'B'],
    [6, 5, 'K'], [6, 6, 'K'], [6, 11, 'K'], [6, 12, 'K'],
    [7, 5, 'B'], [7, 6, 'B'], [7, 11, 'B'], [7, 12, 'B'],
  ]);

  // Loot hats: [x, y, char] relative to the body, like stage accessories (y down to -2).
  const row = (y, x0, chars) => [...chars].map((ch, i) => [x0 + i, y, ch]).filter((p) => p[2] !== '.');
  const HATS = {
    'hat-party': [...row(-2, 7, 'YY'), ...row(-1, 6, 'RYRY'), ...row(0, 5, 'YRYRYR')],
    'hat-top': [...row(-2, 5, 'KKKKKK'), ...row(-1, 5, 'RRRRRR'), ...row(0, 3, 'KKKKKKKKKK')],
    'hat-wizard': [...row(-2, 9, 'NN'), ...row(-1, 6, 'NNYN'), ...row(0, 4, 'NNNNNNNN')],
    'hat-bow': [...row(-1, 9, 'R.R'), ...row(0, 9, 'RORR'.slice(0, 3))],
    'hat-cap': [...row(-1, 5, 'RRRRRR'), ...row(0, 4, 'RRRRRRRRRR')],
  };

  // Loot skins: body palette swaps.
  const SKINS = {
    'skin-sunset': { B: '#ef7d57', L: '#ffcd75', D: '#b13e53', C: '#b13e53' },
    'skin-ghost': { B: '#94b0c2', L: '#f4f4f4', D: '#566c86' },
    'skin-berry': { B: '#b13e53', L: '#ef7d57', D: '#5d275d', C: '#ffcd75' },
    'skin-sea': { B: '#257179', L: '#38b764', D: '#29366f' },
  };

  // Evolution stages: palette changes plus head accessories. Accessory
  // pixels are [x, y, char] relative to the 16x16 body; y may go to -2.
  const STAGES = [
    { name: 'Blob', palette: {}, accessories: [] },
    {
      name: 'Sprout',
      palette: {},
      accessories: [
        [6, -2, 'g'], [7, -2, 'g'], [9, -2, 'G'], [10, -2, 'G'],
        [7, -1, 'g'], [8, -1, 'G'], [9, -1, 'G'],
        [8, 0, 'G'],
      ],
    },
    {
      name: 'Bloom',
      palette: { B: '#38b764', L: '#a7f070', D: '#257179' },
      accessories: [
        [6, -2, 'R'], [7, -2, 'R'], [8, -2, 'Y'], [9, -2, 'R'], [10, -2, 'R'],
        [7, -1, 'g'], [8, -1, 'G'], [9, -1, 'g'],
        [8, 0, 'G'],
      ],
    },
    {
      name: 'Royal',
      palette: { B: '#ffcd75', L: '#f4f4f4', D: '#ef7d57', C: '#b13e53' },
      accessories: [
        [5, -2, 'Y'], [7, -2, 'Y'], [8, -2, 'Y'], [10, -2, 'Y'],
        [5, -1, 'Y'], [6, -1, 'Y'], [7, -1, 'Y'], [8, -1, 'Y'], [9, -1, 'Y'], [10, -1, 'Y'],
        [5, 0, 'Y'], [6, 0, 'Y'], [7, 0, 'R'], [8, 0, 'R'], [9, 0, 'Y'], [10, 0, 'Y'],
      ],
      sparkles: [[-3, 4], [18, 6], [-2, 12], [17, 13]],
    },
  ];

  // Body + accessories as one grid with 2 extra rows on top (16 wide, 18 tall).
  const TOP_MARGIN = 2;
  // A hat replaces the stage's head accessory; a skin overrides the stage colours.
  function compose(frame, stage, { hat = null, skin = null } = {}) {
    const st = STAGES[Math.max(0, Math.min(STAGES.length - 1, stage | 0))];
    const grid = [Array(16).fill('.'), Array(16).fill('.'), ...frame.map((r) => [...r])];
    const head = (hat && HATS[hat]) || st.accessories;
    for (const [x, y, ch] of head) grid[y + TOP_MARGIN][x] = ch;
    return {
      rows: grid.map((r) => r.join('')),
      palette: { ...PALETTE, ...st.palette, ...((skin && SKINS[skin]) || {}) },
      sparkles: st.sparkles || [],
    };
  }

  const PetArt = {
    SIZE: 16,
    TOP_MARGIN,
    PALETTE,
    FRAMES: { idle: IDLE, blink: BLINK, happy: HAPPY, excited: EXCITED, sleepy: SLEEPY },
    FRAME_ORDER: ['idle', 'blink', 'happy', 'excited', 'sleepy'], // order in PNG sprite sheets
    STAGES,
    HATS,
    SKINS,
    compose,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PetArt;
  else root.PetArt = PetArt;
})(this);
