const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { buildSync } = require('esbuild');

const code = buildSync({
    entryPoints: [path.resolve(__dirname, '../../packages/site-api/src/WebExtension.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
}).outputFiles[0].text;
const loaded = { exports: {} };
new Function('require', 'module', 'exports', code)(require, loaded, loaded.exports);
const { validateWebExtensionDescriptor } = loaded.exports;

function descriptor(contexts) {
    return {
        version: 2,
        actions: ['open'],
        actionDefinitions: { open: { title: 'Open', handler: 'open' } },
        contextMenus: [{ id: 'open-menu', action: 'open', title: 'Open', contexts }],
    };
}

test('browser menus accept supported contexts and keep link actions separate', () => {
    for (const contexts of [
        ['page'], ['video'], ['link'], ['selection'], ['image'], ['audio'],
        ['page', 'video', 'selection', 'image', 'audio'],
    ]) {
        assert.doesNotThrow(() => validateWebExtensionDescriptor(descriptor(contexts)));
    }
});

test('browser menus reject malformed, duplicate, unsupported, and mixed link contexts', () => {
    for (const contexts of [
        undefined, null, 'page', {}, [], ['page', 'page'], ['link', 'link'],
        ['unknown'], ['PAGE'], [null], [1], ['page', 'unknown'],
        ['link', 'page'], ['video', 'link'],
    ]) {
        assert.throws(
            () => validateWebExtensionDescriptor(descriptor(contexts)),
            { message: 'Invalid browser contexts.' },
            JSON.stringify(contexts),
        );
    }
});

test('DOM menu items do not require browser contexts', () => {
    const value = descriptor(undefined);
    delete value.contextMenus;
    value.domActions = [{
        id: 'video-menu', event: 'contextmenu', layout: 'menu-item',
        trigger: 'video', target: '.menu', itemClass: 'kawai-item',
        items: [{ id: 'open-menu', action: 'open', title: 'Open' }],
    }];
    assert.doesNotThrow(() => validateWebExtensionDescriptor(value));
});

const { validateWebExtensionProviders } = loaded.exports;
test('Provider icon validation keeps supported sources and size limits', () => {
    const provider = { ...descriptor(['page']), id: 'example.video', title: 'Example', domains: ['example.com'] };
    for (const icon of [undefined, 'https://example.com/icon.png', 'HTTPS://example.com/icon.png', 'data:image/png;base64,AA==', 'data:image/svg+xml,<svg/>']) {
        assert.doesNotThrow(() => validateWebExtensionProviders([{ ...provider, icon }]));
    }
    for (const icon of [null, 1, '', 'http://example.com/icon.png', 'javascript:alert(1)', 'data:text/html,<b>Hi</b>', 'data:image/unsupported,body', 'https://' + 'x'.repeat(262144)]) {
        assert.throws(() => validateWebExtensionProviders([{ ...provider, icon }]), { message: 'Invalid Provider icon.' });
    }
});
