// Shared log-root discovery (loaded before tracker.js). Keeps one source of truth for tests.

function pickBestVirtualContainer(scope) {
    if (!scope) return null;
    const candidates = scope.querySelectorAll('[class*="virtualContainer"]');
    if (!candidates.length) return null;
    let best = null;
    let bestCount = -1;
    for (const el of candidates) {
        const n = el.querySelectorAll('[data-index][class*="scrollItemContainer"]').length;
        if (n > bestCount) {
            bestCount = n;
            best = el;
        }
    }
    return best || candidates[0];
}

/**
 * Prefer the in-game feed under #ui-game. Avoid document-wide first match — the page
 * has multiple virtual lists (lobby/other feeds); attaching to the wrong one breaks everything.
 */
function findLogContainer() {
    const uiGame = document.getElementById('ui-game');
    if (uiGame) {
        const best = pickBestVirtualContainer(uiGame);
        if (best) return best;
    }

    const feedsRoot = document.querySelector('[class*="gameFeedsContainer"]');
    if (feedsRoot) {
        const best = pickBestVirtualContainer(feedsRoot);
        if (best) return best;
    }

    let el = document.querySelector('[class*="gameLog"] [class*="virtualContainer"]');
    if (el) return el;
    el = document.getElementById('game-log-text');
    if (el) return el;
    el = document.getElementById('scene_room_right_message_container');
    if (el) return el;

    if (!uiGame && !feedsRoot) {
        const all = document.querySelectorAll('[class*="virtualContainer"]');
        let best = null;
        let bestCount = -1;
        for (const node of all) {
            const n = node.querySelectorAll('[data-index][class*="scrollItemContainer"]').length;
            if (n > bestCount) {
                bestCount = n;
                best = node;
            }
        }
        if (best && bestCount > 0) return best;
    }

    return null;
}
