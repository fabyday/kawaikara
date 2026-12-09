const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const Module = require('node:module');
const { buildSync } = require('esbuild');
const api = require('@kawaikara/site-api');

function loadSource(relative) {
    const filename = path.resolve(__dirname, '../..', relative);
    const loaded = new Module(filename, module);
    loaded.paths = module.paths;
    loaded.require = (id) => id === 'electron' ? {} : Module.prototype.require.call(loaded, id);
    loaded._compile(buildSync({
        entryPoints: [filename], bundle: true, write: false, platform: 'node',
        format: 'cjs', external: ['electron', '@kawaikara/site-api'],
    }).outputFiles[0].text, filename);
    return loaded.exports;
}
const { supportsProviderPlatform, validateProviderPlatforms } = loadSource(
    'src/Main/Functional/Bundle/Provider/ProviderPlatforms.ts',
);
const { loadProviderDefinition } = loadSource('src/Main/Functional/Bundle/BundleRuntime.ts');

test('omission and all allow platforms, explicit lists restrict them', () => {
    for (const target of ['darwin', 'win32', 'linux']) {
        assert.equal(supportsProviderPlatform(undefined, target), true);
        assert.equal(supportsProviderPlatform('all', target), true);
        assert.equal(supportsProviderPlatform(['darwin'], target), target === 'darwin');
    }
    for (const invalid of [[], ['Darwin'], ['win32', 'win32'], {}, 'linux']) {
        assert.throws(() => validateProviderPlatforms(invalid), TypeError);
    }
});

function inspected(platforms) {
    return {
        directoryPath: path.resolve(__dirname, '../Fixtures/missing-provider'),
        manifest: {
            schemaVersion: 1, apiVersion: 1, id: 'fixture.missing', name: 'Missing',
            version: '1.0.0', main: 'missing.cjs', platforms,
            permissions: [], descriptors: { menu: { category: 'Test' } },
        },
        plugins: [],
    };
}
test('unsupported Provider remains catalogable without loading its nonexistent entry', async () => {
    const other = process.platform === 'win32' ? 'darwin' : 'win32';
    const definition = loadProviderDefinition(inspected([other]));
    assert.ok(api.getProviderMetadata(definition.provider));
    await assert.rejects(new definition.provider({}).load(), /does not support/);
});
test('failed module load becomes a selectable failure without rejecting the whole Bundle', async () => {
    const definition = loadProviderDefinition(inspected('all'));
    assert.ok(api.getProviderMetadata(definition.provider));
    await assert.rejects(new definition.provider({}).load(), /Cannot find module|ENOENT/);
});
