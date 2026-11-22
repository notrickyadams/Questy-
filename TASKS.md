# QuestPet: Plan and Task List

Electron + plain HTML/CSS/JS. Windows 10/11. Packaged with electron-builder (NSIS installer).
Tests: Node's built-in `node:test` runner, so no test framework dependency.

## Project structure

```
Pixelio/
├─ package.json              # scripts: start, test, dist; electron-builder config
├─ README.md                 # run / build / install steps
├─ TASKS.md                  # this file
├─ assets/
│  ├─ fonts/PressStart2P-Regular.ttf  (+ OFL.txt licence)
│  ├─ icons/icon.ico, tray.png        # generated pixel icons
│  └─ sprites/README.md               # drop PNG sprite sheets here to override the built-in pet
├─ src/
│  ├─ main/                  # main process: windows, tray, timers, notifications, file IO
│  │  ├─ main.js             # app entry, single-instance lock, wiring
│  │  ├─ window.js           # collapse/expand, drag, position memory, blur-to-collapse
│  │  ├─ tray.js             # tray menu, launch at startup
│  │  ├─ store.js            # JSON state in userData, atomic write (tmp + rename)
│  │  ├─ ipc.js              # IPC handlers (quests, settings, inventory)
│  │  ├─ reminders.js        # 30s ticker, due timestamps, stagger, snooze, repeat
│  │  ├─ notifications.js    # native toasts with Start / Snooze 15 / Complete actions
│  │  └─ obsidian.js         # notes, daily log, Hall of Fame, retry queue
│  ├─ preload/
│  │  └─ preload.js          # contextBridge API (contextIsolation on, nodeIntegration off)
│  ├─ shared/                # pure logic, no Electron imports, unit-tested
│  │  ├─ xp.js               # XP per size, level curve 100*level^1.4, multipliers
│  │  ├─ streak.js           # daily streak + combo window
│  │  ├─ loot.js             # 20% drop roll, cosmetic table
│  │  ├─ schedule.js         # reminder due/overdue/repeat/snooze maths
│  │  └─ sanitize.js         # Windows-safe filenames, duplicate suffixes
│  └─ renderer/
│     ├─ index.html
│     ├─ styles.css          # navy palette, chunky borders, image-rendering: pixelated
│     ├─ app.js              # board UI, quest list, header, settings screen
│     ├─ sprite.js           # canvas pixel pet, 3 evolution stages, moods, PNG sheet loader
│     ├─ fx.js               # pixel confetti, +XP float, level-up banner
│     └─ sound.js            # WebAudio chiptune: add, complete, level-up, reminder
└─ test/
   ├─ xp.test.js
   ├─ streak.test.js
   ├─ sanitize.test.js
   └─ schedule.test.js
```

Key decisions:
- All game rules live in `src/shared/` as pure functions, so they can be tested without Electron.
- The main process owns state and timers; the renderer only displays and sends intents over IPC.
- One window that resizes between 96x96 and 360x520 (rather than two windows), so the sprite stays the same element and the transition is smooth.
- The 30s ticker compares stored timestamps to `Date.now()`, so sleep/wake and restarts can't lose a reminder.

## Task list

Each stage ends with: run the app, run `npm test`, report what works.

### Stage 1: Collapsible floating widget
- [ ] 1.1 `npm init`, install electron + electron-builder, add scripts
- [ ] 1.2 Main entry with single-instance lock
- [ ] 1.3 Frameless, transparent, always-on-top 96x96 window
- [ ] 1.4 Preload with contextBridge, contextIsolation on
- [ ] 1.5 Placeholder pixel sprite on canvas with idle animation
- [ ] 1.6 Drag the sprite (custom drag so a click still registers)
- [ ] 1.7 Store module with atomic JSON writes; remember window position
- [ ] 1.8 Click to expand to 360x520 anchored near the sprite, kept on-screen
- [ ] 1.9 Collapse on sprite click, Esc, or window blur
- [ ] 1.10 Pixel-style (stepped) expand/collapse transition
- [ ] 1.11 Tray icon: Show/Hide, Settings, Quit
- [ ] 1.12 Bundle the pixel font, base palette and chunky-border CSS
- [ ] 1.13 Test harness (`node --test`) with a store atomic-write test

