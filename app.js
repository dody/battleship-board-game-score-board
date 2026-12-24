(() => {
  'use strict';

  const ROWS = 9;
  const COLS = 11;
  const TOTAL_CELLS = ROWS * COLS;
  const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];
  const STATE_LABELS = ['Empty', 'Miss', 'Hit'];
  const STORAGE_KEY = 'boats-grid-v2';
  const LEGACY_STORAGE_KEY = 'boats-grid-v1';
  const LOCK_DURATION_MS = 10_000;

  const boardEl = document.getElementById('board');
  const lockBtn = document.getElementById('lock-btn');
  const lockLabel = document.getElementById('lock-label');
  const lockTimerEl = document.getElementById('lock-timer');
  const timerBarEl = lockBtn.querySelector('.timer-bar');
  const resetBtn = document.getElementById('reset-btn');
  const resetDialog = document.getElementById('reset-dialog');

  const initial = loadState();
  const gridState = initial.grid;
  // Safe reload behavior: restore all non-blue marks as locked, blue cells as unlocked
  const lockedState = gridState.map((state) => state !== 0);
  let lastChangedIndex = initial.lastChanged;

  const cellButtons = new Array(TOTAL_CELLS);
  let timerDeadline = null;
  let timerIntervalId = null;
  let timerTimeoutId = null;
  let saveTimerId = null;
  let saveDirty = false;
  let ignoreNextClickUntil = 0;
  let wakeLock = null;
  let wakeLockWanted = false;

  function loadState() {
    try {
      const rawV2 = localStorage.getItem(STORAGE_KEY);
      if (rawV2) {
        const parsed = JSON.parse(rawV2);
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

      const rawV1 = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (rawV1 && rawV1.length === TOTAL_CELLS && /^[012]+$/.test(rawV1)) {
        return {
          grid: Array.from(rawV1, (ch) => Number(ch)),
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
    if (saveTimerId !== null) {
      clearTimeout(saveTimerId);
      saveTimerId = null;
    }
    if (!saveDirty) {
      return;
    }
    saveDirty = false;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ g: gridState.join(''), l: lastChangedIndex })
      );
    } catch {
      // Ignore storage errors
    }
  }

  function scheduleSave() {
    saveDirty = true;
    if (saveTimerId === null) {
      saveTimerId = setTimeout(flushSave, 60);
    }
  }

  function hasAnyMarks() {
    return gridState.some((state) => state !== 0);
  }

  function hasUnlockedMarks() {
    for (let i = 0; i < TOTAL_CELLS; i += 1) {
      if (gridState[i] !== 0 && !lockedState[i]) {
        return true;
      }
    }
    return false;
  }

  function applyCellDOM(index) {
    const btn = cellButtons[index];
    const state = gridState[index];
    const locked = lockedState[index];
    const coord = btn.dataset.coord;
    btn.dataset.state = String(state);
    btn.dataset.locked = locked ? 'true' : 'false';
    btn.dataset.lastChanged = index === lastChangedIndex ? 'true' : 'false';

    let label = `${coord}: ${STATE_LABELS[state]}`;
    if (state !== 0) {
      label += locked ? ', locked' : ', editable';
    }
    btn.setAttribute('aria-label', label);
  }

  function setLastChanged(newIndex) {
    const prev = lastChangedIndex;
    lastChangedIndex = newIndex;
    if (prev !== null && prev !== newIndex && cellButtons[prev]) {
      applyCellDOM(prev);
    }
    if (newIndex !== null && cellButtons[newIndex]) {
      applyCellDOM(newIndex);
    }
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

  function triggerShake(el) {
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }

  function triggerUnlockPulse() {
    if (lockBtn.disabled || lockBtn.dataset.mode !== 'unlock') {
      return;
    }
    lockBtn.classList.remove('pulse-hint');
    void lockBtn.offsetWidth;
    lockBtn.classList.add('pulse-hint');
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
    lockTimerEl.hidden = true;
  }

  function updateCountdownText() {
    if (timerDeadline === null) {
      return;
    }
    const remainingMs = timerDeadline - Date.now();
    if (remainingMs <= 0) {
      lockAllNonDefault();
      return;
    }
    const secs = Math.max(1, Math.ceil(remainingMs / 1000));
    const text = `${secs}s`;
    if (lockTimerEl.textContent !== text) {
      lockTimerEl.textContent = text;
      lockBtn.setAttribute('aria-label', `Lock marked cells now (${text} left)`);
    }
  }

  function updateControls() {
    const anyMarks = hasAnyMarks();
    resetBtn.disabled = !anyMarks;

    if (!anyMarks) {
      lockBtn.disabled = true;
      lockBtn.dataset.mode = 'unlock';
      lockLabel.textContent = 'Unlock';
      lockBtn.setAttribute('aria-label', 'Unlock cells');
      lockTimerEl.hidden = true;
      return;
    }

    lockBtn.disabled = false;
    if (timerDeadline !== null) {
      const remainingMs = Math.max(0, timerDeadline - Date.now());
      const secs = Math.max(1, Math.ceil(remainingMs / 1000));
      lockBtn.dataset.mode = 'lock';
      lockLabel.textContent = 'Lock';
      lockTimerEl.textContent = `${secs}s`;
      lockTimerEl.hidden = false;
      lockBtn.setAttribute('aria-label', `Lock marked cells now (${secs}s left)`);
    } else {
      lockBtn.dataset.mode = 'unlock';
      lockLabel.textContent = 'Unlock';
      lockTimerEl.hidden = true;
      lockBtn.setAttribute('aria-label', 'Unlock all cells for 10 seconds');
    }
  }

  function lockAllNonDefault() {
    stopTimer();
    for (let i = 0; i < TOTAL_CELLS; i += 1) {
      const shouldLock = gridState[i] !== 0;
      if (lockedState[i] !== shouldLock) {
        lockedState[i] = shouldLock;
        applyCellDOM(i);
      }
    }
    updateControls();
  }

  function startOrResetTimer() {
    stopTimer();
    timerDeadline = Date.now() + LOCK_DURATION_MS;
    updateControls();

    // Restart pure-CSS GPU transform bar animation
    void timerBarEl.offsetWidth;
    timerBarEl.classList.add('running');

    // Low-frequency text tick + hard expiry timeout
    timerIntervalId = setInterval(updateCountdownText, 250);
    timerTimeoutId = setTimeout(() => {
      if (timerDeadline !== null && Date.now() >= timerDeadline) {
        lockAllNonDefault();
      }
    }, LOCK_DURATION_MS + 30);
  }

  function unlockAllCells() {
    for (let i = 0; i < TOTAL_CELLS; i += 1) {
      if (lockedState[i]) {
        lockedState[i] = false;
        applyCellDOM(i);
      }
    }
    if (hasAnyMarks()) {
      startOrResetTimer();
    } else {
      stopTimer();
      updateControls();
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

    // Rows 9 (top) down to 1 (bottom), columns A..K (left to right)
    for (let r = 0; r < ROWS; r += 1) {
      const rowNum = ROWS - r;
      for (let c = 0; c < COLS; c += 1) {
        const index = r * COLS + c;
        const coord = `${COL_LABELS[c]}${rowNum}`;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cell';
        btn.dataset.index = String(index);
        btn.dataset.coord = coord;
        btn.textContent = coord;
        cellButtons[index] = btn;
        applyCellDOM(index);
        frag.appendChild(btn);
      }
    }

    boardEl.appendChild(frag);
    updateControls();
  }

  function resetBoard() {
    stopTimer();
    if (saveTimerId !== null) {
      clearTimeout(saveTimerId);
      saveTimerId = null;
    }
    saveDirty = false;
    lastChangedIndex = null;
    for (let i = 0; i < TOTAL_CELLS; i += 1) {
      gridState[i] = 0;
      lockedState[i] = false;
      applyCellDOM(i);
    }
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    updateControls();
    vibrate([15, 30, 15]);
  }

  function activateCell(btn) {
    enableWakeLock();

    const index = Number(btn.dataset.index);
    if (lockedState[index]) {
      triggerShake(btn);
      triggerUnlockPulse();
      vibrate([10, 40, 10]);
      return;
    }

    gridState[index] = (gridState[index] + 1) % 3;
    setLastChanged(index);
    applyCellDOM(index);
    scheduleSave();

    if (hasUnlockedMarks()) {
      startOrResetTimer();
    } else {
      stopTimer();
      updateControls();
    }

    vibrate(12);
  }

  // Immediate pointerdown activation for snappy tap feel on older touch devices
  boardEl.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 && event.pointerType === 'mouse') {
      return;
    }
    const btn = event.target.closest('.cell');
    if (!btn || !boardEl.contains(btn)) {
      return;
    }
    ignoreNextClickUntil = Date.now() + 450;
    activateCell(btn);
  });

  // Keyboard & synthetic click support (ignores the trailing click right after pointerdown)
  boardEl.addEventListener('click', (event) => {
    if (Date.now() < ignoreNextClickUntil && event.detail !== 0) {
      return;
    }
    const btn = event.target.closest('.cell');
    if (!btn || !boardEl.contains(btn)) {
      return;
    }
    activateCell(btn);
  });

  // Lock / Unlock toggle button
  lockBtn.addEventListener('click', () => {
    if (lockBtn.disabled) {
      return;
    }
    enableWakeLock();
    if (lockBtn.dataset.mode === 'lock') {
      lockAllNonDefault();
    } else {
      unlockAllCells();
    }
    vibrate(15);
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

  // Flush deferred saves & handle tab visibility changes
  window.addEventListener('pagehide', flushSave);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushSave();
      return;
    }
    if (wakeLockWanted) {
      requestWakeLock();
    }
    if (timerDeadline !== null && Date.now() >= timerDeadline) {
      lockAllNonDefault();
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
