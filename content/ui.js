// content/ui.js — themed floating panel (tracker + balanced dice)

const RESOURCES = ['lumber', 'brick', 'grain', 'wool', 'ore'];
const CK_RESOURCES = ['coin', 'paper', 'cloth'];

let cePanel = null;
let isDragging = false;
let dragOffsetX = 0;
let dragOffsetY = 0;
let themeAccent = '#0072bc';

function assetUrl(name) {
    return chrome.runtime.getURL(`assets/resources/${name}.svg`);
}

function probeNativePanelStyles() {
    const root = document.querySelector('[data-player-information-container="true"]');
    if (!root) return null;
    const cs = getComputedStyle(root);
    const row = root.querySelector('[class*="playerRow"]');
    const rowCs = row ? getComputedStyle(row) : null;
    const badgeWrap = root.querySelector('[data-resource-card="true"] [class*="countBadge"]');
    const badgeCs = badgeWrap ? getComputedStyle(badgeWrap) : null;
    return {
        backgroundColor: cs.backgroundColor,
        backgroundImage: cs.backgroundImage,
        borderRadius: cs.borderRadius || '8px',
        border: cs.border && cs.border !== 'none' ? cs.border : '1px solid rgba(0,0,0,0.15)',
        boxShadow: cs.boxShadow,
        fontFamily: cs.fontFamily,
        color: cs.color,
        rowBg: rowCs ? rowCs.backgroundColor : null,
        accent: badgeCs && badgeCs.backgroundColor ? badgeCs.backgroundColor : '#0072bc',
    };
}

function applyNativeTheme(panel) {
    const t = probeNativePanelStyles();
    if (!t) return;
    themeAccent = t.accent || '#0072bc';
    panel.style.backgroundColor = t.backgroundColor || '#f4ead8';
    if (t.backgroundImage && t.backgroundImage !== 'none') {
        panel.style.backgroundImage = t.backgroundImage;
    } else {
        panel.style.backgroundImage = '';
    }
    panel.style.borderRadius = t.borderRadius;
    panel.style.border = t.border;
    panel.style.boxShadow = t.boxShadow || '0 4px 16px rgba(0,0,0,0.25)';
    panel.style.fontFamily = t.fontFamily || 'inherit';
    panel.style.color = t.color || '#333';
    const header = panel.querySelector('#ce-panel-header');
    if (header) {
        header.style.backgroundColor = t.rowBg || 'rgba(0,0,0,0.08)';
        header.style.color = t.color || '#333';
        header.style.borderBottom = `1px solid ${themeAccent}55`;
    }
}

function loadPanelPosition(panel) {
    chrome.storage.local.get(['cePanelState'], (r) => {
        const s = r.cePanelState;
        if (!s) return;
        if (typeof s.left === 'number') panel.style.left = `${s.left}px`;
        if (typeof s.top === 'number') panel.style.top = `${s.top}px`;
        if (s.right != null) panel.style.right = s.right;
        const body = panel.querySelector('#ce-panel-body');
        const btn = panel.querySelector('#ce-panel-collapse');
        if (s.collapsed && body && btn) {
            body.classList.add('collapsed');
            btn.textContent = '+';
        }
    });
}

function savePanelPosition(panel, collapsed) {
    const rect = panel.getBoundingClientRect();
    chrome.storage.local.set({
        cePanelState: {
            left: rect.left,
            top: rect.top,
            collapsed: !!collapsed,
        },
    });
}

