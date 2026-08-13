// content/fullscreen.js — fullscreen + hide chat + innerWidth bonus coordination

const CE_FS_MSG = 'ce-fs';
/** When ad nodes are not measurable yet (one column ≈ half of ~330px total). */
const AD_BONUS_FALLBACK_PX = 165;

function measureFullscreenBonusPx() {
    let sum = 0;
    const left = document.getElementById('in_game_ad_left');
    const right = document.getElementById('in_game_ad_right');
    if (left) sum += left.getBoundingClientRect().width;
    if (right) sum += right.getBoundingClientRect().width;
    if (sum < 1) {
        const legacyL = document.getElementById('in-game-ad-left');
        const legacyR = document.getElementById('in-game-ad-right');
        if (legacyL) sum += legacyL.getBoundingClientRect().width;
        if (legacyR) sum += legacyR.getBoundingClientRect().width;
    }
    if (sum < 1) return AD_BONUS_FALLBACK_PX;
    // Pair with patchCanvasLeftZero: full sum + left pin would over-correct (doubled right gap).
    return Math.max(1, Math.round(sum / 2));
}

function refreshFullscreenBonus() {
    if (!document.body.classList.contains('ce-fullscreen-enabled')) return;
    postBonus(measureFullscreenBonusPx());
    triggerWindowResize();
}

function postBonus(px) {
    window.postMessage({ source: CE_FS_MSG, op: 'setBonus', px: px | 0 }, '*');
}

function triggerWindowResize() {
    setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
    }, 50);
}

let adObserver = null;
let canvasStyleObserver = null;

function patchCanvasLeftZero() {
    if (!document.body.classList.contains('ce-fullscreen-enabled')) return;
    const canvas = document.getElementById('game-canvas');
    const ui = document.getElementById('ui-game');
    [canvas, ui].forEach((el) => {
        if (!el || !el.style || !el.style.left) return;
        const left = parseFloat(el.style.left);
        if (left >= 100) {
            el.style.setProperty('left', '0px', 'important');
        }
    });
}

function hideInGameAdsHard() {
    const ids = ['in_game_ad_left', 'in_game_ad_right', 'in_game_ad_bottom', 'in_game_ad_bottom_small'];
    for (const id of ids) {
        const el = document.getElementById(id);
        if (el) {
            el.style.setProperty('display', 'none', 'important');
            el.style.setProperty('pointer-events', 'none', 'important');
        }
    }
}

function startAdRehideObserver() {
    if (adObserver) return;
    adObserver = new MutationObserver(() => {
        if (document.body.classList.contains('ce-fullscreen-enabled')) hideInGameAdsHard();
    });
    adObserver.observe(document.body, { childList: true, subtree: true });
}

function startCanvasStyleObserver() {
    if (canvasStyleObserver) return;
    const canvas = document.getElementById('game-canvas');
    if (!canvas) {
        setTimeout(startCanvasStyleObserver, 2000);
        return;
    }
    canvasStyleObserver = new MutationObserver(() => patchCanvasLeftZero());
    canvasStyleObserver.observe(canvas, { attributes: true, attributeFilter: ['style'] });
    const ui = document.getElementById('ui-game');
    if (ui) canvasStyleObserver.observe(ui, { attributes: true, attributeFilter: ['style'] });
}

function applySettings(settings) {
    const fs = !!settings.fullscreen;
    if (fs) {
        document.body.classList.add('ce-fullscreen-enabled');
        postBonus(measureFullscreenBonusPx());
        hideInGameAdsHard();
        startAdRehideObserver();
        startCanvasStyleObserver();
        patchCanvasLeftZero();
        setTimeout(refreshFullscreenBonus, 100);
        setTimeout(refreshFullscreenBonus, 500);
    } else {
        document.body.classList.remove('ce-fullscreen-enabled');
        postBonus(0);
    }

    if (settings.hideChat) document.body.classList.add('ce-chat-hidden');
    else document.body.classList.remove('ce-chat-hidden');

    triggerWindowResize();
    setTimeout(triggerWindowResize, 200);
    window.dispatchEvent(new CustomEvent('CE_FS_APPLIED'));
    setTimeout(() => window.dispatchEvent(new CustomEvent('CE_FS_APPLIED')), 250);
}

let resizeRo = null;
function attachResizeLoop() {
    if (resizeRo) return;
    resizeRo = new ResizeObserver(() => {
        if (document.body.classList.contains('ce-fullscreen-enabled')) triggerWindowResize();
    });
    resizeRo.observe(document.documentElement);
}

chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'sync' && changes.colonistSettings) {
        applySettings(changes.colonistSettings.newValue || {});
    }
});

chrome.storage.sync.get(['colonistSettings'], (result) => {
    const defaultSettings = {
        fullscreen: false,
        tracker: false,
        diceEngine: false,
        hideChat: false,
    };
    applySettings(result.colonistSettings || defaultSettings);
    attachResizeLoop();
});
