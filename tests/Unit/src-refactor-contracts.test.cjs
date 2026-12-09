const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadSourceModule } = require('../Helpers/SourceModule.cjs');

const { validateProviderDescriptors } = loadSourceModule(
    'src/Main/Functional/Bundle/Provider/SiteRuntime.ts',
);
const { rasterDimensions } = loadSourceModule(
    'src/Main/Functional/ExternalApps/Distribution/RasterBounds.ts',
);
const { browserClientExtension } = loadSourceModule(
    'src/Main/Functional/ExternalApps/WebExtensionSession.ts',
);
const presentation = loadSourceModule(
    'packages/builtin-sites/src/Providers/Video/Renderer/Presentation.ts',
);
const metadata = (extra = {}) => ({
    id: 'fixture',
    title: 'Fixture',
    menu: { category: 'fixture' },
    ...extra,
});

// Several invalid domains must still fail in the established order, before later validation runs.
test('Provider validation retains error precedence across declaration domains', () => {
    assert.throws(
        () =>
            validateProviderDescriptors(
                metadata({
                    externalApps: ['duplicate', 'duplicate'],
                    menu: null,
                }),
            ),
        /Invalid Provider external app declarations/,
    );
    assert.throws(
        () =>
            validateProviderDescriptors(
                metadata({ menu: null, address: { hosts: [] } }),
            ),
        /invalid menu metadata/,
    );
    assert.throws(
        () =>
            validateProviderDescriptors(
                metadata({
                    address: { hosts: [] },
                    browserIdentity: { userAgent: 'Example' },
                }),
            ),
        /invalid address hosts/,
    );
    assert.throws(
        () =>
            validateProviderDescriptors(
                metadata({
                    browserIdentity: { userAgent: 'Example' },
                    settings: { categories: null },
                }),
            ),
        /browserIdentity requires network-interception/,
    );
});

test('setting declarations are validated before short-form references and action shortcuts', () => {
    const settings = {
        categories: [
            {
                id: 'group',
                title: 'Group',
                settings: [
                    {
                        key: 'enabled',
                        type: 'boolean',
                        title: 'Enabled',
                        defaultValue: true,
                    },
                    {
                        key: 'enabled',
                        type: 'select',
                        title: '',
                        defaultValue: 'missing',
                        options: [],
                    },
                ],
            },
        ],
    };
    assert.throws(
        () =>
            validateProviderDescriptors(
                metadata({ settings, shortFormVideo: { autoAdvance: null } }),
            ),
        /repeats setting key enabled/,
    );
    settings.categories[0].settings.pop();
    assert.doesNotThrow(() =>
        validateProviderDescriptors(
            metadata({
                settings,
                shortFormVideo: {
                    autoAdvance: { settingKey: 'enabled', defaultValue: true },
                },
            }),
        ),
    );
    assert.throws(
        () =>
            validateProviderDescriptors(
                metadata({
                    settings,
                    shortFormVideo: { publisherBan: { settingKey: 'enabled' } },
                    shortcut: { actions: [null] },
                }),
            ),
        /requires item-list setting enabled/,
    );
});

test('native raster preflight rejects truncated dimensions before decoding', () => {
    const png = Buffer.alloc(24);
    Buffer.from('89504e470d0a1a0a', 'hex').copy(png);
    png.write('IHDR', 12);
    png.writeUInt32BE(2048, 16);
    png.writeUInt32BE(1024, 20);
    assert.deepEqual(rasterDimensions(png), [2048, 1024]);
    for (let length = 0; length < png.length; length++) {
        assert.throws(
            () => rasterDimensions(png.subarray(0, length)),
            /Supported raster icon header required/,
        );
    }
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 7, 8, 0, 100, 0, 200]);
    assert.deepEqual(rasterDimensions(jpeg), [200, 100]);
    jpeg.writeUInt16BE(8, 4);
    assert.throws(
        () => rasterDimensions(jpeg),
        /Supported raster icon header required/,
    );
});

test('extension presentation separates connection mode from the installed build identity', () => {
    const value = browserClientExtension(
        {
            development: true,
            buildDevelopment: false,
            name: 'x'.repeat(200),
            version: 'v'.repeat(80),
            icon: 'https://example.com/icon.png',
        },
        'moz-extension:profile',
    );
    assert.equal(value.connectionMode, 'development');
    assert.equal(value.development, false);
    assert.equal(value.browser, 'Firefox');
    assert.equal(value.name.length, 160);
    assert.equal(value.version.length, 64);
    assert.equal(value.icon, undefined);
    assert.equal(
        browserClientExtension(null, 'chrome-extension:profile').version,
        'unknown',
    );
});

test('timeline presentation retains live-edge priority and finite-range clamping', () => {
    const range = { start: 40, end: 80 };
    assert.equal(presentation.getTimelineProgress(range, 50, true, true), 100);
    assert.equal(presentation.getTimelinePosition(range, 50, true, true), 80);
    assert.equal(presentation.getTimelineProgress(range, 50, false, false), 25);
    assert.equal(presentation.getTimelinePosition(range, -1, false, false), 40);
    assert.equal(
        presentation.getTimelineProgress(undefined, 0, true, false),
        100,
    );
    assert.equal(
        presentation.getTimelinePosition(undefined, 0, true, false),
        1,
    );
    assert.equal(
        presentation.getTimelineProgress(undefined, 0, false, false),
        0,
    );
});

test('rendering compatibility warnings take precedence over backend fallbacks', () => {
    const labels = new Proxy({}, { get: (_, key) => key });
    const state = {
        backend: 'chromium',
        electronGpuAccelerationEnabled: false,
        hardwareAccelerationDisabled: true,
        fallbackReason: 'intel-mac',
    };
    assert.equal(
        presentation.getVideoBackendWarning(state, labels),
        'captureCompatibleRenderingWarning',
    );
    state.electronGpuAccelerationEnabled = true;
    assert.equal(
        presentation.getVideoBackendWarning(state, labels),
        'softwareRenderingWarning',
    );
    state.hardwareAccelerationDisabled = false;
    assert.equal(
        presentation.getVideoBackendWarning(state, labels),
        'intelMacFallback',
    );
    state.backend = 'libmpv';
    assert.equal(presentation.getVideoBackendWarning(state, labels), undefined);
});
