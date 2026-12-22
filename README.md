# QuestPet

A pixel-art, gamified to-do widget for Windows 10/11.

A small pet floats on your screen. Click it to open your quest board. Finish quests to earn XP, level up, evolve your pet, find loot, and log everything to Obsidian.

---

## Contents

- [Install](#install)
- [Using it](#using-it)
- [Where data lives](#where-data-lives)
- [Development](#development)
- [Credits](#credits)

---

## Install

1. Run `QuestPet Setup 1.0.0.exe` (in `dist\` after [building](#build-the-installer)).
2. It installs for your user only, with no admin rights needed.
3. It adds Start-menu and desktop shortcuts, and an uninstaller under **Settings › Apps**.

> **Unsigned installer**
> - **SmartScreen** may say *"Windows protected your PC"*. Click **More info › Run anyway**.
> - **Smart App Control** blocks unsigned apps completely. To run QuestPet you would have to turn it off in **Windows Security › App & browser control**, and it can't be turned back on without reinstalling Windows.

---

## Using it

### Controls

| Action            | What it does                                                                  |
| ----------------- | ----------------------------------------------------------------------------- |
| **Drag** the pet  | Move it anywhere. The position is remembered and kept on screen.             |
| **Click** the pet | Open or close the quest board.                                                |
| **Esc**           | Close the board. Clicking elsewhere closes it too.                            |
| **Tray icon**     | Show / Hide, Settings, Quit. Only one copy runs at a time.                    |

### Quests

| Button    | What it does                                                                  |
| --------- | ----------------------------------------------------------------------------- |
| **ADD**   | Add the typed quest (or press **Enter**).                                     |
| **START** | Begin a 25-minute focus session. A countdown shows on the card and the pet.   |
| **STOP**  | End the focus session, with no penalty.                                       |
| **DONE**  | Complete the quest: confetti, sound and XP.                                   |
| **DEL**   | Delete the quest. Click twice to confirm.                                     |

### XP and levels

| Quest size | Base XP |
| ---------- | ------: |
| Small      |      10 |
| Medium     |      25 |
| Boss       |      60 |

Bonuses stack on top of the base XP:

| Bonus      | Rule                                                        | Max  |
| ---------- | ----------------------------------------------------------- | ---: |
| **Streak** | +10% per day in a row with at least one completion          | +50% |
| **Combo**  | +10% per quest finished within 30 min of the last one       | +30% |
| **Focus**  | Finish the quest during its focus session                   | +25% |

Each level needs more XP than the last (100 × level^1.4). The pet evolves as it levels up:

| Level | Form   |
| ----: | ------ |
|     1 | Blob   |
|     5 | Sprout |
|    10 | Bloom  |
|    20 | Royal  |

### Loot

Each completion has a **20% chance** to drop a cosmetic you don't own yet. Equip items in **Settings › Pet › Wardrobe**.

| Type        | Count |
| ----------- | ----: |
| Hats        |     5 |
| Skins       |     4 |
| Backgrounds |     4 |

### Moods

| Mood        | When                                                        |
| ----------- | ----------------------------------------------------------- |
| **Idle**    | Blinks and bobs.                                            |
| **Happy**   | You finished a quest.                                       |
| **Excited** | A reminder fired.                                           |
| **Sleepy**  | A quest has waited more than 3 hours (drifting z's).        |

### Reminders

Each quest reminds you after the interval set in Settings (default 60 min). When a reminder fires:

- The pet pops out with a speech bubble.
- Windows shows a notification with **Start**, **Snooze 15 min** and **Complete** buttons.

Notes:

- Reminders survive restarts and sleep.
- Overdue reminders at startup show one after another, not all at once.
- The alarm sound plays at most once per interval, however many quests are waiting. The other reminders show silently.
- A quest in a focus session waits until the session ends.

### Obsidian

In **Settings › Obsidian**, choose your vault folder. Each completed quest writes these files inside the subfolder (default `QuestPet`):

| File                        | Contents                                                    |
| --------------------------- | ----------------------------------------------------------- |
| `Quests/<date> <title>.md`  | One note per quest, with frontmatter (XP, size, streak…).   |
| `Daily/<date>.md`           | A checked line for each quest finished that day.            |
| `Hall of Fame.md`           | A Dataview table, with a plain list as a fallback.          |

If the vault is missing (for example, a drive is unplugged), completions are kept and exported later. The footer shows how many are waiting.

### Settings

| Section       | Options                                                          |
| ------------- | ---------------------------------------------------------------- |
| **Obsidian**  | Vault folder, subfolder, export now                              |
| **Reminders** | Interval, repeat until done                                      |
| **Sound**     | On/off, volume, test button                                      |
| **Startup**   | Launch with Windows                                              |
| **Pet**       | Sprite, sprite folder, wardrobe                                  |
| **Progress**  | Reset (keeps quests, history and Obsidian notes)                 |

### Custom sprites

1. Click **Settings › Pet › Open sprite folder**.
2. Drop in a PNG strip of square frames in this order: `idle`, `blink`, `happy`, `excited`, `sleepy`.
3. Pick the sheet in the **Sprite** list.

| Rule          | Limit                                       |
| ------------- | ------------------------------------------- |
| File size     | 2 MB max                                    |
| Frame height  | 8–128 px                                    |
| Missing frame | Falls back to `idle`                        |
| Template      | `example-blob.png` (in the sprite folder)   |

---

## Where data lives

| What           | Where                                   |
| -------------- | --------------------------------------- |
| Quests & stats | `%APPDATA%\QuestPet\questpet.json`      |
| Custom sprites | `%APPDATA%\QuestPet\sprites\`           |

- Each save writes a temp file, flushes it to disk, then renames it, so a crash can't leave a half-written file.
- An unreadable file is moved aside as `questpet.json.corrupt-<time>` instead of being overwritten.
- Uninstalling keeps this folder. Delete it yourself for a clean slate.

---

## Development

Requires **Node.js 20** or newer.

```powershell
npm install
npm start
```

### Commands

| Command          | What it does                                                    |
| ---------------- | --------------------------------------------------------------- |
| `npm start`      | Run the app from source.                                        |
| `npm test`       | Run the unit tests (`node:test`).                               |
| `npm run smoke`  | Run the end-to-end smoke test in the real app.                  |
| `npm run icons`  | Regenerate the app icons from the pet art.                      |
| `npm run dist`   | Build `dist\QuestPet Setup <version>.exe` (electron-builder, NSIS). |

### Tests

Unit tests cover storage, geometry, quests, XP, streaks, combos, loot, focus, reminders, Obsidian export and sanitizing.

The smoke test clicks through every feature and writes screenshots and `smoke-results.json`. It exits with 0 if every check passed. **Always point it at a throwaway data folder:**

```powershell
$env:QUESTPET_USER_DATA = "$env:TEMP\qp-smoke\data"
$env:QUESTPET_SMOKE_OUT = "$env:TEMP\qp-smoke\out"
npm run smoke
```

### Build the installer

```powershell
npm run dist
```

### Project layout

```text
src/
├── main/       Electron main process: window, tray, store, quests, reminders,
│               notifications, Obsidian, sprites, IPC
├── preload/    contextBridge API (the renderer's only access to the main process)
├── renderer/   Widget UI: pet canvas, board, settings, effects, chiptune sounds
└── shared/     Rules used by both sides: quests, XP, streaks, loot, pet art
test/           Unit tests
scripts/        Icon generator
```

---

## Credits

| Asset   | Credit                                                                                         |
| ------- | ---------------------------------------------------------------------------------------------- |
| Font    | [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) by CodeMan38, SIL Open Font License (`assets/fonts/OFL.txt`) |
| Palette | Sweetie 16 by GrafxKid                                                                         |
