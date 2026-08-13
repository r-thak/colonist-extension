// Runs in MAIN world — widens window.innerWidth so Colonist's canvas resize uses full width (see plan).
(function () {
    if (window.__ceInnerWidthHook) return;
    window.__ceInnerWidthHook = true;
    const desc = Object.getOwnPropertyDescriptor(Window.prototype, 'innerWidth');
    if (!desc || typeof desc.get !== 'function') return;
    const origGet = desc.get;
    let bonus = 0;
    window.addEventListener('message', function (e) {
        if (e.source !== window || !e.data || e.data.source !== 'ce-fs') return;
        if (e.data.op === 'setBonus') bonus = Math.max(0, Number(e.data.px) || 0);
    });
    try {
        Object.defineProperty(window, 'innerWidth', {
            configurable: true,
            enumerable: true,
            get: function () {
                return origGet.call(window) + bonus;
            },
        });
    } catch (err) {
        console.warn('[CE] innerWidth hook failed', err);
    }
})();
