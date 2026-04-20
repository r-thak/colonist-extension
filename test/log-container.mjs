/**
 * Runs the same log-root logic as the extension against saved HTML fixtures (no browser).
 * Usage: npm install && npm test
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

function loadFindLogContainer(html) {
    const dom = new JSDOM(html);
    const { window } = dom;
    const ctx = vm.createContext(window);
    const code =
        fs.readFileSync(join(root, 'content/log-container.js'), 'utf8') +
        '\n; void 0;\n';
    vm.runInContext(code, ctx, { filename: 'log-container.js' });
    return window.findLogContainer.bind(window);
}

function rowCount(el) {
    if (!el) return 0;
    return el.querySelectorAll('[data-index][class*="scrollItemContainer"]').length;
}

// Fixture: game log fragment (see repo htmldump)
const fragment = fs.readFileSync(join(root, 'htmldump'), 'utf8');
const wrapped = `<!DOCTYPE html><html><body>${fragment}</body></html>`;

const findLog = loadFindLogContainer(wrapped);
const logRoot = findLog();
assert.ok(logRoot, 'expected log root from htmldump fragment');
assert.ok(rowCount(logRoot) > 0, `expected log rows, got ${rowCount(logRoot)}`);

// When #ui-game exists, selection must stay inside it
const uiGameHtml = `<!DOCTYPE html><html><body>
<div id="ui-game"><div class="virtualContainer-A">${fragment}</div></div>
</body></html>`;
const domGame = new JSDOM(uiGameHtml);
const wGame = domGame.window;
vm.runInContext(
    fs.readFileSync(join(root, 'content/log-container.js'), 'utf8') + '\n; void 0;\n',
    vm.createContext(wGame),
    { filename: 'log-container.js' }
);
const inGameRoot = wGame.findLogContainer();
const ui = wGame.document.getElementById('ui-game');
assert.ok(inGameRoot && ui && ui.contains(inGameRoot), 'log root must be inside #ui-game');

// Player-only dump: no feed → null
const playersOnly = fs.readFileSync(join(root, 'htmldump2'), 'utf8');
const playersWrapped = `<!DOCTYPE html><html><body>${playersOnly}</body></html>`;
const findPlayers = loadFindLogContainer(playersWrapped);
assert.equal(findPlayers(), null, 'player panel should not expose a log root');

console.log('log-container tests: ok (fixtures + #ui-game scoping)');
