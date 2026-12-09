const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { buildSync } = require('esbuild');
const ts = require('typescript');
const root = path.resolve(__dirname, '../..');
const catalogs = Object.fromEntries(
    ['en', 'ko', 'ja'].map((language) => [
        language,
        require(path.join(root, 'locales', language + '.json')),
    ]),
);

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

function flatten(value, prefix = '', result = {}) {
    for (const [key, item] of Object.entries(value)) {
        if (typeof item === 'object') flatten(item, prefix + key + '.', result);
        else result[prefix + key] = item;
    }
    return result;
}

test('every catalog has exactly the same nonempty keys and interpolation variables', () => {
    const reference = flatten(catalogs.en);
    const placeholders = (value) => (value.match(/\{\w+\}/g) ?? []).sort();
    for (const [language, catalog] of Object.entries(catalogs)) {
        const entries = flatten(catalog);
        assert.deepEqual(
            Object.keys(entries).sort(),
            Object.keys(reference).sort(),
            language,
        );
        for (const [key, value] of Object.entries(entries)) {
            assert.equal(typeof value, 'string', `${language}.${key}`);
            assert.ok(value.trim(), `${language}.${key} is empty`);
            assert.deepEqual(
                placeholders(value),
                placeholders(reference[key]),
                `${language}.${key}`,
            );
        }
    }
});

test('Korean preferences use consistent Korean menu and bundle terminology', () => {
    const { getAppMessages } = loadSource(
        'src/Main/Functional/Localization/AppCatalog.ts',
    );
    const messages = getAppMessages('ko-KR', 'en-US');
    for (const [key, expected] of Object.entries({
        bundles: '번들',
        video: '비디오',
        developer: '개발자',
        bundleManagement: '번들 관리',
        installedBundles: '설치된 번들',
        videoShortcuts: '비디오 단축키',
        pluginProfiles: '번들 프로필',
        providerShortcuts: '사이트 동작',
        developmentMode: '번들 개발 기능',
    }))
        assert.equal(Object.values(messages).find(section => section && typeof section === 'object' && typeof section[key] === 'string')?.[key], expected, key);
    for (const [key, value] of Object.entries(messages)) {
        if (typeof value === 'string') {
            assert.doesNotMatch(
                value,
                /\b(?:Bundles?|Developer|Video|Provider|Plugin|Session|DevTools)\b/,
                key,
            );
        }
    }
    for (const provider of ['Chzzk', 'YouTube', 'AppleTv', 'Wavve']) {
        const resource = require(
            path.join(
                root,
                'packages/builtin-sites/src/Providers',
                provider,
                'locale.json',
            ),
        );
        assert.equal(
            resource['ko-KR']['settings.plugins.title'],
            '사이트 플러그인',
            provider,
        );
    }
});

test('Main resolves explicit, regional, system and unsupported locales through one catalog policy', () => {
    const { getLocaleMessages } = loadSource(
        'src/Main/Functional/Localization/Locale.ts',
    );
    const { getApplicationMessages, getAppMessages } = loadSource(
        'src/Main/Functional/Localization/AppCatalog.ts',
    );
    for (const [locale, system, language] of [
        ['en-US', 'ko-KR', 'en'],
        ['KO-kr', 'en-US', 'ko'],
        ['ja-JP', 'en-US', 'ja'],
        ['system', 'ja-JP', 'ja'],
        ['system', 'ko-KR', 'ko'],
        ['fr-FR', 'ja-JP', 'en'],
    ]) {
        const catalog = catalogs[language];
        assert.deepEqual(getLocaleMessages(locale, system), catalog);
        assert.deepEqual(getAppMessages(locale, system), catalog.app);
        const messages = getApplicationMessages(locale, system);
        for (const section of [
            'app',
            'presentation',
            'logViewer',
            'update',
            'providerActions',
        ]) {
            assert.deepEqual(
                messages[section],
                catalog[section],
                `${locale}.${section}`,
            );
        }
    }
});

