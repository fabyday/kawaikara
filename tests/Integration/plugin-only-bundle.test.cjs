const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtemp, mkdir, writeFile, rm } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const { buildSync } = require('esbuild');
const api = require('@kawaikara/site-api');

function loadSource(relative) {
    const filename = path.resolve(__dirname, '../..', relative);
    const loaded = new Module(filename, module);
    loaded.paths = module.paths;
    loaded.require = (id) =>
        id === 'electron'
            ? { app: { getLocale: () => 'en-US' } }
            : Module.prototype.require.call(loaded, id);
    loaded._compile(
        buildSync({
            entryPoints: [filename],
            bundle: true,
            write: false,
            platform: 'node',
            format: 'cjs',
            external: ['electron', '@kawaikara/site-api'],
            define: {
                __KAWAIKARA_BUILD_CHANNEL__: '"nightly"',
                __KAWAIKARA_DISTRIBUTION_BUILD__: 'false',
                __KAWAIKARA_DISCORD_APP_ID__: '""',
                __KAWAIKARA_UPDATE_TEST_PROFILE__: 'null',
            },
        }).outputFiles[0].text,
        filename,
    );
    return loaded.exports;
}
const { ProviderManager } = loadSource('src/Main/Manager/ProviderManager.ts');
const { BundleHost } = loadSource('src/Main/API/BundleHost.ts');
const {
    validateBundleManifest,
    inspectBundle,
    loadBundleDefinition,
    ensureSiteApiBridge,
} = loadSource('src/Main/Functional/Bundle/BundleRuntime.ts');

const header = { schemaVersion: 1, version: '1.0.0', apiVersion: 1 };
function pluginBundle({
    permissions = ['script-injection'],
    targets = ['fixture.site'],
    version = '1.0.0',
    activate = () => {},
} = {}) {
    const Plugin = api.plugin({
        id: 'fixture.badge',
        activation: {
            type: 'boolean',
            key: 'badge.enabled',
            title: 'Badge',
            defaultValue: true,
            reloadOnChange: false,
        },
    })(
        class extends api.AbstractPlugin {
            activate() {
                activate(this.context);
            }
        },
    );
    return api.defineBundle({
        id: 'fixture.tools',
        apiVersion: 1,
        version,
        permissions,
        providers: [],
        plugins: [
            api.definePlugin({
                manifest: {
                    ...header,
                    id: 'fixture.badge',
                    name: 'Badge',
                    main: 'Plugin.js',
                    providerIds: targets,
                },
                plugin: Plugin,
            }),
        ],
    });
}
function siteBundle(permissions = ['script-injection']) {
    const Provider = api.provider()(
        class extends api.AbstractProvider {
            async load() {}
        },
    );
    return api.defineBundle({
        id: 'fixture.sites',
        version: '1.0.0',
        apiVersion: 1,
        permissions,
        providers: ['fixture.site', 'fixture.other'].map((id) =>
            api.defineProvider({
                manifest: {
                    ...header,
                    id,
                    name: id,
                    main: 'Provider.js',
                    permissions,
                    descriptors: { menu: { category: 'Fixture' } },
                },
                provider: Provider,
            }),
        ),
    });
}
function fixture() {
    const injections = new Set(),
        captured = [],
        errors = [];
    const preferences = {
        appLocale: 'en-US',
        siteBrowserProfiles: {},
        browserProfiles: [],
        providerSettings: {},
    };
    const manager = new ProviderManager(
        async () => ({
            logger: {
                debug() {},
                info() {},
                warn() {},
                error: (...values) => errors.push(values),
            },
            actions: { createUrl: (id) => `kawaikara:action/${id}` },
            viewer: { async loadURL() {}, async loadInternalView() {} },
            externalBrowser: { async login() {}, async close() {} },
            async openExternal() {},
            page: {
                register: (injection) => {
                    injections.add(injection.id);
                    return { dispose: () => injections.delete(injection.id) };
                },
                on: () => ({ dispose() {} }),
                async refresh() {},
                async execute() {},
                async executeInAllFrames() {
                    return [];
                },
                sendKeyPress() {},
                dispose() {
                    injections.clear();
                },
            },
        }),
        () => preferences,
        () => '',
    );
    const activate = (context) => {
        captured.push(context);
        if (context.page)
            context.lifetime.track(
                context.page.register({ id: 'badge', source: 'void 0' }),
            );
    };
    return {
        manager,
        host: new BundleHost(manager),
        injections,
        captured,
        errors,
        preferences,
        activate,
    };
}

test('Plugin-only definitions and manifests are accepted; empty Bundles and unsafe paths remain rejected', () => {
    const bundle = pluginBundle();
    assert.equal(api.isBundleDefinition(bundle), true);
    assert.deepEqual(bundle.providers, []);
    assert.ok(Object.isFrozen(bundle.providers));
    assert.throws(
        () => api.defineBundle({ ...bundle, plugins: [] }),
        /Provider or Plugin/,
    );
    assert.equal(api.isBundleDefinition({ ...bundle, plugins: [] }), false);
    const manifest = {
        ...header,
        id: 'fixture.tools',
        name: 'Tools',
        permissions: [],
        plugins: ['Plugins/Badge'],
    };
    assert.deepEqual(validateBundleManifest(manifest).providers, []);
    assert.throws(
        () => validateBundleManifest({ ...manifest, plugins: [] }),
        /Provider or Plugin/,
    );
    assert.throws(
        () => validateBundleManifest({ ...manifest, plugins: ['../escape'] }),
        /path/i,
    );
    assert.throws(
        () =>
            validateBundleManifest({
                ...manifest,
                plugins: ['Plugins/Badge', 'Plugins/Badge'],
            }),
        /duplicate/,
    );
});

