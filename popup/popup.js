document.addEventListener('DOMContentLoaded', () => {
  const elements = {
    fullscreen: document.getElementById('fullscreen-toggle'),
    tracker: document.getElementById('tracker-toggle'),
    diceEngine: document.getElementById('dice-engine-toggle'),
    hideChat: document.getElementById('hide-chat-toggle'),
  };
  const nameOverride = document.getElementById('player-name-override');
  const statusEl = document.getElementById('ce-status');
  const resetCards = document.getElementById('reset-cards-btn');
  const resetDice = document.getElementById('reset-dice-btn');
  const resetAll = document.getElementById('reset-all-btn');

  function refreshStatus() {
    chrome.storage.local.get(['ceTrackerStatus'], (r) => {
      const s = r.ceTrackerStatus;
      if (!s) {
        statusEl.textContent = 'Status: no data yet (open a Colonist game tab).';
        return;
      }
      const age = s.at ? Math.round((Date.now() - s.at) / 1000) : '?';
      statusEl.textContent =
        `Log: ${s.attached ? 'attached' : 'not attached'} · Rolls: ${s.rollsSeen ?? 0} · Last row: ${s.lastDataIndex ?? '—'} · Updated ${age}s ago`;
    });
  }

  function loadSettings() {
    chrome.storage.sync.get(['colonistSettings'], (result) => {
      const settings = {
        fullscreen: false,
        tracker: true,
        diceEngine: true,
        hideChat: false,
        playerNameOverride: '',
        ...(result.colonistSettings || {}),
      };
      Object.keys(elements).forEach((key) => {
        if (elements[key]) elements[key].checked = !!settings[key];
      });
      if (nameOverride) nameOverride.value = settings.playerNameOverride || '';
      refreshStatus();
    });
  }

  loadSettings();

  function saveSettings() {
    chrome.storage.sync.get(['colonistSettings'], (result) => {
      const prev = result.colonistSettings || {};
      const settings = {
        fullscreen: false,
        tracker: true,
        diceEngine: true,
        hideChat: false,
        playerNameOverride: '',
        ...prev,
        fullscreen: !!elements.fullscreen?.checked,
        tracker: !!elements.tracker?.checked,
        diceEngine: !!elements.diceEngine?.checked,
        hideChat: !!elements.hideChat?.checked,
        playerNameOverride: (nameOverride && nameOverride.value.trim()) || '',
      };
      chrome.storage.sync.set({ colonistSettings: settings });
    });
  }

  Object.values(elements).forEach((el) => {
    if (el) el.addEventListener('change', saveSettings);
  });
  if (nameOverride) {
    nameOverride.addEventListener('change', saveSettings);
    nameOverride.addEventListener('blur', saveSettings);
  }

  if (resetCards) {
    resetCards.addEventListener('click', () => {
      chrome.storage.local.set({ resetCardCounts: Date.now() });
      flash(resetCards);
      setTimeout(refreshStatus, 300);
    });
  }
  if (resetDice) {
    resetDice.addEventListener('click', () => {
      chrome.storage.local.set({ resetDiceDeck: Date.now() });
      flash(resetDice);
      setTimeout(refreshStatus, 300);
    });
  }
  if (resetAll) {
    resetAll.addEventListener('click', () => {
      chrome.storage.local.set({ resetTracker: Date.now() });
      flash(resetAll);
      setTimeout(refreshStatus, 300);
    });
  }

  function flash(btn) {
    const t = btn.textContent;
    btn.textContent = 'Done';
    setTimeout(() => {
      btn.textContent = t;
    }, 800);
  }

  chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local' && changes.ceTrackerStatus) refreshStatus();
  });

  setInterval(refreshStatus, 3000);
});
