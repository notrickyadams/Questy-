# QuestPet

A pixel-art, gamified to-do widget for Windows 10/11. A small pet floats on your screen. Click it to open your quest board, finish quests to earn XP, level up, evolve your pet, find loot, and log everything to Obsidian.

## Install

Run `QuestPet Setup 1.0.0.exe` (from `dist\` after building, see below). It installs per user, with no admin rights needed. It adds Start-menu and desktop shortcuts and an uninstaller under *Settings > Apps*.

The installer is not code-signed, so Windows SmartScreen may show "Windows protected your PC". Click **More info > Run anyway**. If **Smart App Control** is on, Windows blocks unsigned apps completely. To run it you would have to turn Smart App Control off (*Windows Security > App & browser control*), and that can't be turned back on without reinstalling Windows.

## Using it

| | |
|---|---|
| **Drag** the pet | Move it anywhere. The position is remembered (and kept on screen if a monitor is unplugged). |
| **Click** the pet | Open or close the quest board. **Esc** or clicking elsewhere also closes it. |
| **Tray icon** | Show / Hide, Settings, Quit. Only one copy runs at a time. |

### Quests and XP
- Type a quest and press **Enter**. Pick a size: **Small** 10 XP, **Medium** 25 XP, **Boss** 60 XP.
- **START** begins a 25-minute **focus session**. A countdown shows on the card and under the pet. Finish the quest before the timer runs out for **+25% XP**. **STOP** ends the session with no penalty.
- **DONE** completes a quest (confetti, sound, +XP). **DEL** deletes it. Click DEL twice to confirm.
- **Bonuses** stack on top of the base XP:
  - **Streak:** +10% per day in a row with at least one completion, up to +50%.
  - **Combo:** +10% for each quest finished within 30 minutes of the last one, up to +30%.
  - **Focus:** +25% for finishing during a focus session.
- **Levels** need more XP each time (100 × level^1.4). The pet evolves at levels 5, 10 and 20: **Blob → Sprout → Bloom → Royal**.

### Loot
Each completion has a 20% chance to drop a cosmetic you don't own yet: 5 hats, 4 skins and 4 board backgrounds. Equip them in **Settings > Pet > Wardrobe**.

### Moods
The pet blinks and bobs when idle. It cheers when you finish something. It gets excited when a reminder fires. It gets **sleepy** (with drifting z's) when a quest has been waiting for more than 3 hours.

### Reminders
Each quest reminds you after the interval set in Settings (default 60 min). When a reminder fires:
- The pet pops out with a speech bubble.
- Windows shows a notification with **Start**, **Snooze 15 min** and **Complete** buttons.

Reminders survive restarts and sleep. Reminders that are overdue when the app starts show one after another, not all at once. A quest in a focus session waits until the session ends.

### Obsidian
In **Settings > Obsidian**, choose your vault folder. Each completed quest gets these files under the subfolder (default `QuestPet`):
- `Quests/<date> <title>.md`: a note with frontmatter (XP, size, streak and so on).
- `Daily/<date>.md`: a checked line for each quest finished that day.
- `Hall of Fame.md`: a Dataview table, with a plain list as a fallback if you don't use Dataview.

If the vault is missing (for example, a drive is unplugged), completions are kept and exported later. The footer shows how many are waiting.

### Settings
- **Reminders:** interval and repeat.
- **Sound:** on/off and volume, with a test button.
- **Startup:** launch with Windows.
- **Pet:** sprite and wardrobe.
- **Progress:** reset with a confirmation. This keeps quests, history and Obsidian notes.

### Custom sprites
Click **Settings > Pet > Open sprite folder** and drop in a PNG strip of square frames in this order: `idle, blink, happy, excited, sleepy`. The PNG must be at most 2 MB, with frames 8 to 128 px tall. Missing frames fall back to `idle`. The folder includes `example-blob.png` as a template. Then pick the sheet in the Sprite list.

## Where data lives

Everything is stored in `%APPDATA%\QuestPet\questpet.json`, and custom sprites in `%APPDATA%\QuestPet\sprites\`.
- Each save writes a temp file, flushes it to disk and then renames it, so a crash can't leave a half-written file.
- If the file is ever unreadable, it is moved aside as `questpet.json.corrupt-<time>` instead of being overwritten.

Uninstalling keeps this folder. Delete it yourself for a clean slate.

## Development

Requires Node.js 20 or newer.

```powershell
npm install
npm start
```

### Tests

```powershell
npm test
```

Unit tests use Node's built-in runner (`node:test`). They cover storage, geometry, quests, XP, streaks, combos, loot, focus, reminders, Obsidian export and sanitizing.

```powershell
$env:QUESTPET_USER_DATA = "$env:TEMP\qp-smoke\data"; $env:QUESTPET_SMOKE_OUT = "$env:TEMP\qp-smoke\out"; npm run smoke
```

The smoke test launches the real app against a throwaway data folder and clicks through every feature: widget, quests, focus, XP, level-up, reminders, notification buttons, Obsidian, loot, wardrobe, settings, launch-at-startup, custom sprites and moods. It writes screenshots and `smoke-results.json`, then exits with 0 if every check passed.

### Build the installer

```powershell
npm run dist
```

This regenerates the icons from the pet art (`npm run icons`), then builds `dist\QuestPet Setup <version>.exe` with electron-builder (NSIS).

### Project layout

```
src/main/      Electron main process: window, tray, store, quests, reminders, notifications, Obsidian, sprites, IPC
src/preload/   contextBridge API (the renderer's only access to the main process)
src/renderer/  widget UI: pet canvas, board, settings, effects, chiptune sounds
src/shared/    rules used by both sides: quests, XP, streaks, loot, pet art
test/          unit tests
scripts/       icon generator
```

## Credits

- Font: [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) by CodeMan38, SIL Open Font License (`assets/fonts/OFL.txt`).
- Palette: Sweetie 16 by GrafxKid.
