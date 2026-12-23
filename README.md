# Boats — 9×11 Target Grid

A lightweight, offline-ready single-page web app (PWA) for marking hits and misses on a **9×11** (`1`–`9` bottom-to-top × `A`–`K`) target grid while playing physical Boats / Battleship on two phones or tablets.

## How It Works

- **Tap to mark**: Tap any unlocked square to cycle **Blue (empty)** → **White (miss)** → **Red (hit)** → **Blue**.
- **Kid-proof 10-second auto-lock**: Changing a cell starts/resets a 10-second countdown shown on the **Lock** button. When the timer finishes (or if you tap **Lock**), all white and red cells lock while empty blue cells stay playable.
- **Unlock to fix mistakes**: Tap **Unlock** next to Reset to unlock all cells for 10 seconds (timer resets on every edit).
- **Last-changed hint**: The most recently changed cell keeps a subtle gold highlight border even after locking.
- **Auto-save & Reset**: Progress saves automatically in `localStorage` (restoring marked cells as locked on reload). Tap **Reset** to clear the board after confirming.
- **Maximized square cells**: Flush edge-to-edge layout gives every square cell maximum size in phone/tablet landscape (and adapts cleanly in portrait).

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
