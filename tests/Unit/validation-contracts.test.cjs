const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const Module = require('node:module');
const { buildSync } = require('esbuild');

function load(relative) {
    const filename = path.resolve(__dirname, '../..', relative);
    const loaded = new Module(filename, module);
    loaded.paths = module.paths;
    loaded._compile(
        buildSync({
            entryPoints: [filename],
            bundle: true,
            platform: 'node',
            format: 'cjs',
            write: false,
            define: { __KAWAIKARA_BUILD_CHANNEL__: '"nightly"' },
        }).outputFiles[0].text,
        filename,
    );
    return loaded.exports;
}
const { mergeValidatedPreferences: restore } = load(
    'src/Main/Functional/App/Preferences.ts',
);
const ipc = load('src/Main/Functional/IPC/Validation.ts');
const bundle = load('src/Main/Functional/Bundle/BundleValidation.ts');
const logs = load('src/Main/Functional/Logging/LogParsing.ts');
const {
    LOG_METADATA_PREFIX,
    LOG_VIEWER_ENTRY_LIMIT,
    LOG_VIEWER_MESSAGE_MAX_LENGTH,
} = load('src/Main/Functional/Logging/LogConstants.ts');

const logLine = (scope, message) =>
    `[2026-12-02 12:00:00] [info] (${scope}) ${message}\n`;
const metadata = () => ({
    schemaVersion: 1,
    sessionId: '',
    createdAt: '',
    applicationName: '',
    version: '',
    platform: '',
    arch: '',
    channel: 'nightly',
    siteApiVersion: 1,
    runtime: { electron: '', chrome: '', node: '', v8: '' },
    sources: [],
});
const documentWith = (header, text = logLine('App', 'hello')) =>
    `${LOG_METADATA_PREFIX}${JSON.stringify(header)}\n${text}`;

test('preference restoration retains legacy coercion while IPC rejects coercible objects', () => {
    const appLocale = { toString: () => 'en-US' };
    const devToolsMode = { toString: () => 'detach' };
    const result = restore({
        appLocale,
        devToolsMode,
        enableGpuAcceleration: true,
    });
    assert.equal(result.appLocale, appLocale);
    assert.equal(result.devToolsMode, devToolsMode);
    assert.equal(result.graphicsMode, 'native');
    assert.equal(
        restore({ graphicsMode: 'software', enableGpuAcceleration: true })
            .graphicsMode,
        'software',
    );
    assert.equal(
        restore({ enableGpuAcceleration: false }).graphicsMode,
        'capture',
    );
    assert.throws(() => ipc.requireAppLocale(appLocale), {
        name: 'TypeError',
        message: 'A supported app locale is required.',
    });
    assert.equal(ipc.isDevToolsMode(devToolsMode), false);
    assert.equal(ipc.requireIdentifier(' ', 'site'), ' ');
    assert.equal(ipc.requireSearchQuery(''), '');
    assert.throws(
        () => ipc.requireIdentifier('', 'site'),
        /site id must be a valid string/,
    );
});

test('graphics IPC preserves own-property policy, getter order and explicit confirmation', () => {
    let reads = 0;
    const inherited = Object.create({
        get graphicsMode() {
            reads++;
            return 'software';
        },
    });
    assert.equal(ipc.readRequestedGraphicsMode(inherited), undefined);
    assert.equal(reads, 1);
    assert.throws(
        () => ipc.readRequestedGraphicsMode({ graphicsMode: undefined }),
        TypeError,
    );
    for (const value of [null, [], 'native', 1])
        assert.equal(ipc.readRequestedGraphicsMode(value), undefined);
    assert.equal(
        ipc.isGraphicsRestartConfirmed({ restartForGraphicsChange: 1 }),
        false,
    );
    assert.equal(
        ipc.isGraphicsRestartConfirmed(
            Object.create({ restartForGraphicsChange: true }),
        ),
        true,
    );
});

