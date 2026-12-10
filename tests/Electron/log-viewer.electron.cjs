const { getTestTempRoot } = require('../Helpers/Paths.cjs');
// Real Electron hosts and React/KawaiUI. Only fixture logs and a temporary profile are used.
const { app, BrowserWindow, WebContentsView, ipcMain } = require('electron');
const assert = require('node:assert/strict');
const {
    mkdtempSync,
    mkdirSync,
    readFileSync,
    writeFileSync,
} = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');
const root = path.resolve(__dirname, '../..');
const retained = process.argv.includes('--retain');
const fixture = mkdtempSync(
    path.join(getTestTempRoot(), 'kawaikara-log-viewer-'),
);
app.setPath('userData', path.join(fixture, 'profile'));
app.disableHardwareAcceleration();
if (process.platform === 'darwin') app.setActivationPolicy('accessory');
for (const directory of ['main', 'renderer', 'preload'])
    mkdirSync(path.join(fixture, directory));
const build = (source, target, platform) =>
    buildSync({
        entryPoints: [path.join(root, source)],
        outfile: path.join(fixture, target),
        bundle: true,
        platform,
        format: platform === 'browser' ? 'iife' : 'cjs',
        external: platform === 'node' ? ['electron'] : [],
        loader: { '.css': 'empty' },
        jsx: 'automatic',
    });
build(
    'src/Main/Functional/Window/DetachableWindowSurface.ts',
    'main/manager.cjs',
    'node',
);
build('src/Preload/Preload.ts', 'preload/preload.js', 'node');
build('src/Renderer/View/LogViewer/Index.tsx', 'renderer/view.js', 'browser');
const css = [
    require.resolve('@kawaikara/kawai-ui/styles.css'),
    'src/Renderer/Styles/LogViewer.css',
    'src/Renderer/Component/ApplicationInfoControl.css',
    'src/Renderer/Styles/LogViewerWindow.css',
]
    .map((file) =>
        readFileSync(
            path.isAbsolute(file) ? file : path.join(root, file),
            'utf8',
        ),
    )
    .join('\n');
