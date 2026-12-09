const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs/promises');
const path = require('node:path');
const { tmpdir } = require('node:os');
const Module = require('node:module');
const { buildSync } = require('esbuild');
const root = path.resolve(__dirname, '../..');
function load(file) {
    const filename = path.join(root, file);
    const compiled = new Module(filename, module);
    compiled.paths = module.paths;
    compiled._compile(
        buildSync({
            entryPoints: [filename],
            bundle: true,
            write: false,
            platform: 'node',
            format: 'cjs',
        }).outputFiles[0].text,
        filename,
    );
    return compiled.exports;
}
const { resolveProviderDocument } = load(
    'src/Main/Functional/ProviderView/ProviderDocument.ts',
);
const { validateProviderMessage } = load(
    'src/Main/Functional/ProviderView/ProviderMessage.ts',
);
const { validateProviderSettingDescriptors } = load(
    'src/Main/Functional/Bundle/Provider/ProviderSettingDescriptors.ts',
);
const { migrateVideoSettings } = load(
    'packages/builtin-sites/src/Providers/Video/Shared/Settings.ts',
);

test('local documents are resolved inside their own installed Provider including symlink checks', async (t) => {
    const fixture = await fs.mkdtemp(
        path.join(tmpdir(), 'kawaikara-document-'),
    );
    t.after(() => fs.rm(fixture, { recursive: true, force: true }));
    const own = path.join(fixture, 'provider');
    await fs.mkdir(path.join(own, 'Renderer'), { recursive: true });
    await fs.writeFile(path.join(own, 'Renderer/index.html'), '<p>local</p>');
    await fs.writeFile(path.join(fixture, 'outside.html'), '<p>outside</p>');
    await fs.symlink(
        path.join(fixture, 'outside.html'),
        path.join(own, 'escape.html'),
    );
    assert.equal(
        await resolveProviderDocument(own, 'Renderer/index.html'),
        await fs.realpath(path.join(own, 'Renderer/index.html')),
    );
    for (const value of [
        '../outside.html',
        'escape.html',
        '/tmp/absolute.html',
        'file:///tmp/a.html',
        'https://example.com/a.html',
        'Renderer/index.html?x',
        '..\\outside.html',
    ])
        await assert.rejects(resolveProviderDocument(own, value));
    await assert.rejects(resolveProviderDocument(undefined, 'index.html'));
});

test('Provider messages reject cyclic, executable, non-finite and excessive payloads', () => {
    validateProviderMessage({ a: [null, 1, 'text', false, undefined] });
    for (const value of [
        Infinity,
        () => {},
        { fn() {} },
        new Date(),
        Buffer.from('no'),
    ])
        assert.throws(() => validateProviderMessage(value));
    const cycle = {};
    cycle.self = cycle;
    assert.throws(() => validateProviderMessage(cycle));
    assert.throws(() => validateProviderMessage('x'.repeat(100), 20));
    let deep = {};
    for (let i = 0; i < 40; i++) deep = { deep };
    assert.throws(() => validateProviderMessage(deep));
});

test('generic Bundle forms support bounded numbers, descriptive radio choices and conditions', () => {
    const settings = [
        {
            key: 'layout',
            title: 'Layout',
            type: 'select',
            presentation: 'radio',
            defaultValue: 'inline',
            options: [
                {
                    value: 'inline',
                    label: 'Inline',
                    description: 'Description',
                },
                { value: 'overlay', label: 'Overlay' },
            ],
        },
        {
            key: 'delay',
            title: 'Delay',
            type: 'number',
            min: 0.5,
            max: 30,
            step: 0.1,
            defaultValue: 1.8,
            enabledWhen: { key: 'layout', equals: 'overlay' },
        },
    ];
    const metadata = {
        id: 'example.local',
        settings: {
            categories: [{ id: 'display', title: 'Display', settings }],
        },
    };
    assert.equal(
        validateProviderSettingDescriptors(metadata).get('delay'),
        'number',
    );
    for (const patch of [
        { min: 40 },
        { defaultValue: -1 },
        { step: 0 },
        { max: Infinity },
        { enabledWhen: { key: 'unknown', equals: true } },
    ]) {
        const invalid = structuredClone(metadata);
        Object.assign(invalid.settings.categories[0].settings[1], patch);
        assert.throws(() => validateProviderSettingDescriptors(invalid));
    }
});