test('Provider settings preserve scalar values, first list identities and field normalization', () => {
    const value = {
        providerSettings: {
            provider: {
                yes: true,
                no: false,
                nothing: null,
                zero: 0,
                empty: '',
                inf: Infinity,
                nan: NaN,
                invalid: {},
                missing: undefined,
                list: [
                    null,
                    [],
                    { id: '' },
                    {
                        id: ' a ',
                        label: ' ',
                        description: ' x ',
                        imageUrl: 'HTTPS://image',
                    },
                    { id: 'a', label: 'duplicate' },
                    { id: 'b', imageUrl: 'http://image' },
                ],
            },
            empty: { invalid: {} },
            'bad id': { valid: 1 },
        },
    };
    assert.deepEqual(restore(value).providerSettings, {
        provider: {
            yes: true,
            no: false,
            nothing: null,
            zero: 0,
            empty: '',
            list: [
                {
                    id: 'a',
                    label: 'a',
                    description: 'x',
                    imageUrl: 'HTTPS://image',
                },
                {
                    id: 'b',
                    label: 'b',
                    description: undefined,
                    imageUrl: undefined,
                },
            ],
        },
    });
    assert.equal(value.providerSettings.provider.list[3].id, ' a ');
});

test('Provider limits apply before filtering providers/settings and after list normalization', () => {
    const providers = Object.fromEntries(
        Array.from({ length: 200 }, (_, i) => [`bad ${i}`, {}]),
    );
    providers.valid = { enabled: true };
    assert.deepEqual(
        restore({ providerSettings: providers }).providerSettings,
        {},
    );
    const settings = Object.fromEntries(
        Array.from({ length: 100 }, (_, i) => [`bad ${i}`, true]),
    );
    settings.valid = true;
    assert.deepEqual(
        restore({ providerSettings: { provider: settings } }).providerSettings,
        {},
    );
    const items = Array.from({ length: 500 }, (_, i) => ({ id: String(i) }));
    const accesses = [];
    items.push({
        get id() {
            accesses.push('id');
            return 'last';
        },
        get label() {
            accesses.push('label');
            return '';
        },
    });
    assert.equal(
        restore({ providerSettings: { provider: { list: items } } })
            .providerSettings.provider.list.length,
        500,
    );
    assert.deepEqual(accesses, ['id', 'id', 'label', 'label']);
});

test('profile validation retains ordering, original assignment values and safe own keys', () => {
    const restored = restore({
        browserProfiles: [
            null,
            { id: ' x ', name: ' ', persistent: true },
            { id: 'x', name: ' First ', persistent: false },
            { id: 'x', name: 'duplicate' },
        ],
        siteBrowserProfiles: JSON.parse(
            '{"__proto__":"isolated"," site ":"user:","invalid":"user"," ":"isolated"}',
        ),
        pluginLocales: JSON.parse(
            '{"__proto__":"en-US","custom":"zh-Hant","bad":"not_a_locale"}',
        ),
    });
    assert.deepEqual(restored.browserProfiles, [
        { id: 'x', name: 'First', persistent: false },
    ]);
    assert.deepEqual(Object.keys(restored.siteBrowserProfiles), [
        '__proto__',
        ' site ',
    ]);
    assert.equal(restored.siteBrowserProfiles[' site '], 'user:');
    assert.equal(
        Object.getPrototypeOf(restored.siteBrowserProfiles),
        Object.prototype,
    );
    assert.equal(Object.hasOwn(restored.pluginLocales, '__proto__'), true);
    assert.equal(restored.pluginLocales.custom, 'zh-Hant');
    assert.equal(restored.pluginLocales.bad, undefined);
});

test('locale resource validation keeps exact failure priority, trimming and frozen dictionaries', () => {
    assert.throws(() => bundle.validateProviderLocaleResource({}), {
        message: 'Provider locale resource must contain 1 to 40 locales.',
    });
    assert.throws(() => bundle.validateProviderLocaleResource({ ' ': null }), {
        message: 'Provider locale resource has invalid locale  .',
    });
    assert.throws(
        () =>
            bundle.validateProviderLocaleResource({
                en: { 'bad key': 2, good: '' },
            }),
        { message: 'Provider locale en has invalid message key bad key.' },
    );
    assert.throws(
        () => bundle.validateProviderLocaleResource({ en: { good: 2 } }),
        { message: 'Provider locale message en.good must be a string.' },
    );
    const value = JSON.parse(
        '{"__proto__":{"hello":" Hi "},"en":{"greeting":" Hello "}}',
    );
    const result = bundle.validateProviderLocaleResource(value);
    assert.deepEqual(Object.keys(result), ['__proto__', 'en']);
    assert.equal(result.en.greeting, 'Hello');
    assert.equal(value.en.greeting, ' Hello ');
    assert.equal(Object.isFrozen(result), true);
    assert.equal(Object.isFrozen(result.en), true);
    assert.equal(Object.getPrototypeOf(result), Object.prototype);
});

