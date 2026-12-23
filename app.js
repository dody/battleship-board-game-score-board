(() => {
  'use strict';

  const ROWS = 9;
  const COLS = 11;
  const TOTAL_CELLS = ROWS * COLS;
  const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];
  const STATE_LABELS = ['Empty', 'Miss', 'Hit'];
  const STORAGE_KEY = 'boats-grid-v1';

  const boardEl = document.getElementById('board');
  const resetBtn = document.getElementById('reset-btn');
  const resetDialog = document.getElementById('reset-dialog');

  let gridState = loadState();
  const cellButtons = new Array(TOTAL_CELLS);
  let wakeLock = null;
  let wakeLockWanted = false;

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && saved.length === TOTAL_CELLS && /^[012]+$/.test(saved)) {
        return Array.from(saved, (ch) => Number(ch));
      }
    } catch {
      // Ignore storage errors (e.g., restricted private mode)
    }
    return new Array(TOTAL_CELLS).fill(0);
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, gridState.join(''));
    } catch {
      // Ignore storage errors
    }
  }

  function updateResetButton() {
    const hasMarks = gridState.some((state) => state !== 0);
    resetBtn.disabled = !hasMarks;
  }

  function applyCellState(btn, coord, state) {
    btn.dataset.state = String(state);
    btn.setAttribute('aria-label', `${coord}: ${STATE_LABELS[state]}`);
  }

  function vibrate(pattern) {
    if (
      typeof navigator.vibrate === 'function' &&
      (!navigator.userActivation || navigator.userActivation.hasBeenActive)
    ) {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore unsupported vibration calls
      }
    }
  }

  async function requestWakeLock() {
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') {
      return;
    }
    if (wakeLock && !wakeLock.released) {
      return;
    }
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => {
        wakeLock = null;
      });
    } catch {
      // Wake Lock may be denied on low battery or unsupported environments
    }
  }

  function enableWakeLock() {
    wakeLockWanted = true;
    requestWakeLock();
  }

  function buildBoard() {
    const frag = document.createDocumentFragment();

    // Top-left corner spacer
    const corner = document.createElement('div');
    corner.className = 'corner';
    corner.setAttribute('aria-hidden', 'true');
    frag.appendChild(corner);

    // Top column labels (A..K)
    for (let c = 0; c < COLS; c += 1) {
      const label = document.createElement('div');
      label.className = 'axis-label axis-col';
      label.textContent = COL_LABELS[c];
      label.setAttribute('aria-hidden', 'true');
      frag.appendChild(label);
    }

    // 9 rows: left row label (1..9) + 11 square cells
    for (let r = 0; r < ROWS; r += 1) {
      const rowNum = r + 1;
      const rowLabel = document.createElement('div');
      rowLabel.className = 'axis-label axis-row';
      rowLabel.textContent = String(rowNum);
      rowLabel.setAttribute('aria-hidden', 'true');
      frag.appendChild(rowLabel);

      for (let c = 0; c < COLS; c += 1) {
        const index = r * COLS + c;
        const coord = `${COL_LABELS[c]}${rowNum}`;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cell';
        btn.dataset.index = String(index);
        btn.dataset.coord = coord;
        applyCellState(btn, coord, gridState[index]);
        cellButtons[index] = btn;
        frag.appendChild(btn);
      }
    }

    boardEl.appendChild(frag);
    updateResetButton();
  }

  function resetBoard() {
    for (let i = 0; i < TOTAL_CELLS; i += 1) {
      if (gridState[i] !== 0) {
        gridState[i] = 0;
        const btn = cellButtons[i];
        applyCellState(btn, btn.dataset.coord, 0);
      }
    }
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    updateResetButton();
    vibrate([15, 30, 15]);
  }

  // Delegated tap handler for all 99 cells
  boardEl.addEventListener('click', (event) => {
    const btn = event.target.closest('.cell');
    if (!btn || !boardEl.contains(btn)) {
      return;
    }

    enableWakeLock();

    const index = Number(btn.dataset.index);
    const nextState = (gridState[index] + 1) % 3;
    gridState[index] = nextState;
    applyCellState(btn, btn.dataset.coord, nextState);
    saveState();
    updateResetButton();
    vibrate(12);
  });

  // Reset button opens native confirmation dialog
  resetBtn.addEventListener('click', () => {
    if (resetBtn.disabled) {
      return;
    }
    if (typeof resetDialog.showModal === 'function') {
      resetDialog.returnValue = '';
      resetDialog.showModal();
    } else if (window.confirm('Reset board? Clear all hits and misses to start a new game.')) {
      resetBoard();
    }
  });

  // Close dialog when clicking on the backdrop outside the modal card
  resetDialog.addEventListener('click', (event) => {
    if (event.target === resetDialog) {
      resetDialog.close('cancel');
    }
  });

  resetDialog.addEventListener('close', () => {
    if (resetDialog.returnValue === 'confirm') {
      resetBoard();
    }
  });

  // Re-acquire Wake Lock when returning to the tab
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wakeLockWanted) {
      requestWakeLock();
    }
  });

  // Register offline Service Worker on HTTPS or localhost
  if (
    'serviceWorker' in navigator &&
    (window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1')
  ) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Silently ignore registration errors
      });
    });
  }

  buildBoard();
})();