test('destructive native dialogs use catalog copy, preserve literal names and keep Cancel as default', async () => {
    const dialogs = [];
    const { confirmDataClear, confirmDataReset } = loadSource(
        'src/Main/Functional/App/ApplicationData.ts',
        {
            electron: {
                app: { getLocale: () => 'ja-JP' },
                dialog: {
                    async showMessageBox(options) {
                        dialogs.push(options);
                        return { response: 0 };
                    },
                },
            },
        },
    );
    const name = 'Profile $& $` <script>';
    for (const language of ['en', 'ko', 'ja']) {
        for (const [kind, key] of [
            ['profile', 'clearProfile'],
            ['site', 'clearSite'],
        ]) {
            assert.equal(await confirmDataClear(kind, name, language), false);
            const options = dialogs.at(-1),
                copy = catalogs[language].applicationData[key];
            assert.equal(
                options.message,
                copy.message.replace('{name}', () => name),
            );
            assert.equal(options.detail, copy.detail);
            assert.deepEqual(options.buttons, [copy.cancel, copy.confirm]);
            assert.equal(options.defaultId, 0);
            assert.equal(options.cancelId, 0);
        }
        for (const [kind, key] of [
            ['cache', 'resetCache'],
            ['application', 'resetApplication'],
        ]) {
            assert.equal(await confirmDataReset(kind, language), false);
            assert.equal(
                dialogs.at(-1).message,
                catalogs[language].applicationData[key].message,
            );
        }
    }
});

test('bundle confirmation and project picker copy is selected in Main', () => {
    const electron = { app: { getLocale: () => 'ja-JP' } };
    const { getInstallCopy, getBundleActionCopy } = loadSource(
        'src/Main/Functional/Bundle/BundleRuntime.ts',
        { electron },
    );
    const { getChooseDevelopmentProjectTitle } = loadSource(
        'src/Main/Functional/Bundle/BundleDevelopment.ts',
        { electron },
    );
    for (const language of ['en', 'ko', 'ja']) {
        assert.deepEqual(
            getInstallCopy(language),
            catalogs[language].bundle.install,
        );
        assert.deepEqual(
            getBundleActionCopy(language),
            catalogs[language].bundle.action,
        );
        assert.equal(
            getChooseDevelopmentProjectTitle(language),
            catalogs[language].nativeDialogs.chooseDevelopmentProject,
        );
    }
    assert.equal(
        getChooseDevelopmentProjectTitle('system'),
        catalogs.ja.nativeDialogs.chooseDevelopmentProject,
    );
});

test('shortcut definitions carry IDs and bindings only; every title exists in the catalogs', () => {
    const definitions = [
        ...loadSource('src/Common/AppShortcuts.ts').APP_SHORTCUTS,
        ...loadSource('src/Common/ShortFormVideo.ts')
            .SHORT_FORM_VIDEO_SHORTCUTS,
    ];
    for (const definition of definitions) {
        assert.deepEqual(Object.keys(definition).sort(), ['defaultKey', 'id']);
        for (const catalog of Object.values(catalogs))
            assert.ok(catalog.app.shortcutNames[definition.id]);
    }
});

test('Renderer contains no app catalog imports or literal JSX UI copy', () => {
    const violations = [];
    function visitDirectory(directory) {
        for (const entry of fs.readdirSync(directory, {
            withFileTypes: true,
        })) {
            const file = path.join(directory, entry.name);
            if (entry.isDirectory()) {
                visitDirectory(file);
                continue;
            }
            if (!/\.tsx?$/.test(file)) continue;
            const source = ts.createSourceFile(
                file,
                fs.readFileSync(file, 'utf8'),
                ts.ScriptTarget.Latest,
                true,
            );
            function visit(node) {
                if (
                    ts.isImportDeclaration(node) &&
                    /locales\/.*\.json/.test(node.moduleSpecifier.text)
                )
                    violations.push(file);
                if (
                    ts.isJsxText(node) &&
                    /[A-Za-z]{2}|[가-힣ぁ-んァ-ヶ一-龯]/.test(node.text)
                )
                    violations.push(`${file}: ${node.text.trim()}`);
                if (
                    ts.isJsxAttribute(node) &&
                    [
                        'label',
                        'title',
                        'placeholder',
                        'aria-label',
                        'alt',
                    ].includes(node.name.text) &&
                    node.initializer &&
                    ts.isStringLiteral(node.initializer) &&
                    /[A-Za-z]{2}|[가-힣ぁ-んァ-ヶ一-龯]/.test(
                        node.initializer.text,
                    )
                )
                    violations.push(`${file}: ${node.getText()}`);
                ts.forEachChild(node, visit);
            }
            visit(source);
        }
    }
    visitDirectory(path.join(root, 'src/Renderer'));
    assert.deepEqual(violations, []);
});

