const assert = require('node:assert/strict');
const { test } = require('node:test');
const { EventEmitter } = require('node:events');
const Module = require('node:module');
const path = require('node:path');
const { buildSync } = require('esbuild');

function loadSource(relative, mocks) {
    const filename = path.resolve(__dirname, '../..', relative);
    const code = buildSync({
        entryPoints: [filename],
        bundle: true,
        write: false,
        platform: 'node',
        format: 'cjs',
        external: Object.keys(mocks),
    }).outputFiles[0].text;
    const loaded = new Module(filename, module);
    loaded.paths = module.paths;
    loaded.require = (id) =>
        Object.hasOwn(mocks, id)
            ? mocks[id]
            : Module.prototype.require.call(loaded, id);
    loaded._compile(code, filename);
    return loaded.exports;
}
const { bindWindowInput, resolveWindowInput, resolveBrowserNavigation } =
    loadSource('src/Main/Functional/Window/WindowInput.ts', { electron: {} });
function key(key, extra = {}) {
    return {
        key,
        type: 'keyDown',
        isAutoRepeat: false,
        isComposing: false,
        control: false,
        meta: false,
        alt: false,
        shift: false,
        ...extra,
    };
}
function state(extra = {}) {
    return {
        surface: 'overlay',
        active: true,
        editing: false,
        overlay: 'menu',
        closeMenuOnEscape: true,
        localDocumentVisible: false,
        localDocumentPictureInPicture: false,
        ...extra,
    };
}

test('modal Back and menu actions preserve editing, IME, modifier and shortcut ownership', () => {
    assert.equal(
        resolveWindowInput(
            key('Escape'),
            state({ overlay: 'preference', editing: true }),
        ),
        'back',
    );
    assert.equal(
        resolveWindowInput(
            key('Backspace'),
            state({ overlay: 'preference', editing: true }),
        ),
        'renderer',
    );
    assert.equal(
        resolveWindowInput(key('Backspace'), state({ overlay: 'preference' })),
        'back',
    );
    assert.equal(
        resolveWindowInput(
            key('Tab', { shift: true }),
            state({ overlay: 'preference' }),
        ),
        'consume',
    );
    assert.equal(
        resolveWindowInput(key('Tab'), state({ overlay: 'update' })),
        'renderer',
    );
    assert.equal(
        resolveWindowInput(key('p'), state({ overlay: 'update' })),
        'renderer',
    );
    assert.equal(
        resolveWindowInput(key('Tab'), state({ editing: true })),
        'toggle-menu',
    );
    assert.equal(
        resolveWindowInput(key('Escape'), state({ editing: true })),
        'renderer',
    );
    assert.equal(
        resolveWindowInput(key('Escape'), state({ closeMenuOnEscape: false })),
        'shortcut',
    );
    for (const extra of [
        { isAutoRepeat: true },
        { isComposing: true },
        { control: true },
        { meta: true },
        { alt: true },
        { shift: true },
        { type: 'keyUp' },
    ]) {
        assert.equal(
            resolveWindowInput(key('Tab', extra), state()),
            'shortcut',
        );
    }
});

test('Video host and retained view share actions, while PiP consumes menu keys and editors keep Space', () => {
    for (const surface of ['viewer', 'local']) {
        const active = state({
            surface,
            localDocumentVisible: true,
            overlay: undefined,
        });
        assert.equal(resolveWindowInput(key('Tab'), active), 'toggle-menu');
        assert.equal(resolveWindowInput(key('Tab'), {...active, editing:true}), 'renderer');
        assert.equal(
            resolveWindowInput(key('Tab'), {
                ...active,
                localDocumentPictureInPicture: true,
            }),
            'consume',
        );
        assert.equal(resolveWindowInput(key(' '), active), 'shortcut');
        assert.equal(resolveWindowInput(key(' '), {...active, sitePlaybackShortcut:true}), 'toggle-site-playback');
        assert.equal(
            resolveWindowInput(key(' ', { code: 'Space' }), {
                ...active,
                editing: true,
            }),
            'shortcut',
        );
        assert.equal(
            resolveWindowInput(key('Tab'), { ...active, localDocumentVisible: false }),
            'shortcut',
        );
    }
    assert.equal(resolveBrowserNavigation('browser-backward'), 'back');
    assert.equal(resolveBrowserNavigation('browser-forward'), 'forward');
    assert.equal(resolveBrowserNavigation('media-play-pause'), undefined);
});

