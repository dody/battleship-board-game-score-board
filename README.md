# Boats — 9×11 Target Grid

A lightweight, offline-ready single-page web app (PWA) for marking hits and misses on a **9×11** (`1`–`9` × `A`–`K`) target grid while playing physical Boats / Battleship on two phones or tablets.

## How It Works

- Tap any square cell to cycle: **Blue (empty)** → **White (miss)** → **Red (hit)** → **Blue**.
- Progress auto-saves locally on each device (`localStorage`).
- Tap **Reset** to clear the board after confirming.
- Optimized for landscape on any phone or tablet resolution with strictly square cells (and still playable in portrait).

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
