// content/fullscreen.js — hide ads + body classes + resize nudges (no innerWidth patching; that broke the game in MAIN world).

function triggerWindowResize() {
    setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
    }, 50);
}

let adObserver = null;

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

function applySettings(settings) {
    const fs = !!settings.fullscreen;
    if (fs) {
        document.body.classList.add('ce-fullscreen-enabled');
        hideInGameAdsHard();
        startAdRehideObserver();
    } else {
        document.body.classList.remove('ce-fullscreen-enabled');
    }

    if (settings.hideChat) document.body.classList.add('ce-chat-hidden');
    else document.body.classList.remove('ce-chat-hidden');

    triggerWindowResize();
    setTimeout(triggerWindowResize, 200);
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

function defaultColonistSettings() {
    return {
        fullscreen: false,
        tracker: true,
        diceEngine: true,
        hideChat: false,
    };
}

chrome.storage.sync.get(['colonistSettings'], (result) => {
    applySettings({ ...defaultColonistSettings(), ...(result.colonistSettings || {}) });
    attachResizeLoop();
});