test('input binding reads live state and prioritizes native editing over actions and shortcuts', () => {
    const contents = new EventEmitter();
    const seen = [];
    contents.copy = () => seen.push('copy');
    let current = state();
    bindWindowInput(contents, {
        getState: () => current,
        dispatch: (action) => seen.push(action),
        shortcut: (_input, editing) => {
            seen.push(['shortcut', editing]);
            return true;
        },
    });
    function emit(input) {
        let prevented = false;
        contents.emit(
            'before-input-event',
            {
                preventDefault: () => {
                    prevented = true;
                },
            },
            input,
        );
        return prevented;
    }
    assert.equal(emit(key('Tab')), true);
    current = state({ surface: 'site', editing: true });
    assert.equal(
        emit(
            key('c', {
                [process.platform === 'darwin' ? 'meta' : 'control']: true,
            }),
        ),
        true,
    );
    assert.equal(emit(key('x')), true);
    current = state({ surface: 'site', active: false });
    assert.equal(emit(key('Tab')), false);
    current = state({ overlay: 'preference', editing: true });
    assert.equal(emit(key('Backspace')), false);
    assert.deepEqual(seen, ['toggle-menu', 'copy', ['shortcut', true]]);
});

function playbackFixture() {
    const attached = [],
        detached = [];
    let disposed = 0;
    const { VideoPlaybackRuntime } = loadSource(
        'packages/builtin-sites/src/Providers/Video/Runtime/VideoPlaybackRuntime.ts',
        {
            electron: {
                app: {
                    isPackaged: false,
                    isHardwareAccelerationEnabled: () => true,
                },
            },
        },
    );
    function view(id) {
        const webContents = new EventEmitter();
        Object.assign(webContents, { id, isDestroyed: () => false });
        return { webContents };
    }
    let current = view(1),
        pip = false,
        replacements = 0,
        replace;
    const runtime = new VideoPlaybackRuntime({
        loadModule(name) {
            assert.equal(name, 'electron-mpv-video');
            return {
                createMpvMain: () => ({
                    attachWindow: (host) => attached.push(host),
                    detachWindow: async (host) => detached.push(host),
                    dispose: async () => {
                        disposed++;
                    },
                }),
            };
        },
        platform: process.platform, arch: process.arch, gpuAccelerationEnabled: true,
        logger: { warn() {}, error() {} }, resolveAsset: () => '/fixture/addon.node', environment: () => undefined,
        currentViewId: () => current?.webContents.id,
        isPictureInPicture: () => pip,
        replaceView: async (id) => { replacements++; return replace ? replace(id) : true; },
        attachService: (id, service) => {
            assert.equal(id, current.webContents.id);
            service.attachWindow(current);
            const owned = current;
            return () => service.detachWindow(owned);
        },
    });
    runtime.getCapabilities = () => ({ nativeBackendAvailable: true });
    return {
        runtime,
        view,
        attached,
        detached,
        get disposed() {
            return disposed;
        },
        get current() {
            return current;
        },
        set current(value) {
            current = value;
        },
        set pip(value) {
            pip = value;
        },
        set replace(value) {
            replace = value;
        },
        get replacements() {
            return replacements;
        },
    };
}

