(() => {
  'use strict';

  const ROWS = 9;
  const COLS = 11;
  const TOTAL_CELLS = ROWS * COLS;
  const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];
  const STATE_LABELS = ['Empty', 'Miss', 'Hit'];
  const STORAGE_KEY_V2 = 'boats-grid-v2';
  const STORAGE_KEY_V1 = 'boats-grid-v1';
  const LOCK_DURATION_MS = 10000;

  const boardEl = document.getElementById('board');
  const lockBtn = document.getElementById('lock-btn');
  const lockLabelEl = document.getElementById('lock-label');
  const lockCountdownEl = document.getElementById('lock-countdown');
  const timerBarEl = lockBtn.querySelector('.timer-bar');
  const resetBtn = document.getElementById('reset-btn');
  const resetDialog = document.getElementById('reset-dialog');

  const initial = loadState();
  const gridState = initial.grid;
  // Safe reload: all saved non-blue marks start locked; blue cells start unlocked
  const lockedState = gridState.map((state) => state !== 0);
  let lastChangedIndex = initial.lastChanged;

  const cellButtons = new Array(TOTAL_CELLS);
  let timerDeadline = null;
  let timerIntervalId = null;
  let timerTimeoutId = null;
  let saveTimeoutId = null;
  let pulseTimeoutId = null;
  let wakeLock = null;
  let wakeLockWanted = false;

  function loadState() {
    try {
      const savedV2 = localStorage.getItem(STORAGE_KEY_V2);
      if (savedV2) {
        const parsed = JSON.parse(savedV2);
        if (
          parsed &&
          typeof parsed.g === 'string' &&
          parsed.g.length === TOTAL_CELLS &&
          /^[012]+$/.test(parsed.g)
        ) {
          const last =
            Number.isInteger(parsed.l) && parsed.l >= 0 && parsed.l < TOTAL_CELLS
              ? parsed.l
              : null;
          return {
            grid: Array.from(parsed.g, (ch) => Number(ch)),
            lastChanged: last,
          };
        }
      }

      const savedV1 = localStorage.getItem(STORAGE_KEY_V1);
      if (savedV1 && savedV1.length === TOTAL_CELLS && /^[012]+$/.test(savedV1)) {
        return {
          grid: Array.from(savedV1, (ch) => Number(ch)),
          lastChanged: null,
        };
      }
    } catch {
      // Ignore storage errors (e.g., restricted private mode)
    }

    return {
      grid: new Array(TOTAL_CELLS).fill(0),
      lastChanged: null,
    };
  }

  function flushSave() {
    if (saveTimeoutId !== null) {
      clearTimeout(saveTimeoutId);
      saveTimeoutId = null;
    }
    try {
      localStorage.setItem(
        STORAGE_KEY_V2,
        JSON.stringify({ g: gridState.join(''), l: lastChangedIndex })
      );
      localStorage.removeItem(STORAGE_KEY_V1);
    } catch {
      // Ignore storage errors
    }
  }

  // Defer flash storage write out of the tap frame so old Android devices paint immediately
  function scheduleSave() {
    if (saveTimeoutId !== null) {
      clearTimeout(saveTimeoutId);
    }
    saveTimeoutId = setTimeout(flushSave, 120);
  }

  function hasAnyMarks() {
    for (let i = 0; i < TOTAL_CELLS; i += 1) {
      if (gridState[i] !== 0) {
        return true;
      }
    }
    return false;
  }

  function hasUnlockedMarks() {
    for (let i = 0; i < TOTAL_CELLS; i += 1) {
      if (gridState[i] !== 0 && !lockedState[i]) {
        return true;
      }
    }
    return false;
  }

  function syncCellElement(index) {
    const btn = cellButtons[index];
    if (!btn) {
      return;
    }
    const state = gridState[index];
    const locked = lockedState[index];
    const isLast = lastChangedIndex === index;
    const coord = btn.dataset.coord;

    btn.dataset.state = String(state);
    btn.dataset.locked = locked ? 'true' : 'false';
    if (isLast) {
      btn.dataset.lastChanged = 'true';
    } else if (btn.dataset.lastChanged) {
      delete btn.dataset.lastChanged;
    }

    let statusText = STATE_LABELS[state];
    if (state !== 0) {
      statusText += locked ? ', locked' : ', editable';
    }
    btn.setAttribute('aria-label', `${coord}: ${statusText}`);
  }

  function updateControls() {
    const anyMarks = hasAnyMarks();
    const unlockedMarks = hasUnlockedMarks();

    resetBtn.disabled = !anyMarks;

    if (!anyMarks) {
      lockBtn.disabled = true;
      lockBtn.dataset.mode = 'unlock';
      lockLabelEl.textContent = 'Unlock';
      lockCountdownEl.textContent = '';
      lockBtn.setAttribute('aria-label', 'Unlock marked cells');
      return;
    }

    lockBtn.disabled = false;
    if (unlockedMarks || timerDeadline !== null) {
      lockBtn.dataset.mode = 'lock';
      lockLabelEl.textContent = 'Lock';
      const remainingMs = timerDeadline ? Math.max(0, timerDeadline - Date.now()) : 0;
      const secs = Math.max(1, Math.ceil(remainingMs / 1000));
      lockCountdownEl.textContent = `${secs}s`;
      lockBtn.setAttribute('aria-label', `Lock marked cells now (${secs} seconds remaining)`);
    } else {
      lockBtn.dataset.mode = 'unlock';
      lockLabelEl.textContent = 'Unlock';
      lockCountdownEl.textContent = '';
      lockBtn.setAttribute('aria-label', 'Unlock all marked cells for 10 seconds');
    }
  }

  function stopTimer() {
    timerDeadline = null;
    if (timerIntervalId !== null) {
      clearInterval(timerIntervalId);
      timerIntervalId = null;
    }
    if (timerTimeoutId !== null) {
      clearTimeout(timerTimeoutId);
      timerTimeoutId = null;
    }
    timerBarEl.classList.remove('running');
    lockCountdownEl.textContent = '';
  }

  function updateCountdownText() {
    if (timerDeadline === null) {
      return;
    }
    const remainingMs = timerDeadline - Date.now();
    if (remainingMs <= 0) {
      lockAllNonDefault(false);
      return;
    }
    const secs = Math.max(1, Math.ceil(remainingMs / 1000));
    const secsText = `${secs}s`;
    if (lockCountdownEl.textContent !== secsText) {
      lockCountdownEl.textContent = secsText;
      lockBtn.setAttribute('aria-label', `Lock marked cells now (${secs} seconds remaining)`);
    }
  }

  function startOrResetTimer() {
    stopTimer();
    timerDeadline = Date.now() + LOCK_DURATION_MS;
    updateControls();

    // Restart pure-CSS GPU countdown bar (zero per-frame JS work)
    void timerBarEl.offsetWidth;
    timerBarEl.classList.add('running');

    // Low-frequency 1Hz text tick (plus exact timeout for expiry)
    timerIntervalId = setInterval(updateCountdownText, 250);
    timerTimeoutId = setTimeout(() => {
      if (timerDeadline !== null && Date.now() >= timerDeadline) {
        lockAllNonDefault(false);
      }
    }, LOCK_DURATION_MS + 30);
  }

  function lockAllNonDefault(fromUserClick) {
    stopTimer();
    for (let i = 0; i < TOTAL_CELLS; i += 1) {
      const shouldLock = gridState[i] !== 0;
      if (lockedState[i] !== shouldLock) {
        lockedState[i] = shouldLock;
        syncCellElement(i);
      }
    }
    updateControls();
    if (fromUserClick) {
      vibrate(15);
    }
  }

  function unlockAllCells() {
    for (let i = 0; i < TOTAL_CELLS; i += 1) {
      if (lockedState[i]) {
        lockedState[i] = false;
        syncCellElement(i);
      }
    }
    if (hasAnyMarks()) {
      startOrResetTimer();
    } else {
      stopTimer();
      updateControls();
    }
    vibrate(15);
  }

  function triggerLockedFeedback(btn) {
    btn.classList.remove('shake');
    void btn.offsetWidth;
    btn.classList.add('shake');

    lockBtn.classList.remove('pulse-hint');
    void lockBtn.offsetWidth;
    lockBtn.classList.add('pulse-hint');

    if (pulseTimeoutId !== null) {
      clearTimeout(pulseTimeoutId);
    }
    pulseTimeoutId = setTimeout(() => {
      lockBtn.classList.remove('pulse-hint');
      pulseTimeoutId = null;
    }, 380);

    vibrate([10, 40, 10]);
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

  function ensureWakeLock() {
    if (!wakeLockWanted) {
      wakeLockWanted = true;
      requestWakeLock();
    }
  }

  function buildBoard() {
    const frag = document.createDocumentFragment();

    const corner = document.createElement('div');
    corner.className = 'corner';
    corner.setAttribute('aria-hidden', 'true');
    frag.appendChild(corner);

    for (let c = 0; c < COLS; c += 1) {
      const label = document.createElement('div');
      label.className = 'axis-label axis-col';
      label.textContent = COL_LABELS[c];
      label.setAttribute('aria-hidden', 'true');
      frag.appendChild(label);
    }

    for (let r = 0; r < ROWS; r += 1) {
      const rowNum = ROWS - r;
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
        cellButtons[index] = btn;
        syncCellElement(index);
        frag.appendChild(btn);
      }
    }

    boardEl.appendChild(frag);
    updateControls();
  }

  function resetBoard() {
    stopTimer();
    if (saveTimeoutId !== null) {
      clearTimeout(saveTimeoutId);
      saveTimeoutId = null;
    }
    const prevLast = lastChangedIndex;
    lastChangedIndex = null;
    for (let i = 0; i < TOTAL_CELLS; i += 1) {
      const changed = gridState[i] !== 0 || lockedState[i] || i === prevLast;
      gridState[i] = 0;
      lockedState[i] = false;
      if (changed) {
        syncCellElement(i);
      }
    }
    try {
      localStorage.removeItem(STORAGE_KEY_V2);
      localStorage.removeItem(STORAGE_KEY_V1);
    } catch {
      // Ignore storage errors
    }
    updateControls();
    vibrate([15, 30, 15]);
  }

  function handleCellActivate(btn) {
    ensureWakeLock();

    const index = Number(btn.dataset.index);
    if (lockedState[index]) {
      triggerLockedFeedback(btn);
      return;
    }

    const prevLast = lastChangedIndex;
    gridState[index] = (gridState[index] + 1) % 3;
    lastChangedIndex = index;

    if (prevLast !== null && prevLast !== index) {
      syncCellElement(prevLast);
    }
    syncCellElement(index);

    if (hasUnlockedMarks()) {
      startOrResetTimer();
    } else {
      stopTimer();
      updateControls();
    }

    scheduleSave();
    vibrate(12);
  }

  // Instant response on touch/mouse press (eliminates click latency on older Android phones)
  let lastPointerDownAt = -1000;
  boardEl.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) {
      return;
    }
    const btn = event.target.closest('.cell');
    if (!btn || !boardEl.contains(btn)) {
      return;
    }
    lastPointerDownAt = performance.now();
    handleCellActivate(btn);
  });

  // Support keyboard activation (Enter/Space) and programmatic .click() without double-firing
  boardEl.addEventListener('click', (event) => {
    if (event.detail > 0 && performance.now() - lastPointerDownAt < 600) {
      return;
    }
    const btn = event.target.closest('.cell');
    if (!btn || !boardEl.contains(btn)) {
      return;
    }
    handleCellActivate(btn);
  });

  boardEl.addEventListener('animationend', (event) => {
    if (event.animationName === 'cell-shake') {
      event.target.classList.remove('shake');
    }
  });

  // Lock / Unlock toggle button
  lockBtn.addEventListener('click', () => {
    if (lockBtn.disabled) {
      return;
    }
    ensureWakeLock();
    if (lockBtn.dataset.mode === 'lock') {
      lockAllNonDefault(true);
    } else {
      unlockAllCells();
    }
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

  // Flush any pending deferred save before page closes or hides
  window.addEventListener('pagehide', () => {
    if (saveTimeoutId !== null) {
      flushSave();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (saveTimeoutId !== null) {
        flushSave();
      }
      return;
    }
    if (timerDeadline !== null && Date.now() >= timerDeadline) {
      lockAllNonDefault(false);
    }
    if (wakeLockWanted) {
      requestWakeLock();
    }
  });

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