writeFileSync(path.join(fixture, 'renderer/style.css'), css);
writeFileSync(
    path.join(fixture, 'renderer/log-viewer.html'),
    '<!doctype html><link rel="stylesheet" href="style.css"><div id="root"></div><script src="view.js"></script>',
);
const labels = Object.fromEntries(
    ['en', 'ko', 'ja'].map((locale) => [
        locale,
        JSON.parse(
            readFileSync(path.join(root, `locales/${locale}.json`), 'utf8'),
        ).logViewer,
    ]),
);
const { DetachableWindowSurface } = require(
    path.join(fixture, 'main/manager.cjs'),
);
const { IPC_CHANNELS } = (() => {
    const output = buildSync({
        entryPoints: [path.join(root, 'src/Common/IPC.ts')],
        bundle: true,
        platform: 'node',
        format: 'cjs',
        write: false,
    }).outputFiles[0].text;
    const file = path.join(fixture, 'main/channels.cjs');
    writeFileSync(file, output);
    return require(file);
})();
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const timeout = setTimeout(() => {
    console.error('Log viewer test timed out');
    app.exit(1);
}, 60000);
app.whenReady()
    .then(async () => {
        const parent = new BrowserWindow({
            width: 1120,
            height: 760,
            show: false,
            webPreferences: { sandbox: true },
        });
        await parent.loadURL('about:blank');
        let appearance = { theme: 'dark', locale: 'en' };
        const underlying = new WebContentsView({
            webPreferences: { sandbox: true },
        });
        parent.contentView.addChildView(underlying);
        underlying.setBounds({ x: 0, y: 0, width: 1120, height: 760 });
        await underlying.webContents.loadURL('about:blank');
        let restoredFocus = 0;
        const manager = new DetachableWindowSurface({
            retainOnClose: retained,
            parent: () => parent,
            focusUnderlying: () => {
                restoredFocus++;
                (underlying.getVisible()
                    ? underlying.webContents
                    : parent.webContents
                ).focus();
            },
            preload: path.join(fixture, 'preload/preload.js'),
            document: path.join(fixture, 'renderer/log-viewer.html'),
            size: { width: 1220, height: 780, minWidth: 720, minHeight: 480 },
            backgroundColor: () =>
                appearance.theme === 'dark' ? '#161619' : '#fdfcff',
            onStateChanged: (contents, detached) =>
                contents.send(IPC_CHANNELS.logViewer.stateChanged, {
                    detached,
                    visible: manager.isVisible(),
                    ...appearance,
                }),
            onCloseRequested: (contents) =>
                contents.send(IPC_CHANNELS.logViewer.requestClose),
        });
        parent.on('focus', () => manager.focusEmbedded());
        let readCount = 0;
        const files = Array.from({ length: 48 }, (_, i) => ({
            repository: 'application',
            fileName: `2026-10-10-${48 - i}.log`,
            active: i === 0,
            size: 1000,
            modifiedAt: new Date().toISOString(),
        }));
        const entries = Array.from({ length: 140 }, (_, i) => ({
            id: String(i),
            timestamp: '2026-10-10 12:00:00.000',
            level: 'info',
            source: 'application',
            location: 'Application',
            message: `Line ${i}`,
        }));
        ipcMain.handle(IPC_CHANNELS.application.messages, (_event, locale) => ({
            locale,
            logViewer: labels[locale],
        }));
        ipcMain.handle(IPC_CHANNELS.application.listLogFiles, () =>
            structuredClone(files),
        );
        ipcMain.handle(IPC_CHANNELS.application.listLogGroups, () => []);
        ipcMain.handle(
            IPC_CHANNELS.application.readLogFile,
            (_event, _repository, name) => {
                readCount++;
                return {
                    file: files.find((f) => f.fileName === name),
                    entries: structuredClone(entries),
                    truncated: false,
                };
            },
        );
        let pendingMove;
        ipcMain.handle(
            IPC_CHANNELS.logViewer.command,
            async (event, command) => {
                assert.ok(manager.owns(event.sender.id));
                if (command === 'toggle')
                    await (pendingMove = manager.toggle());
                if (command === 'close') manager.close();
                return {
                    detached: manager.isDetached(),
                    visible: manager.isVisible(),
                    ...appearance,
                };
            },
        );
        parent.show();
        app.focus({ steal: true });
        parent.focus();
        if (retained) {
            await manager.prepare();
            await pause(100);
            assert.equal(manager.isEmbedded(), false);
            assert.equal(readCount, 0, 'Prewarming must not query logs');
        }
        const coldStart = performance.now();
        await manager.open();
        console.log(
            retained ? 'Log shell prepared open ms' : 'Log shell cold open ms',
            performance.now() - coldStart,
        );
        const view = parent.contentView.children.find((child) =>
            child.webContents?.getURL().endsWith('log-viewer.html'),
        );
        assert.ok(view);
        const addChild = parent.contentView.addChildView.bind(parent.contentView);
        const setBounds = view.setBounds.bind(view);
        let reattachments = 0, boundsWrites = 0;
        parent.contentView.addChildView = (...args) => { reattachments++; return addChild(...args); };
        view.setBounds = (...args) => { boundsWrites++; return setBounds(...args); };
        for (let i = 0; i < 30; i++) manager.layout();
        assert.equal(reattachments, 0, 'Idle layout must not reattach the native log surface');
        assert.equal(boundsWrites, 0, 'Idle layout must not reset native bounds');
        addChild(underlying);
        manager.layout();
        assert.equal(reattachments, 1, 'Log surface must return above a newly attached site');
        parent.contentView.addChildView = addChild;
        view.setBounds = setBounds;
        const contents = view.webContents;
        const evalView = (code) => contents.executeJavaScript(code);
        const waitUntil = async (ready, message, limit = 3000) => {
            const deadline = Date.now() + limit;
            while (Date.now() < deadline) {
                if (await ready()) return;
                await pause(20);
            }
            assert.fail(message);
        };
        // Exercise real Chromium pointer hit testing, not HTMLElement.click().
        const clickButton = async (label, target = contents) => {
            if (process.argv.includes('--controls-only')) {
                BrowserWindow.fromWebContents(target)?.focus();
                target.focus();
            }
            if (!process.argv.includes('--controls-only'))
                await waitUntil(
                    () => target.isFocused(),
                    'The log surface must receive focus before pointer input',
                );
            await pause(100);
            if (!process.argv.includes('--controls-only'))
                await target.executeJavaScript(
                    'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
                );
            const point = await target.executeJavaScript(`(() => {
      const button = document.querySelector('[title="${label}"]');
      const rect = button.getBoundingClientRect();
      const x = Math.round(rect.x + rect.width - 8), y = Math.round(rect.y + rect.height / 2);
      if (!button.contains(document.elementFromPoint(x, y))) throw new Error('Button is covered');
      return { x, y };
    })()`);
            target.sendInputEvent({ type: 'mouseMove', ...point });
            target.sendInputEvent({
                type: 'mouseDown',
                button: 'left',
                clickCount: 1,
                ...point,
            });
            target.sendInputEvent({
                type: 'mouseUp',
                button: 'left',
                clickCount: 1,
                ...point,
            });
            await pause(30);
        };
        const moveByButton = async (label) => {
            pendingMove = undefined;
            await clickButton(label);
            await waitUntil(
                () => Boolean(pendingMove),
                `First click must dispatch ${label}`,
            );
            await pendingMove;
        };
        for (let i = 0; i < 100; i++) {
            if (
                await evalView(
                    'Boolean(document.querySelector(".log-viewer-entry"))',
                )
            )
                break;
            await pause(40);
        }
        if (process.argv.includes('--controls-only')) {
            await moveByButton(labels.en.detach);
            await evalView(`(() => {
                if (document.querySelectorAll('.multi-select-filter-chevron').length !== 2) throw new Error('Missing filter chevrons');
                for (const arrow of document.querySelectorAll('.multi-select-filter-chevron')) {
                    const a = arrow.getBoundingClientRect(), b = arrow.closest('button').getBoundingClientRect();
                    if (a.width <= 0 || b.width <= 0) throw new Error('Controls must have visible bounds');
                    if (Math.abs(a.y + a.height / 2 - b.y - b.height / 2) > 1) throw new Error('Chevron not centered');
                }
                if (getComputedStyle(document.querySelector('.log-viewer-window-actions')).webkitAppRegion !== 'no-drag') throw new Error('Controls are draggable');
                if (getComputedStyle(document.querySelector('.log-viewer-title')).webkitAppRegion !== 'drag') throw new Error('Title must remain draggable');
            })()`);
            await clickButton(labels.en.close);
            await waitUntil(
                () => !manager.isVisible(),
                'Edge click must close the detached viewer',
            );
            await manager.open();
            if (manager.isDetached()) await manager.toggle();
            const embedded = parent.contentView.children.at(-1).webContents;
            await clickButton(labels.en.close, embedded);
            await waitUntil(
                () => !manager.isVisible(),
                'Edge click must close the embedded viewer',
            );
            console.log(
                'PASS: centered chevrons, title-only dragging, edge clicks close detached and embedded viewers',
            );
            manager.dispose();
            parent.destroy();
            clearTimeout(timeout);
            app.exit(0);
            return;
        }
        assert.equal(
            await evalView(
                'Number(document.querySelector(".log-viewer-table").getAttribute("aria-rowcount"))',
            ),
            141,
        );
        assert.ok(
            await evalView(
                'document.querySelectorAll(".log-viewer-entry").length < 100',
            ),
        );
        assert.equal(
            await evalView(
                'document.querySelectorAll(".log-viewer-file.is-selected").length',
            ),
            1,
        );
        assert.equal(
            await evalView(
                'document.querySelector(".log-viewer-file.is-selected").getAttribute("aria-pressed")',
            ),
            'true',
        );
        assert.equal(
            await evalView(
                'document.querySelector(".log-viewer-log-scroll").contains(document.querySelector(".log-viewer-column-header"))',
            ),
            false,
        );
        assert.equal(
            await evalView(`(() => {
    const scroll = document.querySelector('.log-viewer-log-scroll');
    const header = document.querySelector('.log-viewer-column-header');
    const panel = document.querySelector('.log-viewer-surface');
    return scroll.getBoundingClientRect().top >= header.getBoundingClientRect().bottom - 1 &&
      scroll.getBoundingClientRect().bottom < panel.getBoundingClientRect().bottom - 4;
  })()`),
            true,
        );
        assert.equal(
            await evalView(`(() => {
    const header = document.querySelector('.log-viewer-header-viewport');
    const panel = document.querySelector('.log-viewer-log-panel');
    return Math.abs(header.getBoundingClientRect().right - panel.getBoundingClientRect().right) < 1 &&
      getComputedStyle(header).backgroundColor !== 'rgba(0, 0, 0, 0)';
  })()`),
            true,
            'Header paints all the way across the data scrollbar gutter',
        );
        await evalView(`window.retainedScroll=document.querySelector('.log-viewer-log-scroll');
    retainedScroll.dispatchEvent(new WheelEvent('wheel',{bubbles:true}));
    retainedScroll.scrollTop=0; retainedScroll.scrollLeft=80;
    retainedScroll.dispatchEvent(new Event('scroll'));`);
        await pause(200);
        await evalView(
            `window.retainedRow=document.querySelector('.log-viewer-entry');`,
        );
        entries.push({
            ...entries[0],
            id: 'new',
            message: '<script>should remain text</script>',
        });
        await pause(1600);
        assert.equal(
            await evalView(
                'Number(document.querySelector(".log-viewer-table").getAttribute("aria-rowcount"))',
            ),
            142,
        );
        assert.equal(
            await evalView(
                'retainedRow===document.querySelector(".log-viewer-entry") && retainedScroll===document.querySelector(".log-viewer-log-scroll")',
            ),
            true,
        );
        assert.equal(await evalView('retainedScroll.scrollTop'), 0);
        await evalView(
            `document.querySelector('.log-viewer-file.is-selected').click();`,
        );
        assert.equal(
            await evalView(
                `Boolean(document.querySelector('[title="${labels.en.refresh}"]'))`,
            ),
            false,
        );
        await pause(100);
        assert.equal(
            await evalView(
                'retainedRow===document.querySelector(".log-viewer-entry")',
            ),
            true,
        );
        await pause(2600); // Cross a history refresh without resetting the table or selection.
        assert.equal(
            await evalView(
                'retainedRow===document.querySelector(".log-viewer-entry")',
            ),
            true,
        );
        assert.equal(
            await evalView(
                'document.querySelectorAll(".log-viewer-file.is-selected").length',
            ),
            1,
        );
        const alignment = await evalView(`(() => {
    const h=document.querySelector('.log-viewer-header-cell').getBoundingClientRect();
    const r=document.querySelector('.log-viewer-timestamp').getBoundingClientRect();
    return Math.abs(h.left-r.left);
  })()`);
        assert.ok(alignment < 2, `Horizontal header alignment: ${alignment}`);
        await evalView(
            `retainedScroll.scrollTop=retainedScroll.scrollHeight;retainedScroll.dispatchEvent(new Event('scroll'));`,
        );
        await evalView(
            'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
        );
        await waitUntil(
            () =>
                evalView(
                    'retainedScroll.scrollHeight-retainedScroll.scrollTop-retainedScroll.clientHeight<40',
                ),
            'The virtual table must settle at its existing end before appending',
        );
        entries.push({ ...entries[0], id: 'tail', message: 'Follow latest' });
        await waitUntil(
            () =>
                evalView(
                    `Number(document.querySelector(".log-viewer-table").getAttribute("aria-rowcount"))===${entries.length + 1} && retainedScroll.scrollHeight-retainedScroll.scrollTop-retainedScroll.clientHeight<40`,
                ),
            'Appending a row must keep the virtual table following its new end',
        );
        const originalId = contents.id;
        for (let i = 0; i < 3; i++) {
            parent.show();
            app.focus({ steal: true });
            parent.focus();
            await moveByButton(labels.en.detach);
            assert.equal(manager.isDetached(), true);
            const detached = BrowserWindow.getAllWindows().find(
                (win) => win !== parent,
            );
            assert.ok(detached);
            assert.equal(detached.getParentWindow(), null);
            assert.ok(detached.contentView.children.includes(view));
            assert.equal(contents.id, originalId);
            await pause(200);
            assert.equal(
                await evalView(
                    'retainedScroll===document.querySelector(".log-viewer-log-scroll")',
                ),
                true,
            );
            assert.equal(
                await evalView(
                    'document.querySelector(".log-viewer-entry:last-child .log-viewer-message").textContent',
                ),
                'Follow latest',
            );
            assert.equal(
                await evalView(
                    'retainedScroll.scrollHeight-retainedScroll.scrollTop-retainedScroll.clientHeight<40',
                ),
                true,
            );
            assert.equal(
                await evalView(
                    'getComputedStyle(document.querySelector(".log-viewer-title")).webkitAppRegion',
                ),
                'drag',
            );
            // The app may close every overlay while the independent viewer is in use.
            underlying.setVisible(i === 0);
            if (i === 2) parent.minimize();
            await moveByButton(labels.en.attach);
            assert.ok(parent.contentView.children.includes(view));
            assert.equal(manager.isDetached(), false);
            assert.equal(BrowserWindow.getAllWindows().length, 1);
            assert.equal(parent.isMinimized(), false);
            assert.equal(
                underlying.getVisible(),
                i === 0,
                'Docking must not reopen hidden menu/preferences',
            );
            assert.equal(
                parent.contentView.children.at(-1),
                view,
                'Viewer must stay above current app content',
            );
            assert.equal(
                contents.isFocused(),
                true,
                'Docking restores input without a focus-only click',
            );
            assert.equal(
                await evalView(
                    'getComputedStyle(document.querySelector(".log-viewer-header")).webkitAppRegion',
                ),
                'no-drag',
            );
            assert.equal(
                await evalView(
                    `Boolean(document.querySelector('[title="${labels.en.refresh}"]'))`,
                ),
                false,
            );
            const beforeRefresh = readCount;
            await pause(1400);
            assert.ok(
                readCount > beforeRefresh,
                'Automatic log updates continue after docking',
            );
        }
        assert.equal(restoredFocus, 0);
        if (process.env.KAWAIKARA_LOG_VIEWER_CAPTURE === '1') {
            const file = path.join(fixture, 'docked.png');
            writeFileSync(file, (await contents.capturePage()).toPNG());
            console.log(`Layout capture: ${file}`);
        }
        appearance = { theme: 'light', locale: 'ko' };
        manager.notifyState();
        await pause(100);
        assert.equal(
            await evalView(
                'Boolean(document.querySelector(".kawai-theme-light"))',
            ),
            true,
        );
        assert.equal(
            await evalView(
                `Boolean(document.querySelector('[title="${labels.ko.detach}"]'))`,
            ),
            true,
        );
        await evalView(`(() => {
            for (const arrow of document.querySelectorAll('.multi-select-filter-chevron')) {
                const a = arrow.getBoundingClientRect();
                const b = arrow.closest('button').getBoundingClientRect();
                if (Math.abs(a.y + a.height / 2 - b.y - b.height / 2) > 1) throw new Error('Chevron not centered');
            }
            const actions = document.querySelector('.log-viewer-window-actions');
            if (getComputedStyle(actions).webkitAppRegion !== 'no-drag') throw new Error('Window controls are draggable');
        })()`);
        await clickButton(labels.ko.close);
        if (retained) {
            await pause(100);
            assert.equal(contents.isDestroyed(), false);
            assert.equal(view.getVisible(), false);
            assert.equal(
                await evalView(
                    "document.querySelectorAll('.log-viewer-entry').length",
                ),
                0,
            );
        } else {
            for (let i = 0; i < 50 && !contents.isDestroyed(); i++)
                await pause(20);
            assert.ok(contents.isDestroyed());
        }
        assert.equal(restoredFocus, 1);
        assert.equal(
            underlying.getVisible(),
            false,
            'X closes only the log layer',
        );
        assert.equal(
            parent.webContents.isFocused(),
            true,
            'X focuses the site when overlays are closed',
        );
        const afterClose = readCount;
        await pause(1400);
        assert.equal(readCount, afterClose);
        // Preferences left open before detaching stay open, but are never reopened.
        underlying.setVisible(true);
        const reopenStart = performance.now();
        await manager.open();
        console.log('Log shell reopen ms', performance.now() - reopenStart);
        if (retained)
            assert.equal(
                parent.contentView.children.at(-1).webContents.id,
                contents.id,
            );
        await pause(100);
        await manager.toggle();
        await manager.toggle();
        const secondView = parent.contentView.children.at(-1).webContents;
        await clickButton(labels.ko.close, secondView);
        if (retained) {
            await pause(100);
            assert.equal(secondView.isDestroyed(), false);
        } else {
            for (let i = 0; i < 50 && !secondView.isDestroyed(); i++)
                await pause(20);
            assert.ok(secondView.isDestroyed());
        }
        assert.equal(underlying.getVisible(), true);
        assert.equal(underlying.webContents.isFocused(), true);
        await manager.open();
        await manager.toggle();
        await pause(150);
        BrowserWindow.getAllWindows()
            .find((win) => win !== parent)
            .close();
        await pause(150);
        assert.equal(BrowserWindow.getAllWindows().length, 1);
        await manager.open();
        const moving = manager.toggle();
        assert.equal(
            manager.toggle(),
            moving,
            'Repeated toggle clicks share one transfer',
        );
        manager.dispose();
        await moving;
        assert.equal(BrowserWindow.getAllWindows().length, 1);
        // Closing during the source-host drag-region barrier must also release that host.
        await manager.open();
        await manager.toggle();
        const docking = manager.toggle();
        manager.close();
        await docking;
        assert.equal(BrowserWindow.getAllWindows().length, 1);
        assert.equal(manager.isEmbedded(), false);
        underlying.webContents.close();
        parent.destroy();
        console.log(
            'PASS: initial selection, stable append, full-width header, contained scrollbars, column alignment, first-click detach/attach/close, automatic refresh, unchanged underlying layers, appearance, cleanup.',
        );
        clearTimeout(timeout);
        app.exit(0);
    })
    .catch((error) => {
        console.error(error);
        clearTimeout(timeout);
        app.exit(1);
    });