test('native playback owns attachment/detachment while retained views survive host changes', async () => {
    const f = playbackFixture();
    f.runtime.attach(f.current.webContents.id);
    assert.equal(f.attached[0].webContents, f.current.webContents);
    // Moving the same retained view into PiP does not require a second native attachment.
    f.pip = true;
    assert.equal(await f.runtime.recover(1), false);
    f.pip = false;
    assert.equal(await f.runtime.recover(999), false);
    await f.runtime.detach(f.current.webContents.id);
    await f.runtime.detach(f.current.webContents.id);
    assert.deepEqual(f.detached, [f.attached[0]]);
    await f.runtime.dispose();
    assert.equal(f.disposed, 1);
});

test('recovery coalesces concurrent requests and selects software before replacing the view', async () => {
    const f = playbackFixture();
    let finish;
    f.replace = () => {
        assert.deepEqual(f.runtime.rendererPreferences, {
            disableBlinkFeatures: 'WebGPU',
        });
        return new Promise((resolve) => {
            finish = resolve;
        });
    };
    const first = f.runtime.recover(1);
    assert.equal(f.runtime.recover(1), first);
    finish(true);
    assert.equal(await first, true);
    assert.equal(await f.runtime.recover(1), false);
    assert.equal(f.replacements, 1);
    await f.runtime.dispose();
});

test('readiness, destruction, and disposal cannot leave a watchdog recovering a stale renderer', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const f = playbackFixture();
    f.runtime.attach(f.current.webContents.id);
    f.runtime.markReady(1);
    f.runtime.watch(f.current.webContents.id); // Renderer ready may arrive before loadFile resolves.
    t.mock.timers.tick(5000);
    assert.equal(f.replacements, 0);
    const old = f.current;
    f.current = f.view(2);
    f.runtime.attach(f.current.webContents.id);
    f.runtime.watch(f.current.webContents.id);
    f.runtime.markReady(old.webContents.id);
    f.runtime.forget(old.webContents.id);
    t.mock.timers.tick(5000);
    await Promise.resolve();
    assert.equal(f.replacements, 1);
    await f.runtime.dispose();

    const stopped = playbackFixture();
    stopped.runtime.watch(stopped.current);
    await stopped.runtime.dispose();
    t.mock.timers.tick(5000);
    assert.equal(stopped.replacements, 0);
});

test('native close is intercepted before asynchronous preparation, and only navigation commands dispatch', () => {
    const { bindViewerWindowEvents } = loadSource(
        'src/Main/Functional/Window/ViewerWindowEvents.ts',
        { electron: {} },
    );
    const viewer = new EventEmitter(),
        seen = [];
    let defer = true;
    bindViewerWindowEvents(viewer, {
        layout() {},
        refreshStacking() {},
        topmostChanged() {},
        fullScreenChanged() {},
        visible() {},
        focused() {},
        closed: () => seen.push('closed'),
        navigate: (direction) => seen.push(direction),
        shouldDeferClose: () => defer,
        prepareClose: () => seen.push('prepare'),
    });
    viewer.emit('app-command', {}, 'media-play-pause');
    viewer.emit('app-command', {}, 'browser-backward');
    viewer.emit('close', { preventDefault: () => seen.push('prevent') });
    defer = false;
    viewer.emit('close', { preventDefault: () => seen.push('unexpected') });
    viewer.emit('closed');
    assert.deepEqual(seen, ['back', 'prevent', 'prepare', 'closed']);
});

test('late load completion after playback disposal cannot restart recovery', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const f = playbackFixture();
    await f.runtime.dispose();
    f.runtime.watch(f.current.webContents.id);
    t.mock.timers.tick(5000);
    assert.equal(await f.runtime.recover(1), false);
    assert.equal(f.replacements, 0);
});