### Stage 2: Quests CRUD with persistence
- [ ] 2.1 Quest model: id, title, size, notes, createdAt, startedAt, status
- [ ] 2.2 IPC: list, add, start, complete, delete
- [ ] 2.3 Add-quest input with size picker; Enter adds
- [ ] 2.4 Quest list with Start / Complete / Delete buttons
- [ ] 2.5 "Added 12m ago" labels that refresh each minute
- [ ] 2.6 Persist after every change; reload on launch
- [ ] 2.7 Empty state and title validation

### Stage 3: XP, levels, animations
- [ ] 3.1 `xp.js`: size values, level curve, level-from-total-XP
- [ ] 3.2 Unit tests for XP and level maths
- [ ] 3.3 Header: sprite, level, XP bar, streak counter
- [ ] 3.4 WebAudio sound module (add, complete, level-up, reminder) + volume
- [ ] 3.5 Completion FX: pixel confetti, floating "+XP", happy sprite animation
- [ ] 3.6 Level-up animation, fanfare and banner
- [ ] 3.7 Sprite evolution stages at levels 5, 10, 20
- [ ] 3.8 Pause animation loops when hidden or collapsed-idle (low CPU)

### Stage 4: Reminder system
- [ ] 4.1 `schedule.js`: due time on add, repeat, snooze, overdue detection
- [ ] 4.2 Unit tests for reminder scheduling
- [ ] 4.3 Store `reminderDueAt` per quest on disk
- [ ] 4.4 30-second ticker in main; fire overdue on launch with a stagger
- [ ] 4.5 Sprite pop-out: un-hide, shake, speech bubble "Quest '<title>' is waiting!"
- [ ] 4.6 Native Windows toast with Start / Snooze 15 min / Complete actions
- [ ] 4.7 Repeat hourly (default) or once only; complete/delete cancels
- [ ] 4.8 Wake-from-sleep check (`powerMonitor` resume triggers a tick)

### Stage 5: Obsidian export and dashboard
- [ ] 5.1 `sanitize.js`: illegal characters, reserved names (CON, NUL...), length, trailing dots
- [ ] 5.2 Duplicate titles get " (2)", " (3)" suffixes
- [ ] 5.3 Unit tests for sanitization
- [ ] 5.4 Settings: vault folder picker, subfolder (default "QuestPet")
- [ ] 5.5 Quest note with YAML frontmatter + body
- [ ] 5.6 Append line to Daily/<YYYY-MM-DD>.md
- [ ] 5.7 Hall of Fame.md with Dataview queries + plain markdown fallback, regenerated on completion
- [ ] 5.8 Persistent export queue; retry on the ticker; friendly error in UI
- [ ] 5.9 Test export against a temp folder, including an unwritable/missing vault

### Stage 6: Loot, streaks, focus, polish
- [ ] 6.1 `streak.js`: daily streak, multiplier (+10%/day, cap +50%), combo within 30 min
- [ ] 6.2 Unit tests for streak and combo
- [ ] 6.3 Focus mode: 25-min pixel timer; +25% if completed before it ends
- [ ] 6.4 Loot: 20% drop, cosmetic table (hats, skins, backgrounds), drop toast
- [ ] 6.5 Inventory + equip in Settings
- [ ] 6.6 Sprite moods: idle, happy, sleepy (quest older than 3h), excited (reminder)
- [ ] 6.7 PNG sprite-sheet override from the sprites folder
- [ ] 6.8 Full Settings screen: interval, repeat, sound/volume, startup, sprite, reset (with confirmation)
- [ ] 6.9 Launch at Windows startup
- [ ] 6.10 App/tray icons, electron-builder NSIS installer, README
- [ ] 6.11 Build the installer, install, and smoke-test
