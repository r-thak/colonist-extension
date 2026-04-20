// content/tracker.js — log parser, range-based bank tracker, balanced dice engine

const RESOURCE_BY_ALT = {
    Grain: 'grain',
    Lumber: 'lumber',
    Wool: 'wool',
    Brick: 'brick',
    Ore: 'ore',
    Coin: 'coin',
    Paper: 'paper',
    Cloth: 'cloth',
};

const BASE_RESOURCES = ['lumber', 'brick', 'grain', 'wool', 'ore'];
const CK_RESOURCES = ['coin', 'paper', 'cloth'];
const ALL_RESOURCES = [...BASE_RESOURCES, ...CK_RESOURCES];

const BANK_MAX = {
    lumber: 19,
    brick: 19,
    grain: 19,
    wool: 19,
    ore: 19,
    coin: 12,
    paper: 12,
    cloth: 12,
};

function hashText(s) {
    let h = 0;
    const t = (s || '').slice(0, 400);
    for (let i = 0; i < t.length; i++) h = ((h << 5) - h + t.charCodeAt(i)) | 0;
    return String(h);
}

function normalizeHex(color) {
    if (!color) return null;
    const m = String(color).trim().match(/#([0-9a-f]{3,8})/i);
    if (m) {
        let hex = m[1];
        if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
        return '#' + hex.slice(0, 6).toLowerCase();
    }
    return String(color).trim().toLowerCase();
}

function resourceFromImg(img) {
    if (!img) return null;
    const alt = (img.getAttribute('alt') || '').trim();
    if (RESOURCE_BY_ALT[alt]) return RESOURCE_BY_ALT[alt];
    const m = (img.src || '').match(/card_([a-z]+)\.[a-f0-9]+\.svg/i);
    return m ? m[1].toLowerCase() : null;
}

function diceValuesFromImgs(imgs) {
    const vals = [];
    for (const img of imgs) {
        const alt = (img.getAttribute('alt') || '').trim();
        const dm = alt.match(/^dice_([1-6])$/i);
        if (dm) vals.push(parseInt(dm[1], 10));
    }
    return vals;
}

class BalancedDiceEngine {
    constructor() {
        this.reset();
    }

    reset() {
        this.deck = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
        this.totalCards = 36;
        this.lastRoll = null;
        this.rollsInCycle = 0;
    }

    recordRoll(num) {
        if (this.totalCards < 12) {
            this.reset();
        }
        if (this.deck[num] > 0) {
            this.deck[num]--;
            this.totalCards--;
        }
        this.lastRoll = num;
        this.rollsInCycle++;
    }

    getProbabilities() {
        const probs = {};
        let adjustedTotal = 0;
        for (let i = 2; i <= 12; i++) {
            let weight = this.deck[i];
            if (i === this.lastRoll && weight > 0) weight *= 0.7;
            probs[i] = weight;
            adjustedTotal += weight;
        }
        const percentages = {};
        for (let i = 2; i <= 12; i++) {
            percentages[i] = adjustedTotal > 0 ? (probs[i] / adjustedTotal) * 100 : 0;
        }
        return percentages;
    }

    /** Expected fractional cards remaining per sum (for UI hints). */
    getExpectedCounts() {
        let adjustedTotal = 0;
        const w = {};
        for (let i = 2; i <= 12; i++) {
            let weight = this.deck[i];
            if (i === this.lastRoll && weight > 0) weight *= 0.7;
            w[i] = weight;
            adjustedTotal += weight;
        }
        const out = {};
        for (let i = 2; i <= 12; i++) {
            out[i] = adjustedTotal > 0 ? (w[i] / adjustedTotal) * this.totalCards : 0;
        }
        return out;
    }
}

class PlayerRegistry {
    constructor() {
        this.byColorId = new Map();
        this.byName = new Map();
        this.self = null;
        this._observer = null;
    }

    _readNameFromRow(row) {
        const large = row.querySelector('[class*="usernameLarge"]');
        if (large && large.textContent) return large.textContent.trim();
        const u = row.querySelector('[class*="username"]');
        if (u && u.textContent) return u.textContent.trim();
        return null;
    }

    _colorKeyFromRow(row) {
        const av =
            row.querySelector('[class*="avatarWrapper"] [class*="container-"]') ||
            row.querySelector('[class*="avatar"] [class*="container-"]');
        if (!av || !av.classList) return null;
        for (const cls of av.classList) {
            const dash = cls.indexOf('-');
            if (dash <= 0) continue;
            const pre = cls.slice(0, dash);
            if (/^(container|hasBackground|avatar|undefined|hidden|medium)/i.test(pre)) continue;
            return pre;
        }
        return null;
    }

    /** @param {{ playerNameOverride?: string } | null} settings */
    scan(settings) {
        this.byColorId.clear();
        this.byName.clear();
        this.self = null;

        const headerName = document.querySelector('[name="web-header-username"], .web-header-username');
        const headerOverride = headerName && headerName.textContent ? headerName.textContent.trim() : null;
        const override = (settings && settings.playerNameOverride) || '';
        const wantSelf = (override || '').trim() || headerOverride;

        const root = document.querySelector('[data-player-information-container="true"]');
        if (!root) return;

        const rows = root.querySelectorAll('[class*="playerRow"]');
        rows.forEach((row) => {
            const cid = row.getAttribute('data-player-color');
            const name = this._readNameFromRow(row);
            if (!name) return;
            const isSelf = !!row.querySelector('[class*="currentUser"]');
            const colorKey = this._colorKeyFromRow(row);
            const rec = {
                colorId: cid || null,
                name,
                colorKey: colorKey || null,
                hex: null,
                isSelf: isSelf || (!!wantSelf && name === wantSelf),
            };
            if (cid) this.byColorId.set(String(cid), rec);
            this.byName.set(name, rec);
            if (rec.isSelf) this.self = rec;
        });

        if (!this.self && wantSelf) {
            const hit = this.byName.get(wantSelf);
            if (hit) hit.isSelf = true;
            this.self = hit || { name: wantSelf, colorId: null, colorKey: null, hex: null, isSelf: true };
        }
    }

    resolveLogName(nameStr) {
        if (!nameStr) return null;
        const t = nameStr.trim();
        if (/^you$/i.test(t)) return this.self;
        const hit = this.byName.get(t);
        if (hit) return hit;
        return { name: t, colorId: null, colorKey: null, hex: null, isSelf: false };
    }

    linkHexToName(hex, name) {
        const n = normalizeHex(hex);
        if (!n || !name) return;
        let rec = this.byName.get(name);
        if (!rec) {
            rec = { name, colorId: null, colorKey: null, hex: n, isSelf: false };
            this.byName.set(name, rec);
        }
        rec.hex = n;
    }

    playerKeyFromRecord(rec) {
        if (!rec) return null;
        if (rec.colorId != null) return `c:${rec.colorId}`;
        if (rec.hex) return `h:${rec.hex}`;
        return `n:${rec.name}`;
    }

    observe(getSettings) {
        const root = document.querySelector('[data-player-information-container="true"]');
        if (!root) return;
        if (this._observer) this._observer.disconnect();
        this._observer = new MutationObserver(() => {
            const s = (getSettings && getSettings()) || {};
            this.scan(s);
        });
        this._observer.observe(root, { childList: true, subtree: true, characterData: true });
    }
}

function createRangePlayer() {
    const ranges = {};
    for (const r of ALL_RESOURCES) ranges[r] = { min: 0, max: 0 };
    return {
        ranges,
        name: '',
        hex: '#888888',
        publicTotal: null,
    };
}

class GameState {
    constructor() {
        this.registry = new PlayerRegistry();
        this.diceEngine = new BalancedDiceEngine();
        this.players = {};
        this.bank = {};
        this.pendingUnknownSteals = [];
        this.messageHashes = [];
        this.maxMessageHashes = 400;
        this.seenDataIndex = new Map();
        this.rollsSeen = 0;
        this.lastDataIndex = null;
        this.trackerAttached = false;
        this._cachedColonistSettings = {};
        this._logObserver = null;
        this._logAttachEl = null;
        this.reset();
    }

    reset() {
        this.players = {};
        this.bank = {};
        this.pendingUnknownSteals = [];
        this.messageHashes = [];
        this.seenDataIndex.clear();
        this.diceEngine.reset();
        this.rollsSeen = 0;
        this.lastDataIndex = null;
        this.initBank();
    }

    resetDiceOnly() {
        this.diceEngine.reset();
        window.dispatchEvent(new CustomEvent('CE_DICE_UPDATED'));
        this._emitStatus();
    }

    initBank() {
        for (const res of ALL_RESOURCES) {
            this.bank[res] = BANK_MAX[res] != null ? BANK_MAX[res] : 0;
        }
    }

    getOrCreatePlayer(key, name, hex) {
        if (!key) return null;
        if (!this.players[key]) {
            const p = createRangePlayer();
            p.name = name || key;
            p.hex = hex || '#888888';
            this.players[key] = p;
        }
        return this.players[key];
    }

    _playerKeyFromRecord(rec) {
        if (!rec) return null;
        return this.registry.playerKeyFromRecord(rec);
    }

    ensurePlayerFromLogSpan(span) {
        const name = (span.textContent || '').trim();
        const hex = normalizeHex(span.style && span.style.color);
        const rec = this.registry.resolveLogName(name) || { name, hex, colorId: null, colorKey: null, isSelf: false };
        if (hex) this.registry.linkHexToName(hex, rec.name);
        const key = this.registry.playerKeyFromRecord(rec);
        const p = this.getOrCreatePlayer(key, rec.name, hex || rec.hex || '#888888');
        return { key, player: p, rec };
    }

    rangeDelta(key, resource, delta) {
        const p = this.players[key];
        if (!p || !resource) return;
        const r = p.ranges[resource];
        if (!r) return;
        r.min += delta;
        r.max += delta;
        if (r.min < 0) r.min = 0;
        if (r.max < r.min) r.max = r.min;
    }

    rangeSetMinFloor(key, resource, floor) {
        const p = this.players[key];
        if (!p) return;
        const r = p.ranges[resource];
        if (!r) return;
        r.min = Math.max(r.min, floor);
        if (r.max < r.min) r.max = r.min;
    }

    recomputeBankFromMins() {
        for (const res of ALL_RESOURCES) {
            const cap = BANK_MAX[res];
            if (cap == null) continue;
            let sumMin = 0;
            for (const p of Object.values(this.players)) {
                sumMin += (p.ranges[res] && p.ranges[res].min) || 0;
            }
            this.bank[res] = Math.max(0, cap - sumMin);
        }
    }

    clampMaxByBank() {
        for (const res of ALL_RESOURCES) {
            const cap = BANK_MAX[res];
            if (cap == null) continue;
            for (const p of Object.values(this.players)) {
                const r = p.ranges[res];
                let othersMin = 0;
                for (const p2 of Object.values(this.players)) {
                    if (p2 === p) continue;
                    othersMin += (p2.ranges[res] && p2.ranges[res].min) || 0;
                }
                const maxPossible = Math.max(0, cap - othersMin);
                if (r.max > maxPossible) r.max = maxPossible;
                if (r.min > r.max) r.min = r.max;
            }
        }
    }

    syncPublicTotals() {
        const root = document.querySelector('[data-player-information-container="true"]');
        if (!root) return;

        const rows = root.querySelectorAll('[class*="playerRow"]');
        rows.forEach((row) => {
            const nameEl = row.querySelector('[class*="usernameLarge"], [class*="username"]');
            const name = nameEl && nameEl.textContent ? nameEl.textContent.trim() : null;
            if (!name) return;
            const badge = row.querySelector('[data-resource-card="true"] [class*="count-"]');
            const txt = badge && badge.textContent ? parseInt(badge.textContent.trim(), 10) : NaN;
            if (Number.isNaN(txt)) return;

            const rec = this.registry.byName.get(name) || { name, colorId: null, colorKey: null, hex: null, isSelf: false };
            const key = this.registry.playerKeyFromRecord(rec);
            const hex =
                normalizeHex(row.querySelector('[class*="username"]')?.style?.color) ||
                rec.hex ||
                '#888888';
            const p = this.getOrCreatePlayer(key, name, hex);
            p.publicTotal = txt;

            let sumMin = 0;
            let sumMax = 0;
            for (const res of BASE_RESOURCES) {
                sumMin += p.ranges[res].min;
                sumMax += p.ranges[res].max;
            }
            for (const res of CK_RESOURCES) {
                sumMin += p.ranges[res].min;
                sumMax += p.ranges[res].max;
            }

            if (sumMin > txt) {
                const scale = txt / Math.max(1, sumMin);
                for (const res of ALL_RESOURCES) {
                    p.ranges[res].min = Math.floor(p.ranges[res].min * scale);
                    p.ranges[res].max = Math.max(p.ranges[res].max, p.ranges[res].min);
                }
            } else if (sumMax < txt) {
                const deficit = txt - sumMax;
                let spread = deficit;
                for (const res of BASE_RESOURCES) {
                    if (spread <= 0) break;
                    const add = Math.min(spread, 2);
                    p.ranges[res].max += add;
                    spread -= add;
                }
            }
        });

        this.clampMaxByBank();
        this.recomputeBankFromMins();
    }

    rememberMessageHash(h) {
        this.messageHashes.push(h);
        if (this.messageHashes.length > this.maxMessageHashes) this.messageHashes.shift();
    }

    hasMessageHash(h) {
        return this.messageHashes.includes(h);
    }
}

const state = new GameState();
window.ceState = state;

function emitState() {
    try {
        state.syncPublicTotals();
    } catch (e) {
        console.warn('[CE] syncPublicTotals', e);
    }
    window.dispatchEvent(new CustomEvent('CE_STATE_UPDATED'));
    state._emitStatus();
}

function emitDice() {
    window.dispatchEvent(new CustomEvent('CE_DICE_UPDATED'));
    state._emitStatus();
}

GameState.prototype._emitStatus = function () {
    try {
        chrome.storage.local.set({
            ceTrackerStatus: {
                attached: !!state.trackerAttached,
                rollsSeen: state.rollsSeen,
                lastDataIndex: state.lastDataIndex,
                at: Date.now(),
            },
        });
    } catch (_) {}
};

function shouldSkipRow(text) {
    const t = text.toLowerCase();
    if (!t.trim()) return true;
    if (t.includes('moved robber')) return true;
    if (t.includes('is blocked by the robber')) return true;
    if (t.includes('received largest army')) return true;
    if (t.includes('received longest road')) return true;
    if (t.includes('<hr')) return true;
    if (/^you used /i.test(t.trim())) return true;
    if (/\bused knight\b/i.test(t) && !t.includes('stole')) return true;
    if (/\bused road building\b/i.test(t)) return true;
    if (/\bused year of plenty\b/i.test(t)) return true;
    if (/\bused monopoly\b/i.test(t)) return true;
    return false;
}

function splitTradeResources(messageEl) {
    const fullText = messageEl.textContent || '';
    const lo = fullText.toLowerCase();
    const iFor = lo.indexOf(' for ');
    const iWith = lo.indexOf(' with ');
    const gave = [];
    const got = [];
    const imgs = messageEl.querySelectorAll('img');
    for (const img of imgs) {
        const res = resourceFromImg(img);
        if (!res) continue;
        let off = 0;
        try {
            const rng = document.createRange();
            rng.setStart(messageEl, 0);
            rng.setEndBefore(img);
            off = rng.toString().length;
        } catch (_) {
            continue;
        }
        if (iFor < 0) continue;
        if (off < iFor) gave.push(res);
        else if (iWith < 0 || off < iWith) got.push(res);
    }
    return { gave, got };
}

function gainUnknownCard(key) {
    const p = state.players[key];
    if (!p) return;
    for (const res of ALL_RESOURCES) {
        const cap = BANK_MAX[res];
        if (cap == null) continue;
        if (p.ranges[res].max < cap) {
            p.ranges[res].max += 1;
            return;
        }
    }
}

function loseUnknownCard(key) {
    const p = state.players[key];
    if (!p) return;
    for (const res of ALL_RESOURCES) {
        const r = p.ranges[res];
        if (r.max > r.min) {
            r.max -= 1;
            return;
        }
    }
    for (const res of ALL_RESOURCES) {
        const r = p.ranges[res];
        if (r.min > 0) {
            r.min -= 1;
            return;
        }
    }
}

function processFeedRow(rowEl) {
    const scrollItem = rowEl.closest('[data-index][class*="scrollItemContainer"]') || rowEl;
    const dataIndex = scrollItem.getAttribute('data-index');
    if (dataIndex != null) state.lastDataIndex = dataIndex;

    const feed = scrollItem.querySelector('[class*="feedMessage"]') || scrollItem;
    const messagePart = feed.querySelector('[class*="messagePart"]') || feed;
    const text = (messagePart.innerText || messagePart.textContent || '').trim();
    const norm = text.replace(/\s+/g, ' ');
    const h = hashText(norm);
    if (state.hasMessageHash(h)) return false;
    if (shouldSkipRow(norm)) {
        state.rememberMessageHash(h);
        return false;
    }

    const imgs = Array.from(messagePart.querySelectorAll('img'));
    const resourceImgs = imgs.filter((im) => resourceFromImg(im));
    const diceVals = diceValuesFromImgs(imgs);

    const nameSpans = Array.from(messagePart.querySelectorAll('span[style*="color"]')).filter((s) => {
        const st = s.getAttribute('style') || '';
        return /font-weight:\s*600|font-weight:600/.test(st) || /font-weight:\s*700/.test(st);
    });

    let mutated = false;

    const lower = norm.toLowerCase();

    if (lower.includes(' rolled ') && diceVals.length >= 2) {
        const sum = diceVals[0] + diceVals[1];
        state.diceEngine.recordRoll(sum);
        state.rollsSeen++;
        mutated = true;
        state.rememberMessageHash(h);
        emitDice();
        return true;
    }

    const selfRec = state.registry.self;
    const selfKey = selfRec ? state.registry.playerKeyFromRecord(selfRec) : null;

    const firstSpan = nameSpans[0];
    let actorKey = null;
    if ((/^you\b/i.test(norm) || /\byou got\b/i.test(lower) || /\byou discarded\b/i.test(lower)) && selfKey) {
        actorKey = selfKey;
    } else if (firstSpan) {
        actorKey = state.ensurePlayerFromLogSpan(firstSpan).key;
    }

    if (!actorKey && nameSpans.length === 0) {
        state.rememberMessageHash(h);
        return false;
    }

    const getSecondPlayerKey = () => {
        if (nameSpans.length >= 2) return state.ensurePlayerFromLogSpan(nameSpans[1]).key;
        return null;
    };

    const applyResources = (key, deltas) => {
        if (!key) return;
        for (const [res, amt] of Object.entries(deltas)) {
            if (!amt) continue;
            state.rangeDelta(key, res, amt);
        }
        mutated = true;
    };

    const countResources = (arr) => {
        const m = {};
        for (const r of arr) m[r] = (m[r] || 0) + 1;
        return m;
    };

    if (lower.includes(' got ') || lower.includes('received starting resources')) {
        const counts = countResources(resourceImgs.map(resourceFromImg).filter(Boolean));
        for (const [res, n] of Object.entries(counts)) applyResources(actorKey, { [res]: n });
    } else if (lower.includes('discarded') || lower.includes('gave bank')) {
        const counts = countResources(resourceImgs.map(resourceFromImg).filter(Boolean));
        for (const [res, n] of Object.entries(counts)) applyResources(actorKey, { [res]: -n });
    } else if (lower.includes('bought') && imgs.some((i) => (i.getAttribute('alt') || '').includes('Development'))) {
        applyResources(actorKey, { ore: -1, grain: -1, wool: -1 });
    } else if (lower.includes('built a road') || lower.includes('built a ship')) {
        applyResources(actorKey, { lumber: -1, brick: -1 });
    } else if (lower.includes('built a settlement')) {
        applyResources(actorKey, { lumber: -1, brick: -1, grain: -1, wool: -1 });
    } else if (lower.includes('built a city')) {
        applyResources(actorKey, { ore: -3, grain: -2 });
    } else if (lower.includes('took from bank') || lower.includes('from the bank')) {
        const counts = countResources(resourceImgs.map(resourceFromImg).filter(Boolean));
        for (const [res, n] of Object.entries(counts)) applyResources(actorKey, { [res]: n });
    } else if (lower.includes('traded') && lower.includes(' with ')) {
        const { gave, got } = splitTradeResources(messagePart);
        const bankish = /traded with the bank|traded with port|traded with a port/i.test(norm);
        if (bankish) {
            const g = countResources(gave);
            const t = countResources(got);
            for (const [res, n] of Object.entries(g)) applyResources(actorKey, { [res]: -n });
            for (const [res, n] of Object.entries(t)) applyResources(actorKey, { [res]: n });
        } else {
            const otherName = nameSpans[1];
            if (!otherName) {
                state.rememberMessageHash(h);
                return false;
            }
            const { key: otherKey } = state.ensurePlayerFromLogSpan(otherName);
            const g = countResources(gave);
            const t = countResources(got);
            for (const [res, n] of Object.entries(g)) {
                applyResources(actorKey, { [res]: -n });
                applyResources(otherKey, { [res]: n });
            }
            for (const [res, n] of Object.entries(t)) {
                applyResources(actorKey, { [res]: n });
                applyResources(otherKey, { [res]: -n });
            }
        }
    } else if (
        lower.includes('stole') &&
        (lower.includes('all players') || lower.includes('from all') || lower.includes('everyone'))
    ) {
        const res = resourceImgs.map(resourceFromImg).find(Boolean);
        if (res && actorKey) {
            const stealCount = Math.max(
                resourceImgs.filter((i) => resourceFromImg(i) === res).length,
                1
            );
            const others = Object.keys(state.players).filter((k) => k !== actorKey);
            if (others.length) {
                let rem = stealCount;
                let i = 0;
                while (rem > 0) {
                    const ok = others[i % others.length];
                    applyResources(ok, { [res]: -1 });
                    rem--;
                    i++;
                }
            }
            applyResources(actorKey, { [res]: stealCount });
        }
    } else if (lower.includes('stole')) {
        const resList = resourceImgs.map(resourceFromImg).filter(Boolean);

        let stealerKey = actorKey;
        let victimKey = getSecondPlayerKey();

        if (/^you stole/i.test(norm)) {
            if (selfKey) stealerKey = selfKey;
            if (nameSpans.length >= 1) {
                const victimSpan = nameSpans[0];
                victimKey = state.ensurePlayerFromLogSpan(victimSpan).key;
            }
        } else if (/from you\b/i.test(norm)) {
            if (selfKey) victimKey = selfKey;
        }

        if (!victimKey) {
            const m = norm.match(/from\s+([A-Za-z0-9_-]{2,24})\b/i);
            if (m) {
                const vn = m[1];
                const hit = state.registry.byName.get(vn);
                const rec = hit || { name: vn, colorId: null, colorKey: null, hex: null, isSelf: false };
                victimKey = state.registry.playerKeyFromRecord(rec);
                state.getOrCreatePlayer(victimKey, vn, '#888888');
            }
        }

        if (resList.length > 0 && stealerKey && victimKey) {
            applyResources(stealerKey, { [resList[0]]: 1 });
            applyResources(victimKey, { [resList[0]]: -1 });
        } else if (stealerKey && victimKey) {
            state.pendingUnknownSteals.push({ stealerKey, victimKey });
            gainUnknownCard(stealerKey);
            loseUnknownCard(victimKey);
            mutated = true;
        }
    }

    if (mutated) {
        state.clampMaxByBank();
        state.recomputeBankFromMins();
        state.rememberMessageHash(h);
        emitState();
        return true;
    }

    state.rememberMessageHash(h);
    return false;
}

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

function scanExistingLog(root) {
    root.querySelectorAll('[data-index][class*="scrollItemContainer"]').forEach((row) => {
        processFeedRow(row);
    });
}

let _logInitGeneration = 0;

function initTracker() {
    const targetNode = findLogContainer();
    if (!targetNode) {
        setTimeout(initTracker, 800);
        return;
    }
    if (state._logAttachEl === targetNode && state._logObserver) return;

    const gen = ++_logInitGeneration;
    if (state._logObserver) {
        state._logObserver.disconnect();
        state._logObserver = null;
    }
    state._logAttachEl = targetNode;
    state.trackerAttached = true;

    chrome.storage.sync.get(['colonistSettings'], (r) => {
        if (gen !== _logInitGeneration) return;
        if (!targetNode.isConnected) return;

        state._cachedColonistSettings = {
            tracker: true,
            diceEngine: true,
            ...((r && r.colonistSettings) || {}),
        };
        state.registry.scan(state._cachedColonistSettings);
        state.registry.observe(() => state._cachedColonistSettings);

        try {
            scanExistingLog(targetNode);
        } catch (e) {
            console.warn('[CE] scanExistingLog', e);
        }

        state._logObserver = new MutationObserver((mutations) => {
            for (const m of mutations) {
                m.addedNodes.forEach((node) => {
                    if (node.nodeType !== Node.ELEMENT_NODE) return;
                    if (node.matches && node.matches('[data-index][class*="scrollItemContainer"]')) {
                        processFeedRow(node);
                        return;
                    }
                    const inner =
                        node.querySelector && node.querySelector('[data-index][class*="scrollItemContainer"]');
                    if (inner) processFeedRow(inner);
                });
            }
        });
        state._logObserver.observe(targetNode, { childList: true, subtree: true });

        state._emitStatus();
        try {
            emitState();
        } catch (e) {
            console.warn('[CE] emitState', e);
        }
    });
}

chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'sync' && changes.colonistSettings) {
        state._cachedColonistSettings = {
            tracker: true,
            diceEngine: true,
            ...(changes.colonistSettings.newValue || {}),
        };
        state.registry.scan(state._cachedColonistSettings);
    }
});