test('site bindings read current Provider policy and intercept only application actions in subframes', () => {
    const { bindSiteSurfaceEvents } = loadSource(
        'src/Main/Functional/Window/SiteSurfaceEvents.ts',
        { electron: {} },
    );
    const contents = new EventEmitter(),
        actions = [],
        routes = [];
    let current = true,
        allowed = true,
        policy = 'deny',
        openWindow;
    contents.setWindowOpenHandler = (handler) => {
        openWindow = handler;
    };
    bindSiteSurfaceEvents(
        contents,
        {},
        {
            isCurrent: () => current,
            getViewer: () => undefined,
            ready() {},
            applyTheme() {},
            refreshSurface() {},
            parseAction: (url) =>
                url.startsWith('kawaikara:') ? 'open' : undefined,
            dispatchAction: (action) => actions.push(action),
            allowNavigation: () => allowed,
            resolveWindowPolicy: () => policy,
            navigated: (url) => routes.push(url),
            clearEditing() {},
            titleChanged() {},
            devToolsChanged() {},
            popupOpened() {},
            popupClosed() {},
            logger: { debug() {}, warn() {}, error() {} },
        },
    );
    const page = 'https://video.example/watch';
    function navigation(eventName, url) {
        let prevented = false;
        const event = {
            url,
            preventDefault: () => {
                prevented = true;
            },
        };
        contents.emit(eventName, event, url);
        return prevented;
    }
    assert.equal(navigation('will-navigate', page), false);
    allowed = false;
    assert.equal(navigation('will-redirect', page), true);
    assert.equal(openWindow({ url: page }).action, 'deny');
    assert.equal(navigation('will-frame-navigate', page), false);
    assert.equal(navigation('will-frame-navigate', 'kawaikara:open'), true);
    assert.deepEqual(actions, ['open']);
    allowed = true;
    policy = 'popup';
    assert.equal(openWindow({ url: page }).action, 'allow');
    current = false;
    assert.equal(navigation('will-navigate', 'kawaikara:open'), true);
    assert.equal(openWindow({ url: 'kawaikara:open' }).action, 'deny');
    assert.deepEqual(
        actions,
        ['open'],
        'retired sites cannot dispatch Provider actions',
    );
    current = true;
    contents.emit('did-navigate-in-page', {}, page, false);
    contents.emit('did-navigate-in-page', {}, page, true);
    assert.deepEqual(
        routes,
        [page],
        'PiP policy is evaluated only for committed main-frame routes',
    );
});

test('external app modal owns Escape and ordinary keys without triggering site shortcuts', () => {
    assert.equal(resolveWindowInput(key('Escape'), state({ overlay: 'external-app', editing: true })), 'back');
    assert.equal(resolveWindowInput(key('Tab'), state({ overlay: 'external-app' })), 'renderer');
    assert.equal(resolveWindowInput(key('p'), state({ overlay: 'external-app' })), 'renderer');
});

test('closed viewer releases state without reading destroyed native webContents', () => {
    const { ViewerLifecycle } = loadSource('src/Main/Functional/Viewer/ViewerLifecycle.ts', { electron: {} });
    const calls = [];
    const destroyedContents = { isDestroyed: () => true, get id() { throw new Error('Object has been destroyed'); } };
    const host = {
        editingWebContentsIds: new Set([1, 2, 3, 4]),
        logViewer: { dispose: () => calls.push('log') },
        pictureInPicture: { handleViewerClosed: () => calls.push('pip') },
        siteView: { webContents: destroyedContents },
        localView: { webContents: { isDestroyed: () => false, close: () => calls.push('video'), get id() { throw new Error('Destroyed ID'); } } },
        overlayVisible: true,
        clearLocalDocumentPictureInPictureReassertions() {},
        clearLocalDocumentPictureInPicturePointerMonitor() {},
        clearOverlayRevealTimer() {}, stopExternalFullscreenMonitoring() {}, stopNativeInitialization() {},
        destroySiteView() { calls.push('site'); this.siteView = undefined; },
        releaseNativeWindow() { calls.push('release'); },
    };
    const lifecycle = new ViewerLifecycle(host, { getLogger: () => ({}) });
    const window = { isDestroyed: () => true, get webContents() { throw new Error('Object has been destroyed'); } };
    assert.doesNotThrow(() => lifecycle.handleViewerClosed(window, { webContents: destroyedContents }));
    assert.equal(host.editingWebContentsIds.size, 0);
    assert.equal(host.localView, undefined);
    assert.equal(host.overlayVisible, false);
    assert.deepEqual(calls, ['log', 'pip', 'site', 'video', 'release']);
});