function ensurePanel() {
    if (cePanel && document.body.contains(cePanel)) {
        applyNativeTheme(cePanel);
        return cePanel;
    }

    cePanel = document.createElement('div');
    cePanel.id = 'ce-enhancer-panel';
    cePanel.style.zIndex = '2147483646';
    cePanel.style.pointerEvents = 'auto';
    cePanel.innerHTML = `
        <div id="ce-panel-header">
            <span id="ce-panel-title">Enhancer</span>
            <button type="button" id="ce-panel-collapse" aria-label="Collapse">−</button>
        </div>
        <div id="ce-panel-body">
            <div id="ce-dice-section">
                <div class="ce-section-title">Next roll (balanced deck)</div>
                <div id="ce-dice-cards-left" class="ce-subtitle"></div>
                <div id="ce-dice-expected" class="ce-subtitle ce-muted"></div>
                <div id="ce-dice-grid"></div>
            </div>
            <div id="ce-bank-section">
                <div class="ce-section-title">Bank (est.)</div>
                <div id="ce-bank-grid"></div>
            </div>
            <div id="ce-players-section">
                <div class="ce-section-title">Players</div>
                <div id="ce-players-grid"></div>
            </div>
        </div>
    `;
    document.body.appendChild(cePanel);
    applyNativeTheme(cePanel);
    if (!probeNativePanelStyles()) {
        cePanel.style.backgroundColor = '#2a241c';
        cePanel.style.color = '#f0e6d2';
        cePanel.style.border = '1px solid #5a4a2e';
    }
    loadPanelPosition(cePanel);

    const header = cePanel.querySelector('#ce-panel-header');
    header.addEventListener('mousedown', (e) => {
        if (e.target.id === 'ce-panel-collapse') return;
        isDragging = true;
        const rect = cePanel.getBoundingClientRect();
        dragOffsetX = e.clientX - rect.left;
        dragOffsetY = e.clientY - rect.top;
        cePanel.style.transition = 'none';
        e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
        if (!isDragging || !cePanel) return;
        cePanel.style.left = e.clientX - dragOffsetX + 'px';
        cePanel.style.top = e.clientY - dragOffsetY + 'px';
        cePanel.style.right = 'auto';
    });

    document.addEventListener('mouseup', () => {
        if (!isDragging || !cePanel) return;
        isDragging = false;
        const body = cePanel.querySelector('#ce-panel-body');
        savePanelPosition(cePanel, body && body.classList.contains('collapsed'));
    });

    const collapseBtn = cePanel.querySelector('#ce-panel-collapse');
    const body = cePanel.querySelector('#ce-panel-body');
    collapseBtn.addEventListener('click', () => {
        body.classList.toggle('collapsed');
        const collapsed = body.classList.contains('collapsed');
        collapseBtn.textContent = collapsed ? '+' : '−';
        savePanelPosition(cePanel, collapsed);
    });

    return cePanel;
}

function removePanel() {
    if (cePanel && document.body.contains(cePanel)) cePanel.remove();
    cePanel = null;
}

function fmtRange(r) {
    if (!r) return '?';
    if (r.min === r.max) return String(r.min);
    return `${r.min}–${r.max}`;
}

function updateDiceUI(st) {
    const probs = st.diceEngine.getProbabilities();
    const expected = st.diceEngine.getExpectedCounts();
    const maxPct = Math.max(...Object.values(probs));
    const grid = document.getElementById('ce-dice-grid');
    const cardsLeft = document.getElementById('ce-dice-cards-left');
    const expEl = document.getElementById('ce-dice-expected');
    if (!grid) return;

    cardsLeft.textContent = `Cards left in deck: ${st.diceEngine.totalCards} / 36`;
    if (expEl) {
        const bits = [];
        for (let n = 2; n <= 12; n++) bits.push(`${n}:~${expected[n].toFixed(1)}`);
        expEl.textContent = bits.join('  ');
    }

    let html = '';
    for (let num = 2; num <= 12; num++) {
        const pct = probs[num].toFixed(1);
        const isHigh = probs[num] === maxPct && maxPct > 0;
        html += `
            <div class="ce-dice-row">
                <span class="ce-dice-num">${num}</span>
                <div class="ce-dice-bar-bg">
                    <div class="ce-dice-bar-fill${isHigh ? ' ce-highlight' : ''}" style="width:${pct}%;background:linear-gradient(90deg,${themeAccent},#dc7128)"></div>
                </div>
                <span class="ce-dice-pct">${pct}%</span>
            </div>`;
    }
    grid.innerHTML = html;
}

function resIconHtml(res) {
    const url = assetUrl(res);
    return `<img class="ce-res-icon-img" src="${url}" alt="${res}" width="18" height="24"/>`;
}

