# Product Requirements Document (PRD) — Boats 9×11 Target Grid

## 1. Overview & Goal

**Boats** is a lightweight, offline-capable, single-page Progressive Web App (PWA) designed as a digital target pegboard for a physical 2-player Battleship / Boats tabletop board game.

Players continue placing physical boats on their plastic boards, while each player independently uses their own phone or tablet (primarily in **landscape mode**) to mark misses and hits on a **9×11** grid—replacing loose physical pegs and adding kid-friendly accidental-tap protection.

---

## 2. Core Principles & Non-Goals

### Principles

- **Zero-backend, completely independent**: Each device maintains its own board state locally with no server, account, room sync, or internet connection required after initial load.
- **Strictly minimal UI**: Only the 9×11 grid, the **Lock / Unlock** toggle (with 10-second countdown), and the **Reset** button (with confirmation).
- **Every vertical pixel counts**: On phones in landscape mode, maximize square button size by sacrificing decorative outer margins and borders.
- **Kid-proof ergonomics**: Prevent accidental edits to previously marked cells via automatic locking, while keeping intentional corrections quick and intuitive.

### Non-Goals

- No multiplayer networking, turn synchronization, or opponent board visibility.
- No ship placement tracking, hit/miss counters, ship checklists, or undo history UI.
- No build toolchain or framework dependencies (pure static HTML, CSS, and vanilla JS).

---

## 3. Grid Specification & Responsive Sizing

- **Dimensions**: 9 rows × 11 columns (99 playable cells), with **no separate header row or header column** so 100% of the grid area goes to playable buttons.
- **In-Cell Coordinate Labels**:
  - Columns `A`–`K` (left to right) and rows `9` (top) down to `1` (bottom) — matching the physical board (`1` at bottom to `9` at top) — printed directly inside each square button (`A9`..`K9` at top down to `A1`..`K1` at bottom).
  - Bold, centered typography sized proportionally to the cell with high-contrast text colors tuned for readability across all 3 tile colors (white on Blue, dark navy on White, white on Red).
- **Strictly Square Cells**:
  - Every cell must maintain a `1:1` square aspect ratio (`|width - height| <= 1px`) across all phone and tablet resolutions and aspect ratios.
- **Maximized Cell Size (Flush Edge-to-Edge Board)**:
  - **Outer margins**: Minimal `2px` top/bottom in landscape (keeping horizontal `env(safe-area-inset-left/right)` for notches/Dynamic Island while omitting the `21px` iPhone bottom home-indicator inset in landscape so the grid fills the full height).
  - **Board frame**: Flush royal-blue board with **no outer border** and minimal (`2px`) inner padding; tight inter-cell gaps (`~0.06 × cell`) so phone landscape tap targets are as large as possible without clipping or scrolling.
  - **Zero layout shift**: Controls use fixed dimensions (`78×68px` in landscape, `132×44px` in portrait) so toggling **Lock / Unlock** never shifts the board.
  - **Zero overflow**: Entire grid + controls must fit within `100dvw × 100dvh` with no horizontal or vertical scrollbars on any device.
- **Orientation Support**:
  - **Landscape (primary)**: Controls (**Lock / Unlock** and **Reset**) sit in a compact side rail on the right so the 9 rows receive 100% of available viewport height.
  - **Portrait (fallback)**: Controls move cleanly below the board in a horizontal row, and all 11 columns scale cleanly to fit viewport width with strictly square cells.

---

## 4. Cell States & Tap Interaction

Each of the 99 cells has 3 states cycled on tap (when unlocked):

| State | Value | Color | Meaning | Visual Style |
| --- | --- | --- | --- | --- |
| Default | `0` | **Blue** | Empty / untried | Tactile ocean-blue beveled square tile with crisp white coordinate text |
| Miss | `1` | **White** | Miss | Bright white beveled square tile with high-contrast dark navy coordinate text |
| Hit | `2` | **Red** | Hit | Rich signal crimson beveled square tile with crisp white coordinate text |

- **Cycle Order**: `Blue (0)` → `White (1)` → `Red (2)` → `Blue (0)`.
- **Button Aesthetics**: Prioritize maximum button size and legibility across all 3 colors while keeping fast zero-blur tactile beveled tile depth.

---

## 5. Kid-Proof Auto-Lock, 10-Second Timer & Last-Changed Hint

### 5.1 Locking Rules & State Machine

- **Default state**: Empty (blue) cells are always unlocked and tappable.
- **On cell change** (tapping any unlocked cell):
  1. Cycle cell state (`0 → 1 → 2 → 0`).
  2. Mark this cell as the **last-changed cell**.
  3. **Previously locked cells stay locked** (tapping a new blue cell does *not* unlock older locked shots).
  4. Start (or reset) a shared **10-second countdown timer** whenever at least one non-blue cell is unlocked (if all unlocked cells are cycled back to blue and no unlocked non-blue cells remain, the countdown stops cleanly).
- **When the 10-second timer expires**:
  - Lock **all non-default (white & red)** cells.
  - Ensure **all default (blue)** cells remain unlocked.