test('standalone app consent captures navigation without leaking keys to the Provider', () => {
    assert.equal(resolveWindowInput(key('Escape'), state({ overlay: 'external-app-permission', editing: true })), 'back');
    assert.equal(resolveWindowInput(key('Tab'), state({ overlay: 'external-app-permission' })), 'renderer');
    assert.equal(resolveWindowInput(key('p'), state({ overlay: 'external-app-permission' })), 'renderer');
});

test('page Tab traversal survives controls, while Escape immediately restores the menu shortcut', () => {
    const contents = new EventEmitter();
    let current = state({ surface: 'site', pageTabNavigation: true, editing: false });
    const shortcuts = [];
    const dispose = bindWindowInput(contents, {
        getState: () => current,
        dispatch: () => assert.fail('Remote pages use the configured shortcut'),
        shortcut: (input, editing) => { shortcuts.push([input.key, editing]); return !editing; },
    });
    const send = input => {
        let prevented = false;
        contents.emit('before-input-event', { preventDefault: () => { prevented = true; } }, input);
        return prevented;
    };
    assert.equal(send(key('Tab')), false);
    assert.equal(send(key('Tab', { shift: true })), false);
    assert.deepEqual(shortcuts, []);
    assert.equal(send(key('Escape')), false);
    // Deliberately leave the renderer report stale to exercise the IPC race.
    current = { ...current, editing: true };
    assert.equal(send(key('Tab')), true);
    assert.deepEqual(shortcuts, [['Tab', false]]);
    contents.emit('before-mouse-event', {}, { type: 'mouseDown' });
    assert.equal(send(key('Tab')), false);
    assert.equal(send(key('Escape', { isComposing: true })), false);
    assert.equal(send(key('Tab')), false);
    contents.emit('did-start-navigation', {}, 'https://example.com', false, true);
    assert.equal(send(key('Tab')), false);
    dispose();
    assert.equal(contents.listenerCount('before-mouse-event'), 0);
});

test('page navigation reports belong to the current site and are cleared with the document or connection', () => {
    const { ViewerInput } = loadSource('src/Main/Functional/Viewer/ViewerInput.ts', { electron: {} });
    const contents = new EventEmitter();
    contents.id = 123;
    const host = {
        siteView: { webContents: contents },
        areViewerRequestsAccepted: () => true,
        overlayVisible: false, closeMenuOnEscape: true,
        localDocumentVisible: false,
    };
    const input = new ViewerInput(host, { getLogger: () => ({}) });
    let menuRequests = 0;
    input.setShortcutHandler((_key, editing) => { if (!editing) menuRequests++; return !editing; });
    let dispose = input.connectWindowInput(contents, 'site');
    const tab = () => contents.emit('before-input-event', { preventDefault() {} }, key('Tab'));
    assert.equal(input.setTabNavigationState(999, true), false);
    assert.equal(input.setTabNavigationState(123, true), true);
    tab(); assert.equal(menuRequests, 0);
    contents.emit('did-start-navigation', {}, 'https://example.com/new', false, true);
    tab(); assert.equal(menuRequests, 1);
    input.setTabNavigationState(123, true);
    dispose();
    assert.equal(contents.listenerCount('did-start-navigation'), 0);
    dispose = input.connectWindowInput(contents, 'site');
    tab(); assert.equal(menuRequests, 2);
    host.siteView = { webContents: { id: 456 } };
    assert.equal(input.setTabNavigationState(123, true), false);
    tab(); assert.equal(menuRequests, 2);
    dispose();
});