if (document.body) {
    initTracker();
} else {
    document.addEventListener('DOMContentLoaded', initTracker);
}

let _ceUiGameWatch = null;
(function watchForUiGameOnce() {
    if (document.getElementById('ui-game')) {
        initTracker();
        return;
    }
    if (_ceUiGameWatch) return;
    _ceUiGameWatch = new MutationObserver(() => {
        if (document.getElementById('ui-game')) {
            _ceUiGameWatch.disconnect();
            _ceUiGameWatch = null;
            state._logAttachEl = null;
            _logInitGeneration++;
            if (state._logObserver) {
                state._logObserver.disconnect();
                state._logObserver = null;
            }
            initTracker();
        }
    });
    _ceUiGameWatch.observe(document.documentElement, { childList: true, subtree: true });
})();

setTimeout(() => {
    if (!state._logObserver) initTracker();
}, 2500);

chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local' && changes.resetCardCounts) {
        state.players = {};
        state.pendingUnknownSteals = [];
        state.messageHashes = [];
        state.seenDataIndex.clear();
        state.initBank();
        const targetNode = findLogContainer();
        if (targetNode) scanExistingLog(targetNode);
        state.syncPublicTotals();
        emitState();
    }
    if (namespace === 'local' && changes.resetDiceDeck) {
        state.resetDiceOnly();
    }
    if (namespace === 'local' && changes.resetTracker) {
        state.reset();
        const targetNode = findLogContainer();
        if (targetNode) scanExistingLog(targetNode);
        emitState();
        emitDice();
    }
});