test('relative resource paths retain platform-independent traversal rejection', () => {
    for (const value of [
        '/root',
        'C:relative',
        'C:/root',
        'a\\b',
        '../a',
        'a/./b',
        'a//b',
        'a/',
    ]) {
        assert.throws(() => bundle.requireSafeRelativePath(value, 'resource'), {
            message: 'resource must be a safe relative path.',
        });
    }
    assert.equal(
        bundle.requireSafeRelativePath(' locale/en.json ', 'resource'),
        'locale/en.json',
    );
    assert.equal(
        bundle.requireSafeRelativePath('a/.../b', 'resource'),
        'a/.../b',
    );
});

test('log source resolution chooses the longest scope with stable ties and delimiter boundaries', () => {
    const header = metadata();
    header.sources = [
        { id: 'base', scope: 'App', label: 'Base' },
        { id: 'specific', scope: 'App:Player', label: 'Player' },
        { id: 'tie', scope: 'App:Player', label: 'Other' },
    ];
    const result = logs.parseLogEntries(
        documentWith(
            header,
            logLine('App:Player/run', 'one') + logLine('App:Playerish', 'two'),
        ),
    );
    assert.deepEqual(
        result.entries.map(({ source, location }) => ({ source, location })),
        [
            { source: 'specific', location: 'Player.run' },
            { source: 'base', location: 'Base.Playerish' },
        ],
    );
    assert.deepEqual(result.metadata.sources, header.sources);
});

test('metadata accepts existing empty-string bounds and rejects each malformed field', () => {
    const valid = metadata();
    assert.equal(
        logs.parseLogEntries(documentWith(valid)).invalidMetadata,
        false,
    );
    for (const field of [
        'sessionId',
        'createdAt',
        'applicationName',
        'version',
        'platform',
        'arch',
    ]) {
        for (const value of [null, 1, 'x'.repeat(513)]) {
            assert.equal(
                logs.parseLogEntries(documentWith({ ...valid, [field]: value }))
                    .invalidMetadata,
                true,
                field,
            );
        }
    }
    for (const patch of [
        { schemaVersion: 2 },
        { channel: 'custom' },
        { siteApiVersion: null },
        { deviceId: null },
        { runtime: {} },
        { sources: [{ id: '', scope: 'App', label: 'app' }] },
        { sources: Array(101).fill({ id: 'a', scope: 'App', label: 'app' }) },
    ]) {
        assert.equal(
            logs.parseLogEntries(documentWith({ ...valid, ...patch }))
                .invalidMetadata,
            true,
        );
    }
    assert.equal(
        logs.parseLogEntries(
            `${LOG_METADATA_PREFIX}{broken\n${logLine('App', 'one')}`,
        ).invalidMetadata,
        true,
    );
});

test('log retention preserves prefixes at the limit and complete multiline entries beyond it', () => {
    const entries = Array.from(
        { length: LOG_VIEWER_ENTRY_LIMIT },
        (_, i) => logLine('App', String(i)) + 'continued\n',
    ).join('');
    const exact = logs.parseLogEntries('unstructured\n' + entries);
    assert.equal(exact.truncated, false);
    assert.equal(exact.entries[0].message, 'unstructured');
    const over = logs.parseLogEntries(logLine('App', 'old') + entries);
    assert.equal(over.truncated, true);
    assert.equal(over.entries.length, LOG_VIEWER_ENTRY_LIMIT);
    assert.equal(over.entries[0].message, '0\ncontinued');
    const capped = logs.parseLogEntries(
        logLine('App', 'x'.repeat(LOG_VIEWER_MESSAGE_MAX_LENGTH)) + 'tail\n',
    );
    assert.equal(
        capped.entries[0].message.length,
        LOG_VIEWER_MESSAGE_MAX_LENGTH,
    );
});