- **On tapping a locked cell**:
  - Cell state does **not** change.
  - Trigger a quick subtle horizontal shake animation on the tapped cell and a brief visual pulse on the **Unlock** button (plus a short double-tap haptic bump where supported) so the user immediately sees why it did not change.

### 5.2 Lock / Unlock Toggle Button (Next to Reset)

Placed in the controls rail alongside **Reset**:

- **Empty board (all 99 cells blue)**: Disabled.
- **Unlocked edit window active (10s countdown running)**:
  - Displays **Lock** icon/label together with a **visual 10-second countdown** (progress ring/bar + remaining seconds `10`..`1`).
  - Tapping **Lock** immediately locks all non-blue cells, unlocks all blue cells, and stops the timer.
- **All non-blue cells locked (timer idle)**:
  - Displays **Unlock** icon/label.
  - Tapping **Unlock** unlocks all cells on the board and **immediately starts the 10-second auto-relock timer** (which resets to 10s on every cell change).

### 5.3 Visual Hints on Cells

- **Last-changed cell**: Displays a minimal, high-contrast highlight border/outline that persists **even after the cell locks**, staying visible until another cell is changed or the board is reset.
- **Locked vs Editable (unlocked) white/red cells**:
  - **Locked** white/red cells keep the clean, uncluttered default button design.
  - **Unlocked** (currently editable during the 10s window) white/red cells show a subtle editable cue (light dashed rim) so players can see at a glance which marked cells can currently be edited.

---

## 6. Reset & Confirmation Flow

- **Reset button**: Disabled when the board is completely empty (all blue); enabled whenever at least one cell is marked.
- **Confirmation Modal**: Clicking Reset opens a native `<dialog>` confirmation modal (*"Reset board? Clear all hits and misses to start a new game."*) with thumb-friendly **Cancel** and **Reset** buttons (dismissible via Cancel, Escape, or backdrop tap).
- **On Confirm**:
  - Clears all 99 cells back to Blue (`0`), unlocks all cells, clears the last-changed highlight, stops any active timer, clears persisted `localStorage` state, and disables both **Reset** and **Lock/Unlock**.

---

## 7. Persistence

- Automatically saves board state and last-changed cell coordinate to `localStorage` on every change.
- **Safe reload behavior**: When the page is reloaded mid-game, all saved non-blue (white & red) cells restore in the **locked** state (preventing accidental edits after reload), all blue cells remain unlocked, and the **last-changed cell** highlight is restored.
- Gracefully handles missing/corrupted storage or restricted private-browsing storage without throwing errors.

---

## 8. PWA, Offline Support & Mobile Polish

- **Static PWA Packaging**: `index.html`, `styles.css`, `app.js`, `manifest.webmanifest`, `sw.js`, and SVG + `192×192` / `512×512` PNG icons using relative (`./`) paths so the app works at root or any subpath (e.g., GitHub Pages).
- **Offline Caching**: Cache-first Service Worker precaches all static assets and cleans up old cache versions on update.
- **Installability**: `display: "standalone"`, `orientation: "landscape"`, iOS `apple-touch-icon` and web-app meta tags for fullscreen **Add to Home Screen** play.
- **Touch & Screen Polish**:
  - `touch-action: manipulation`, disabled text selection / callouts / pull-to-refresh (`overscroll-behavior: none`) for rapid tapping without zoom.
  - Screen Wake Lock API (`navigator.wakeLock`) requested on user interaction and re-acquired on `visibilitychange`.
  - **Fast tap responsiveness on older devices**: Cell taps activate immediately on `pointerdown` (with keyboard/click support), cells use zero-blur bevel borders with `contain: layout style paint` (no `box-shadow` transitions), the countdown bar runs as a pure-CSS GPU `transform` animation with a low-frequency text tick, and `localStorage` writes are deferred out of the tap paint frame (flushed on `pagehide`/`visibilitychange`).

---

## 9. Acceptance Criteria

1. **Square cells & max size**: All 99 cells have `|width - height| <= 1px`, display in-cell coordinates `A9`–`K1` cleanly readable on all 3 colors, have zero overflow/clipping, and maximize phone landscape cell size (~`38`–`40px+`) by dropping header tracks, outer margins, and decorative borders.
2. **State cycling**: Tapping an unlocked cell cycles Blue → White → Red → Blue with accurate `aria-label` updates.
3. **10s auto-lock**: Tapping a blue cell starts a 10s countdown on the Lock button; tapping another unlocked cell resets the countdown to 10s without unlocking previously locked cells; after 10s, all white/red cells lock and all blue cells remain unlocked.
4. **Manual Lock / Unlock**: Tapping Lock during countdown locks non-blue cells immediately; tapping Unlock when locked unlocks all cells and starts a fresh 10s countdown.
5. **Locked feedback & last-changed hint**: Tapping a locked cell does not change its color and triggers shake + Unlock pulse; the last-changed cell retains its minimal highlight border until another cell is changed or Reset is confirmed.
6. **Persistence**: Reloading preserves all marks (restored as locked) and the last-changed cell highlight; confirming Reset clears everything across reloads.
7. **PWA & health**: Zero console/runtime errors, valid manifest and icons, and active offline Service Worker.
