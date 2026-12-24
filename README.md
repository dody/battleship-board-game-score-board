# Boats — 9×11 Target Grid

A lightweight, offline-ready single-page web app (PWA) for marking hits and misses on a **9×11** (`A1`–`K9`) target grid while playing physical Boats / Battleship on two phones or tablets.

## How It Works

- **Maximized square buttons**: Coordinates (`A1`–`K9`) are printed directly inside each square cell with high-contrast text across all 3 colors, maximizing touch target size on phone screens.
- **Tap to cycle**: Tap any unlocked cell to cycle **Blue (empty)** → **White (miss)** → **Red (hit)** → **Blue**.
- **Kid-proof 10-second auto-lock**:
  - Changing a cell starts/resets a 10-second countdown on the **Lock** button and keeps a subtle gold highlight border on the last-changed cell.
  - Previously locked cells stay locked while you tap new blue cells.
  - When the 10s timer ends (or you tap **Lock**), all white/red cells lock and all blue cells stay unlocked.
  - Tap **Unlock** next to Reset to unlock all cells for a fresh 10-second editing window.
- **Auto-save & Reset**: State auto-saves locally (`localStorage`), restoring marked cells safely as locked on reload. Tap **Reset** to clear the board after confirming.

## Running Locally Over Wi-Fi

From this folder (`d:\projects\boats`), start a local static server with Python:

```powershell
python -m http.server 8000
```

Then find your computer's local Wi-Fi IP (`ipconfig`) and open `http://<YOUR-IP>:8000` on both phones/tablets.

## Hosting Free with Offline Fullscreen PWA (GitHub Pages)

1. Push this folder to a GitHub repository.
2. Go to **Settings → Pages** and deploy from the main branch root (`/`).
3. Open the HTTPS GitHub Pages URL on each phone/tablet:
   - **iOS (Safari)**: Tap **Share → Add to Home Screen**.
   - **Android (Chrome)**: Tap **Menu (⋮) → Install app / Add to Home screen**.
4. Once installed, the app opens fullscreen without browser bars and works completely offline.
