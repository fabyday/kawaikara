const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const Module = require('node:module');
const { existsSync, mkdtempSync, readFileSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const { EventEmitter } = require('node:events');
const { buildSync } = require('esbuild');

const root = path.resolve(__dirname, '../..');
function loadSource(relative, mocks = {}) {
    const filename = path.join(root, relative);
    const code = buildSync({
        entryPoints: [filename],
        bundle: true,
        write: false,
        platform: 'node',
        format: 'cjs',
        external: Object.keys(mocks),
        define: {
            __KAWAIKARA_BUILD_CHANNEL__: '"nightly"',
            __KAWAIKARA_DISTRIBUTION_BUILD__: 'false',
            __KAWAIKARA_DISCORD_APP_ID__: '""',
            __KAWAIKARA_UPDATE_TEST_PROFILE__: 'null',
        },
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

const { selectLocalizedReleaseNotes: select } = loadSource(
    'src/Common/ReleaseNotes.ts',
);
const { normalizeReleaseNotes: normalize } = loadSource(
    'src/Main/Functional/Update/ApplicationUpdates.ts',
);
const { getClearAllProfilesConfirmationCopy: copy } = loadSource(
    'src/Main/Functional/Localization/Locale.ts',
);
const { VideoDirectoryHistory } = loadSource(
    'packages/builtin-sites/src/Providers/Video/Shared/VideoDirectoryHistory.ts',
);
const { createNativeRuntimeContext, approvedNativeDeclaration } = loadSource(
    'src/Main/Functional/ProviderView/NativeRuntimeHost.ts',
    { electron: { app: { isPackaged:false, isHardwareAccelerationEnabled:()=>true } } },
);
test('native module attachment is owner-scoped and preserves the retained surface lifecycle', async () => {
    const contents = new EventEmitter();
    contents.id = 77;
    let destroyed = false, closed = 0, nativeHost;
    contents.isDestroyed = () => destroyed;
    const context = createNativeRuntimeContext({modules:['fixture']}, {getView:()=>({webContents:contents})}, {});
    assert.throws(()=>context.attachService(99, {}), /not owned/);
    const release = context.attachService(77, {
        attachWindow(host) { nativeHost = host; host.once('closed', ()=>closed++); },
        async detachWindow(host) { assert.equal(host,nativeHost); },
    });
    assert.equal(nativeHost.webContents, contents);
    assert.equal(nativeHost.isDestroyed(), false);
    destroyed = true;
    contents.emit('destroyed');
    assert.equal(nativeHost.isDestroyed(), true);
    assert.equal(closed, 1);
    await release(); await release();
    assert.equal(contents.listenerCount('destroyed'),0);
    assert.throws(()=>approvedNativeDeclaration({native:{modules:['fixture']},permissions:['internal-view']}),/grants/);
    assert.throws(()=>context.resolveAsset('other','a','a'),/not declared/);
});

test('all-profile dialog copy is provided entirely by the three locale JSON files', () => {
    for (const [locale, language] of [
        ['ko-KR', 'ko'],
        ['ja-JP', 'ja'],
        ['en-US', 'en'],
        ['fr-FR', 'en'],
        ['system', 'ko'],
    ]) {
        const expected = require(path.join(root, `locales/${language}.json`))
            .applicationData.clearAllProfiles;
        assert.deepEqual(copy(locale, 'ko-KR'), expected);
        assert.deepEqual(Object.keys(expected).sort(), [
            'cancel',
            'confirm',
            'detail',
            'message',
            'title',
        ]);
    }
});

test('clear-all confirmation keeps Cancel as the safe default and never clears storage itself', async () => {
    const dialogs = [];
    let response = 0;
    const { confirmClearAllProfiles } = loadSource(
        'src/Main/Functional/App/ApplicationData.ts',
        {
            electron: {
                app: { getLocale: () => 'ja-JP' },
                dialog: {
                    async showMessageBox(options) {
                        dialogs.push(options);
                        return { response };
                    },
                },
            },
        },
    );
    assert.equal(await confirmClearAllProfiles('system'), false);
    assert.equal(dialogs[0].title, copy('ja', '').title);
    assert.deepEqual(dialogs[0].buttons, [
        copy('ja', '').cancel,
        copy('ja', '').confirm,
    ]);
    assert.equal(dialogs[0].defaultId, 0);
    assert.equal(dialogs[0].cancelId, 0);
    response = 1;
    assert.equal(await confirmClearAllProfiles('ko'), true);
    assert.equal(dialogs[1].detail, copy('ko', '').detail);
});

const markdown =
    '## English\n\n### Version\nEnglish change\n## Details\nEnglish details\n\n' +
    '## 한국어\n\n### 버전\n한국어 변경\n## 상세\n한국어 상세\n\n' +
    '## 日本語\n\n### バージョン\n日本語変更\n\n## Build metadata\nChannel: nightly';

test('selects only the resolved app locale, keeps nested H2 topics, and omits metadata', () => {
    for (const [locale, expected, unwanted] of [
        ['ko-KR', '한국어 변경', ['English change', '日本語変更']],
        ['ja-JP', '日本語変更', ['English change', '한국어 변경']],
        ['en-US', 'English change', ['한국어 변경', '日本語変更']],
        ['fr-FR', 'English change', ['한국어 변경', '日本語変更']],
    ]) {
        const body = select(markdown, locale);
        assert.ok(body.includes(expected));
        for (const text of [...unwanted, 'Build metadata', 'Channel: nightly'])
            assert.ok(!body.includes(text));
    }
    assert.ok(select(markdown, 'ko').includes('한국어 상세'));
    assert.equal(
        select(markdown.replace(/\n/g, '\r\n'), 'ko'),
        select(markdown, 'ko'),
    );
    assert.equal(select(undefined, 'ko'), '');
    assert.equal(
        select('Legacy single-language notes', 'ja'),
        'Legacy single-language notes',
    );
});

test('missing or empty translations fall back to one language, never all languages', () => {
    const body =
        '## English\nEN only\n## 한국어\n\n## Build metadata\nprivate metadata';
    assert.equal(select(body, 'ja'), 'EN only');
    assert.equal(select(body, 'ko'), 'EN only');
    assert.equal(
        select('## 한국어\nKR only\n## 日本語\nJA only', 'en'),
        'KR only',
    );
    assert.equal(
        select('## English\n\n## 한국어\n\n## Build metadata\nmeta', 'ja'),
        '',
    );
});

test('GitHub HTML normalization retains language headings, lists, entities, and inert text', () => {
    const html =
        '<h2 id="english"><a href="#english"></a>English</h2><h3>Version</h3>' +
        '<ul><li>Fix A &amp; B</li></ul><h2>한국어</h2><p>한국어 변경 &quot;정렬&quot;</p>' +
        '<h2>日本語</h2><p>&#x65e5;&#26412;語変更 &lt;safe&gt;</p>' +
        '<h2>Build metadata</h2><p>Channel: nightly</p>';
    const notes = normalize(html);
    assert.ok(notes.includes('## English'));
    assert.ok(select(notes, 'en').includes('- Fix A & B'));
    assert.equal(select(notes, 'ko'), '한국어 변경 "정렬"');
    assert.equal(select(notes, 'ja'), '日本語変更 <safe>');
    assert.ok(!select(notes, 'ko').includes('Channel:'));
    assert.doesNotThrow(() => normalize('<p>&#99999999;</p>'));
});

test('array/full-changelog feed entries retain the selected language for each release', () => {
    const notes = normalize([
        { version: '3.0.1', note: markdown },
        { version: '3.0.0', note: markdown },
        null,
    ]);
    assert.equal(select(notes, 'ko').match(/한국어 변경/g).length, 2);
    assert.ok(!select(notes, 'ko').includes('English change'));
});

test('folder history bounds, Home, same-folder deduplication, and forward branching', () => {
    const history = new VideoDirectoryHistory();
    assert.equal(history.target(-1), undefined);
    history.commit('/A');
    history.commit('/A');
    assert.deepEqual(history.target(-1), { directory: undefined });
    history.commit('/B');
    assert.deepEqual(history.target(-1), { directory: '/A' });
    history.commit('/A', -1);
    assert.deepEqual(history.target(1), { directory: '/B' });
    history.commit('/C');
    assert.equal(history.target(1), undefined);
    assert.deepEqual(history.target(-1), { directory: '/A' });
    history.commit('/A', -1);
    history.commit(undefined, -1);
    assert.equal(history.target(-1), undefined);
    assert.deepEqual(history.target(1), { directory: '/A' });
    history.reset('/Restored');
    assert.equal(history.target(-1), undefined);
    assert.equal(history.target(1), undefined);
});

test('failed folder lookup does not mutate the history cursor', () => {
    const history = new VideoDirectoryHistory();
    history.reset('/A');
    history.commit('/B');
    assert.deepEqual(history.target(-1), { directory: '/A' });
    // Directory loading fails: no commit is made, and retry targets the same visit.
    assert.deepEqual(history.target(-1), { directory: '/A' });
    assert.equal(history.target(1), undefined);
});

test('native Video commands are guarded against other sites, overlays, PiP, and destroyed hosts', () => {
    const { WindowManager } = loadSource('tests/Fixtures/ViewerOwners.ts', {
        electron: {},
        'electron-mpv-video': {},
    });
    const manager = Object.create(WindowManager.prototype);
    manager.localDocument = path.join(root, 'packages/builtin-sites/dist/Providers/Video/Renderer/index.html');
    manager.getViewService = () => ({permissions:['internal-view','native-modules'],native:{modules:['fixture']}});
    const sent = [];
    manager.localView = {
        webContents: {
            isDestroyed: () => false,
            send: (...args) => sent.push(args),
        },
    };
    manager.localDocumentVisible = true;
    manager.navigateLocalDocument('back');
    manager.navigateLocalDocument('forward');
    assert.deepEqual(
        sent.map((args) => args[2]),
        ['back', 'forward'],
    );
    manager.localDocumentVisible = false;
    manager.navigateLocalDocument('back');
    manager.localDocumentVisible = true;
    manager.overlayVisible = true;
    manager.navigateLocalDocument('back');
    manager.overlayVisible = false;
    manager.localDocumentPictureInPicture = {};
    manager.navigateLocalDocument('back');
    manager.localDocumentPictureInPicture = undefined;
    manager.localView.webContents.isDestroyed = () => true;
    manager.navigateLocalDocument('back');
    assert.equal(sent.length, 2);
});

test('Video renderer uses a view inside the existing native window', async () => {
    let options, attached;
    class FakeView {
        constructor(value) {
            options = value;
            this.webContents = new EventEmitter();
            this.webContents.id = 999;
            this.webContents.isDestroyed = () => false;
            this.webContents.loadFile = () => Promise.resolve();
            this.webContents.close = () => {};
            this.webContents.setWindowOpenHandler = (handler) => { this.openWindow = handler; };
        }
        setBackgroundColor(value) {
            this.background = value;
        }
        setVisible(value) {
            this.visible = value;
        }
        setBounds(value) {
            this.bounds = value;
        }
    }
    const { WindowManager } = loadSource('tests/Fixtures/ViewerOwners.ts', {
        electron: { WebContentsView: FakeView },
        'electron-mpv-video': {},
    });
    const manager = Object.create(WindowManager.prototype);
    manager.localDocument = path.join(root, 'packages/builtin-sites/dist/Providers/Video/Renderer/index.html');
    manager.getViewService = () => ({permissions:['internal-view','native-modules'],native:{modules:['fixture']}});
    const children = [];
    manager.viewerWindow = {
        isDestroyed: () => false,
        getContentSize: () => [960, 540],
        contentView: { addChildView: (view) => children.push(view) },
    };
    manager.logging = { attachRenderer() {} };
    manager.nativeRuntime = {
        attach: (id) => { assert.equal(id, manager.localView.webContents.id); attached = manager.localView; },
        getCapabilities:()=>({}), watch(){}, forget(){}, detach:async()=>{},
    };
    manager.editingWebContentsIds = new Set();
    const video = await manager.ensureLocalView();
    assert.equal(
        children.length,
        1,
        'normal Video mode creates no BrowserWindow',
    );
    assert.equal(children[0], video);
    assert.equal(
        attached.webContents,
        video.webContents,
        'the stock libmpv service authorizes the view WebContents',
    );
    assert.deepEqual(video.bounds, { x: 0, y: 0, width: 960, height: 540 });
    assert.equal(video.visible, false);
    assert.deepEqual(video.openWindow({ url: 'https://example.com/' }), { action: 'deny' });
    for (const eventName of ['will-navigate', 'will-frame-navigate']) {
        let prevented = false;
        video.webContents.emit(eventName, { preventDefault() { prevented = true; } });
        assert.equal(prevented, true, eventName);
    }
    assert.equal(
        options.webPreferences.preload.endsWith(
            path.join('preload', 'provider.js'),
        ),
        true,
    );
    assert.equal(
        await manager.ensureLocalView(),
        video,
        'the renderer survives site changes',
    );
});