function updateBankUI(st) {
    const grid = document.getElementById('ce-bank-grid');
    if (!grid) return;
    let html = '<div class="ce-resource-row">';
    RESOURCES.forEach((res) => {
        const count = st.bank[res] !== undefined ? st.bank[res] : '?';
        html += `<div class="ce-res-cell"><div class="ce-res-wrap">${resIconHtml(res)}</div><span>${count}</span></div>`;
    });
    html += '</div><div class="ce-resource-row ce-ck-row">';
    CK_RESOURCES.forEach((res) => {
        const count = st.bank[res] !== undefined ? st.bank[res] : '?';
        html += `<div class="ce-res-cell"><div class="ce-res-wrap">${resIconHtml(res)}</div><span>${count}</span></div>`;
    });
    html += '</div>';
    grid.innerHTML = html;
}

function updatePlayersUI(st) {
    const grid = document.getElementById('ce-players-grid');
    if (!grid) return;
    const entries = Object.entries(st.players || {});
    if (entries.length === 0) {
        grid.innerHTML = '<div class="ce-no-data">Waiting for game log…</div>';
        return;
    }
    entries.sort((a, b) => (a[1].name || '').localeCompare(b[1].name || ''));
    let html = '';
    for (const [, p] of entries) {
        const hex = p.hex || '#888';
        const pub = p.publicTotal != null ? p.publicTotal : '—';
        html += `<div class="ce-player-row">
            <div class="ce-player-color" style="background:${hex}" title="${escapeHtml(p.name || '')}"></div>
            <div class="ce-player-main">
                <div class="ce-player-name" style="color:${hex}">${escapeHtml(p.name || '?')}</div>
                <div class="ce-player-cards">`;
        RESOURCES.forEach((res) => {
            const r = p.ranges[res];
            const label = fmtRange(r);
            const empty = r && r.max === 0;
            html += `<div class="ce-res-cell${empty ? ' ce-empty' : ''}">
                <div class="ce-res-wrap">${resIconHtml(res)}</div>
                <span>${label}</span>
            </div>`;
        });
        CK_RESOURCES.forEach((res) => {
            const r = p.ranges[res];
            html += `<div class="ce-res-cell ce-ck-mini${r && r.max === 0 ? ' ce-empty' : ''}">
                <div class="ce-res-wrap ce-res-mini">${resIconHtml(res)}</div>
                <span>${fmtRange(r)}</span>
            </div>`;
        });
        html += `</div>
                <div class="ce-total-cards" title="In-game hand count">UI:${pub}</div>
            </div>
        </div>`;
    }
    grid.innerHTML = html;
}

function escapeHtml(s) {
    return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function updateUI() {
    if (!window.ceState) return;
    const st = window.ceState;

    chrome.storage.sync.get(['colonistSettings'], (result) => {
        const settings = {
            tracker: true,
            diceEngine: true,
            ...(result.colonistSettings || {}),
        };
        const showTracker = settings.tracker !== false;
        const showDice = settings.diceEngine !== false;

        if (!showTracker && !showDice) {
            removePanel();
            return;
        }

        const panel = ensurePanel();
        const diceSection = panel.querySelector('#ce-dice-section');
        if (showDice) {
            diceSection.style.display = '';
            updateDiceUI(st);
        } else {
            diceSection.style.display = 'none';
        }

        const bankSection = panel.querySelector('#ce-bank-section');
        const playersSection = panel.querySelector('#ce-players-section');
        if (showTracker) {
            bankSection.style.display = '';
            playersSection.style.display = '';
            updateBankUI(st);
            updatePlayersUI(st);
        } else {
            bankSection.style.display = 'none';
            playersSection.style.display = 'none';
        }
    });
}

function updateDiceOnly() {
    if (!cePanel || !document.body.contains(cePanel)) return;
    chrome.storage.sync.get(['colonistSettings'], (result) => {
        const settings = { diceEngine: true, ...(result.colonistSettings || {}) };
        if (settings.diceEngine === false) return;
        if (!window.ceState) return;
        updateDiceUI(window.ceState);
    });
}

window.addEventListener('CE_STATE_UPDATED', updateUI);
window.addEventListener('CE_DICE_UPDATED', updateDiceOnly);

chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'sync' && changes.colonistSettings) updateUI();
});

const initPoll = setInterval(() => {
    if (window.ceState) {
        updateUI();
        clearInterval(initPoll);
    }
}, 500);