for (const pluginFirst of [true, false]) {
    test(`cross-Bundle targets resolve regardless of installation order (Plugin first: ${pluginFirst})`, async () => {
        const f = fixture();
        try {
            for (const bundle of pluginFirst
                ? [pluginBundle(f), siteBundle()]
                : [siteBundle(), pluginBundle(f)])
                f.host.install(bundle);
            assert.equal(
                f.manager.listBundles().find((b) => b.id === 'fixture.tools')
                    .providers.length,
                0,
            );
            await f.manager.load('fixture.other');
            assert.equal(f.captured.length, 0);
            await f.manager.load('fixture.site');
            assert.equal(f.captured.length, 1);
            assert.deepEqual([...f.injections], ['fixture.badge:badge']);
            f.preferences.providerSettings['fixture.site'] = {
                'badge.enabled': false,
            };
            await f.manager.applyCurrentProviderSettings();
            assert.equal(f.injections.size, 0);
            assert.ok(f.captured[0].lifetime.signal.aborted);
            f.preferences.providerSettings['fixture.site'] = {
                'badge.enabled': true,
            };
            await f.manager.applyCurrentProviderSettings();
            assert.equal(f.injections.size, 1);
            const removed = await f.host.uninstall('fixture.tools');
            assert.equal(removed.activeSiteId, 'fixture.site');
            assert.ok(f.manager.has('fixture.site'));
            assert.equal(f.injections.size, 0);
            assert.equal(
                f.manager.listBundles().find((b) => b.id === 'fixture.sites')
                    .providers[0].settings.length,
                0,
            );
            assert.deepEqual(f.errors, []);
        } finally {
            await f.manager.dispose();
        }
    });
}

test('Plugin authority requires both the Plugin Bundle and target Provider permission', async () => {
    for (const [bundlePermissions, providerPermissions] of [
        [[], ['script-injection']],
        [['script-injection'], []],
    ]) {
        const f = fixture();
        try {
            f.host.install(siteBundle(providerPermissions));
            f.host.install(
                pluginBundle({ ...f, permissions: bundlePermissions }),
            );
            await f.manager.load('fixture.site');
            assert.equal(f.captured[0].page, undefined);
            assert.equal(f.captured[0].provider.page, undefined);
            await assert.rejects(
                f.captured[0].provider.viewer.loadURL('https://example.com'),
                /navigation/,
            );
            assert.equal(f.injections.size, 0);
            assert.deepEqual(f.errors, []);
        } finally {
            await f.manager.dispose();
        }
    }
});

test('replacement cleans up the old Plugin and restores the foreign Provider; global targets also match', async () => {
    const f = fixture();
    try {
        f.host.install(siteBundle());
        f.host.install(pluginBundle({ ...f, targets: [] }));
        await f.manager.load('fixture.other');
        const original = f.captured[0];
        await f.host.replace(
            pluginBundle({ ...f, targets: [], version: '1.0.1' }),
        );
        assert.ok(original.lifetime.signal.aborted);
        assert.equal(f.captured.length, 2);
        assert.equal(f.injections.size, 1);
        assert.deepEqual(f.errors, []);
    } finally {
        await f.manager.dispose();
    }
});

test('filesystem inspection and module loading preserve a Plugin-only archive layout', async () => {
    const root = await mkdtemp(
        path.join(os.tmpdir(), 'kawaikara-plugin-only-'),
    );
    try {
        await mkdir(path.join(root, 'Plugins/Badge'), { recursive: true });
        await writeFile(
            path.join(root, 'Plugins/Badge/manifest.json'),
            JSON.stringify({
                ...header,
                id: 'fixture.badge',
                name: 'Badge',
                main: 'Plugin.js',
                providerIds: ['fixture.site'],
            }),
        );
        await writeFile(
            path.join(root, 'Plugins/Badge/Plugin.js'),
            `const {plugin, AbstractPlugin} = require('@kawaikara/site-api'); module.exports = plugin({id:'fixture.badge'})(class extends AbstractPlugin { activate() {} });`,
        );
        const manifest = validateBundleManifest({
            ...header,
            id: 'fixture.tools',
            name: 'Tools',
            permissions: [],
            providers: [],
            plugins: ['Plugins/Badge'],
        });
        const inspected = await inspectBundle(root, manifest);
        await ensureSiteApiBridge(root);
        const loaded = loadBundleDefinition(inspected);
        assert.deepEqual(loaded.providers, []);
        assert.equal(loaded.plugins[0].manifest.id, 'fixture.badge');
        assert.equal(api.isBundleDefinition(loaded), true);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