test('localized source-validation failures still dispose MPV/Chromium listeners and timers', async () => {
    const timers = new Set();
    const previousWindow = global.window;
    global.window = {
        setTimeout: (callback) => {
            timers.add(callback);
            return callback;
        },
        clearTimeout: (handle) => timers.delete(handle),
    };
    class MediaTarget extends EventTarget {
        listeners = new Set();
        videoWidth = 0;
        videoHeight = 0;
        addEventListener(type, fn) {
            this.listeners.add(fn);
            super.addEventListener(type, fn);
        }
        removeEventListener(type, fn) {
            this.listeners.delete(fn);
            super.removeEventListener(type, fn);
        }
    }
    try {
        const { monitorMpvSourceValidation } = loadSource(
            'packages/builtin-sites/src/Providers/Video/Renderer/Playback/MpvSource.ts',
        );
        const { waitForChromiumVideo } = loadSource(
            'packages/builtin-sites/src/Providers/Video/Renderer/Playback/ChromiumSource.ts',
        );
        for (const catalog of Object.values(catalogs)) {
            for (const validate of [
                monitorMpvSourceValidation,
                waitForChromiumVideo,
            ]) {
                const media = new MediaTarget();
                const canceled = validate(media, loadSource('packages/builtin-sites/src/Providers/Video/Shared/Messages.ts').getVideoMessages(catalog === catalogs.ko ? 'ko-KR' : catalog === catalogs.ja ? 'ja-JP' : 'en-US').video);
                canceled.cancel();
                await assert.rejects(
                    canceled.ready,
                    (error) => error.message === loadSource('packages/builtin-sites/src/Providers/Video/Shared/Messages.ts').getVideoMessages(catalog === catalogs.ko ? 'ko-KR' : catalog === catalogs.ja ? 'ja-JP' : 'en-US').video.sourceCanceled,
                );
                assert.equal(media.listeners.size, 0);
                assert.equal(timers.size, 0);
                const timedOut = validate(media, loadSource('packages/builtin-sites/src/Providers/Video/Shared/Messages.ts').getVideoMessages(catalog === catalogs.ko ? 'ko-KR' : catalog === catalogs.ja ? 'ja-JP' : 'en-US').video);
                for (const callback of [...timers]) callback();
                await assert.rejects(
                    timedOut.ready,
                    (error) => error.message === loadSource('packages/builtin-sites/src/Providers/Video/Shared/Messages.ts').getVideoMessages(catalog === catalogs.ko ? 'ko-KR' : catalog === catalogs.ja ? 'ja-JP' : 'en-US').video.sourceTimeout,
                );
                assert.equal(media.listeners.size, 0);
                assert.equal(timers.size, 0);
            }
        }
    } finally {
        global.window = previousWindow;
    }
});


test('local Video shortcut labels and settings are declared and localized by its Provider', () => {
    const { VIDEO_SHORTCUTS } = loadSource('packages/builtin-sites/src/Providers/Video/Shared/VideoControls.ts');
    const localization = require('../../packages/builtin-sites/src/Providers/Video/locale.json');
    for (const shortcut of VIDEO_SHORTCUTS) {
        assert.equal(shortcut.target, 'renderer');
        const key = shortcut.title.slice(1, -1);
        for (const locale of ['ko-KR', 'en-US', 'ja-JP']) assert.ok(localization[locale][key]);
    }
});
