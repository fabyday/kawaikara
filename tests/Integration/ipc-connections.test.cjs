const { asViewerRuntime } = require('../Helpers/ViewerRuntime.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { EventEmitter } = require('node:events');
const { buildSync } = require('esbuild');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const vm = require('node:vm');
const {
    createBuildDefinitions,
} = require('../../scripts/lib/build-definitions.cjs');
const root = path.resolve(__dirname, '../..');
const code = buildSync({
    stdin: {
        contents: `export { IpcManager } from './src/Main/Manager/IPCManager';
                   export { IPC_CHANNELS } from './src/Common/IPC';
                   export { PROVIDER_VIEW_CHANNELS } from './src/Common/ProviderViewChannels';`,
        resolveDir: root,
        loader: 'ts',
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    external: ['electron'],
    define: createBuildDefinitions(root, {}),
}).outputFiles[0].text;

function fixture() {
    const handlers = new Map();
    const events = new EventEmitter();
    const calls = [];
    let subscriptions = 0;
    let failChannel;
    let failRemove;
    const ipcMain = {
        handle(channel, handler) {
            if (channel === failChannel || handlers.has(channel))
                throw new Error(`Registration failed: ${channel}`);
            handlers.set(channel, handler);
        },
        removeHandler(channel) {
            handlers.delete(channel);
            if (channel === failRemove) throw new Error('Removal failed');
        },
        on: (channel, handler) => events.on(channel, handler),
        off: (channel, handler) => events.off(channel, handler),
    };
    const module = { exports: {} };
    const timers = new Set();
    vm.runInNewContext(code, {
        module,
        exports: module.exports,
        process,
        console,
        URL,
        __dirname: path.join(root, 'dist/main'),
        __filename: path.join(root, 'dist/main/main.js'),
        setTimeout: (callback) => {
            timers.add(callback);
            return callback;
        },
        clearTimeout: (callback) => timers.delete(callback),
        require: (id) =>
            id === 'electron'
                ? {
                      ipcMain,
                      clipboard: {
                          writeText: (text) => calls.push(['copy', text]),
                      },
                      app: {
                          getLocale: () => 'en-US',
                          relaunch: () => calls.push(['relaunch']),
                          quit() {},
                      },
                  }
                : require(id),
    });
    const { IpcManager, IPC_CHANNELS: channels, PROVIDER_VIEW_CHANNELS: viewChannels } = module.exports;
    const windows = {
        setEditingState: (...args) => calls.push(['editing', ...args]),
        setTabNavigationState: (...args) => calls.push(['tab-navigation', ...args]),
        setLocalDocumentPresentation: (...args) =>
            calls.push(['presentation', ...args]),
        notifyNativeRendererReady: (...args) =>
            calls.push(['ready', ...args]),
        commandLogViewer: (...args) => calls.push(['log', ...args]),
        hideOverlay: () => calls.push(['hide']),
        showOverlay: () => calls.push(['show']),
    };
    const social = {
        openLink: (id) => calls.push(['social', id]),
        getDeveloperYouTubeStatus: () => ({ isLive: false }),
    };
    const data = {
        selectLocation: (locale) => calls.push(['location', locale]),
    };
    const sites = {
        ensureRuntime:async()=>{},
        select: async () => {
            throw new Error('Provider failed');
        },
    };
    const runtime = asViewerRuntime(windows);
    runtime.viewServices.push(...[{ providerId: 'kawaikara.video', methods: {
            librarySnapshot: { audience: 'both', run: () => { calls.push(['library']); return []; } },
            presentationChanged: { run: ({ viewId }, state) => windows.setLocalDocumentPresentation(viewId, state) },
            playbackRendererReady: { run: ({ viewId }) => windows.notifyNativeRendererReady(viewId) },
        } }]);
    const manager = new IpcManager(
        {},
        sites,
        runtime,
        {
            get: () => ({ graphicsMode: 'native' }),
            update: async (patch) => patch,
        },
        social,
        {},
        {},
        {},
        data,
        {
            subscribe: () => {
                subscriptions++;
                return () => subscriptions--;
            },
        },
    );
    const mainFrame = {
        url: pathToFileURL(path.join(root, 'dist/renderer/index.html')).href,
    };
    const event = { sender: { id: 10, mainFrame, isDestroyed: () => false }, senderFrame: mainFrame };
    windows.overlaySurface = { webContents: event.sender };
    const videoFrame = { url: pathToFileURL(path.join(path.dirname(require.resolve('@kawaikara/builtin-sites')), 'Providers/Video/Renderer/index.html')).href };
    const videoEvent = { sender: { id: 11, mainFrame: videoFrame, isDestroyed: () => false }, senderFrame: videoFrame };
    windows.localView = { webContents: videoEvent.sender };
    windows.localDocument = path.join(path.dirname(require.resolve('@kawaikara/builtin-sites')), 'Providers/Video/Renderer/index.html');
    windows.localProviderId = 'kawaikara.video';
    return {
        manager,
        channels,
        viewChannels,
        videoEvent,
        windows,
        event,
        calls,
        handlers,
        events,
        timers,
        subscriptions: () => subscriptions,
        failRegistration: (value) => {
            failChannel = value;
        },
        failCleanup: (value) => {
            failRemove = value;
        },
        invoke: (channel, ...args) => handlers.get(channel)(event, ...args),
    };
}

test('all feature groups connect once and fully disconnect, including clipboard and events', async () => {
    const f = fixture();
    const unrelated = () => {};
    f.events.on(f.channels.overlay.editingChanged, unrelated);
    f.manager.initialize();
    assert.equal(f.handlers.size, 65);
    assert.equal(f.subscriptions(), 1);
    f.manager.initialize();
    assert.equal(f.handlers.size, 65);
    assert.equal(f.subscriptions(), 1);
    f.invoke(f.channels.application.copyText, 'copied');
    await f.invoke(f.channels.social.openLink, 'discord');
    assert.throws(
        () => f.invoke(f.channels.application.copyText, 42),
        /Clipboard/,
    );
    await assert.rejects(
        f.invoke(f.channels.social.openLink, 'unknown'),
        /Unknown application link/,
    );
    f.events.emit(f.channels.overlay.editingChanged, f.event, true);
    f.events.emit(f.channels.overlay.editingChanged, f.event, 'invalid');
    f.events.emit(f.channels.overlay.tabNavigationChanged, f.event, true);
    f.events.emit(f.channels.overlay.tabNavigationChanged, f.event, 'invalid');
    await f.handlers.get(f.viewChannels.request)(f.videoEvent, 'presentationChanged', ['frame']);
    await f.handlers.get(f.viewChannels.request)(f.videoEvent, 'playbackRendererReady', []);
    assert.deepEqual(f.calls, [
        ['copy', 'copied'],
        ['social', 'discord'],
        ['editing', 10, true],
        ['tab-navigation', 10, true],
        ['presentation', 11, 'frame'],
        ['ready', 11],
    ]);
    f.manager.dispose();
    f.manager.dispose();
    assert.equal(f.handlers.size, 0);
    assert.equal(f.subscriptions(), 0);
    assert.deepEqual(f.events.listeners(f.channels.overlay.editingChanged), [
        unrelated,
    ]);
    assert.equal(
        f.events.listenerCount(f.viewChannels.event),
        0,
    );
    assert.equal(
        f.events.listenerCount(f.viewChannels.event),
        0,
    );
    f.manager.initialize();
    assert.equal(f.handlers.size, 65);
    f.manager.dispose();
});

test('partial registration rolls back earlier groups and leaves unrelated handlers alone', () => {
    const f = fixture();
    const unrelated = () => {};
    f.handlers.set('unrelated-handler', unrelated);
    f.failRegistration(f.viewChannels.request);
    assert.throws(() => f.manager.initialize(), /Registration failed/);
    assert.deepEqual([...f.handlers], [['unrelated-handler', unrelated]]);
    assert.equal(f.subscriptions(), 0);
    assert.equal(f.events.eventNames().length, 0);
    f.failRegistration(undefined);
    f.manager.initialize();
    assert.equal(f.handlers.size, 66);
    f.manager.dispose();
});

test('one failed removal still releases every other feature and allows reinitialization', () => {
    const f = fixture();
    f.manager.initialize();
    f.failCleanup(f.viewChannels.request);
    assert.throws(() => f.manager.dispose(), /IPC cleanup failed/);
    assert.equal(f.handlers.size, 0);
    assert.equal(f.subscriptions(), 0);
    assert.equal(f.events.eventNames().length, 0);
    f.failCleanup(undefined);
    f.manager.initialize();
    f.manager.dispose();
});

test('settings and log sender checks remain enforced after extraction', async () => {
    const f = fixture();
    f.manager.initialize();
    const select = f.handlers.get(f.channels.data.selectLocation);
    const bridge = f.handlers.get(
        f.channels.application.webExtensionConnection,
    );
    const log = f.handlers.get(f.channels.logViewer.command);
    for (const senderFrame of [
        null,
        { url: f.event.senderFrame.url },
        { url: 'https://example.com/' },
    ]) {
        const event = { ...f.event, senderFrame };
        assert.throws(
            () => select(event, 'en-US'),
            /Only the application settings UI/,
        );
        await assert.rejects(
            bridge(event, 'status'),
            /Only the application settings UI/,
        );
        assert.throws(() => log(event, 'open'), /main frame/);
    }
    // A remote main frame is also rejected for settings-only operations.
    const remote = { url: 'https://example.com/' };
    assert.throws(
        () =>
            select(
                { sender: { mainFrame: remote }, senderFrame: remote },
                'en-US',
            ),
        /Only the application settings UI/,
    );
    select(f.event, 'en-US');
    assert.deepEqual(f.calls, [['location', 'en-US']]);
    f.manager.dispose();
});

test('optional browser bridge can be attached or replaced after registration', async () => {
    const f = fixture();
    f.manager.initialize();
    await assert.rejects(
        f.invoke(f.channels.application.webExtensionConnection, 'status'),
        /unavailable/,
    );
    f.manager.setWebExtensionManager({ status: () => 'first' });
    assert.equal(
        await f.invoke(f.channels.application.webExtensionConnection, 'status'),
        'first',
    );
    f.manager.setWebExtensionManager({ status: () => 'second' });
    assert.equal(
        await f.invoke(f.channels.application.webExtensionConnection, 'status'),
        'second',
    );
    f.manager.dispose();
});

test('failed Provider navigation restores the overlay and disposal cancels a scheduled relaunch', async () => {
    const f = fixture();
    f.manager.initialize();
    await assert.rejects(
        f.invoke(f.channels.sites.open, 'broken'),
        /Provider failed/,
    );
    assert.deepEqual(f.calls, [['hide'], ['show']]);
    await f.invoke(
        f.channels.preferences.update,
        { graphicsMode: 'software' },
        { restartForGraphicsChange: true },
    );
    assert.equal(f.timers.size, 1);
    f.manager.dispose();
    assert.equal(f.timers.size, 0);
});


test('Provider operations reject foreign, stale and navigated callers and enforce audience', async () => {
    const f = fixture();
    f.manager.initialize();
    const call = f.handlers.get(f.viewChannels.request);
    const snapshot = event => call(event, 'librarySnapshot', [], event === f.event ? 'kawaikara.video' : undefined);
    await assert.rejects(snapshot(f.event), /not authorized/);
    await snapshot(f.videoEvent);
    assert.deepEqual(f.calls, [['library']]);
    const frame = f.videoEvent.senderFrame;
    for (const event of [
        { ...f.videoEvent, senderFrame: null },
        { ...f.videoEvent, senderFrame: { url: frame.url } },
        { ...f.videoEvent, sender: { ...f.videoEvent.sender } },
        { ...f.event, sender: { ...f.event.sender } },
    ]) await assert.rejects(snapshot(event), /not authorized/);
    await assert.rejects(call(f.event, 'playbackRendererReady', [], 'kawaikara.video'), /not authorized/);
    await assert.rejects(call(f.videoEvent, 'librarySnapshot', [], 'other.provider'), /not authorized/);
    const saved = frame.url;
    for (const url of ['https://example.com/', 'file:///tmp/other.html', 'not a URL']) {
        frame.url = url;
        await assert.rejects(snapshot(f.videoEvent), /not authorized/);
    }
    frame.url = saved;
    f.videoEvent.sender.isDestroyed = () => true;
    await assert.rejects(snapshot(f.videoEvent), /not authorized/);
    f.videoEvent.sender.isDestroyed = () => false;
    f.windows.localView = undefined;
    await assert.rejects(snapshot(f.videoEvent), /not authorized/);
    assert.deepEqual(f.calls, [['library']]);
    f.manager.dispose();
});