test('Video imports legacy settings once and preserves namespaced user choices', () => {
    const migrated = migrateVideoSettings({
        videoControlsLayout: 'overlay',
        videoSeekSeconds: 25,
        videoOverlayHideSeconds: 4,
    });
    assert.deepEqual(migrated, {
        controlsLayout: 'overlay',
        seekSeconds: 25,
        overlayHideSeconds: 4,
    });
    assert.deepEqual(
        migrateVideoSettings({ videoSeekSeconds: 1 }, migrated),
        migrated,
    );
    assert.deepEqual(
        migrateVideoSettings(
            {},
            {
                seekSeconds: 9000,
                overlayHideSeconds: NaN,
                controlsLayout: 'invalid',
            },
        ),
        {
            controlsLayout: 'inline',
            seekSeconds: 3600,
            overlayHideSeconds: 1.8,
        },
    );
    assert.deepEqual(migrateVideoSettings({}), {
        controlsLayout: 'inline',
        seekSeconds: 10,
        overlayHideSeconds: 1.8,
    });
});

const { loadBundleModule } = load('src/Main/Functional/Bundle/BundleModules.ts');
test('Provider module imports require explicit declarations and grants and cannot escape Bundle roots', async t => {
    const directory = await fs.mkdtemp(path.join(tmpdir(), 'provider-modules-'));
    t.after(() => fs.rm(directory, { recursive: true, force: true }));
    const entry = path.join(directory, 'provider.cjs');
    await fs.writeFile(entry, "module.exports = require('node:path').basename('/tmp/video.mp4');");
    assert.throws(() => loadBundleModule(entry, directory), /not granted/);
    assert.throws(() => loadBundleModule(entry, directory, ['node:path']), /permission/);
    assert.equal(loadBundleModule(entry, directory, ['node:path'], ['node-modules']), 'video.mp4');
    await fs.writeFile(entry, "module.exports = require('electron');");
    assert.throws(() => loadBundleModule(entry, directory, ['node:path'], ['node-modules']), /not granted/);
    await fs.writeFile(entry, "module.exports = require('./native.node');");
    await fs.writeFile(path.join(directory, 'native.node'), 'not executable');
    assert.throws(() => loadBundleModule(entry, directory), /Unsupported/);
    const outside = path.join(directory, 'outside');
    await fs.mkdir(outside);
    await fs.writeFile(path.join(outside, 'escape.cjs'), 'module.exports = true');
    const inside = path.join(directory, 'inside');
    await fs.mkdir(inside);
    const insideEntry = path.join(inside, 'index.cjs');
    await fs.writeFile(insideEntry, "module.exports = require('../outside/escape.cjs');");
    assert.throws(() => loadBundleModule(insideEntry, inside), /escapes/);
    await fs.symlink(path.join(outside, 'escape.cjs'), path.join(inside, 'escape.cjs'));
    await fs.writeFile(insideEntry, "module.exports = require('./escape.cjs');");
    assert.throws(() => loadBundleModule(insideEntry, inside), /escapes/);
});

test('emitted built-in definitions resolve local documents and every settings locale reference', async () => {
    const filename = path.join(root, 'dist/main/provider-registration-fixture.cjs');
    const fixture = new Module(filename, module);
    fixture.paths = module.paths;
    fixture._compile(buildSync({ stdin: { resolveDir: root, loader: 'ts', contents: `
        export { loadBundledPackages } from './src/Main/Functional/Bundle/BundledPackages';
        export { prepareBundleRegistration } from './src/Main/Functional/Bundle/Provider/ProviderRegistration';
    ` }, bundle: true, write: false, external: ['electron'], platform: 'node', format: 'cjs' }).outputFiles[0].text, filename);
    const bundle = (await fixture.exports.loadBundledPackages(['@kawaikara/builtin-sites']))[0];
    const registration = fixture.exports.prepareBundleRegistration(bundle, { sites: new Map(), bundles: new Map(), plugins: new Map(), browserProfiles: new Map() });
    const video = registration.providers.find(item => item.metadata.id === 'kawaikara.video');
    assert.ok(video);
    const document = await resolveProviderDocument(video.resourceRoot, 'Renderer/index.html');
    assert.ok(document.endsWith('/Providers/Video/Renderer/index.html'));
    assert.ok(!document.includes('/dist/main/Providers/'));
    const settings = video.metadata.settings.categories[0];
    assert.equal(settings.title['ko-KR'], '비디오');
    assert.equal(settings.settings[0].options[0].label['en-US'], 'Below the video');
    assert.ok(!/%settings\./.test(JSON.stringify(video.metadata.settings)));
    const shortcut = video.metadata.shortcut.actions[0];
    assert.ok(typeof shortcut.title['ja-JP'] === 'string');
});
