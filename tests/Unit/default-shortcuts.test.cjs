const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');
const { matchKeyboardShortcut } = require('@kawaikara/site-api');
const root = path.resolve(__dirname, '../..');
const source = buildSync({
    stdin: {
        contents: `export { APP_SHORTCUTS } from './src/Common/AppShortcuts'; export { SHORT_FORM_VIDEO_SHORTCUTS } from './src/Common/ShortFormVideo';`,
        resolveDir: root,
    },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
}).outputFiles[0].text;
const loaded = { exports: {} };
new Function('module', 'exports', source)(loaded, loaded.exports);
const { APP_SHORTCUTS, SHORT_FORM_VIDEO_SHORTCUTS } = loaded.exports;
const providers = fs
    .readdirSync(path.join(root, 'packages/builtin-sites/src/Providers'))
    .flatMap((name) => {
        const file = path.join(
            root,
            'packages/builtin-sites/src/Providers',
            name,
            'manifest.json',
        );
        if (!fs.existsSync(file)) return [];
        const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
        return manifest.descriptors?.shortcut
            ? [
                  {
                      id: manifest.id,
                      defaultKey: manifest.descriptors.shortcut.defaultKey,
                  },
              ]
            : [];
    });
for (const platform of ['darwin', 'win32', 'linux'])
    test(`${platform}: single-modifier defaults are unique and dispatch with the intended modifier`, () => {
        const claimed = new Map();
        for (const binding of [
            ...APP_SHORTCUTS,
            ...SHORT_FORM_VIDEO_SHORTCUTS,
            ...providers,
        ]) {
            const resolved = binding.defaultKey.replace(
                'CommandOrControl',
                platform === 'darwin' ? 'Command' : 'Control',
            );
            assert.ok(
                !claimed.has(resolved),
                `${binding.id} collides with ${claimed.get(resolved)}`,
            );
            claimed.set(resolved, binding.id);
            const parts = resolved.split('+');
            assert.ok(parts.length <= 2);
            const key = parts.pop();
            const input = {
                key,
                control: parts.includes('Control'),
                meta: parts.includes('Command'),
                alt: parts.includes('Alt'),
                shift: false,
            };
            assert.equal(
                matchKeyboardShortcut(input, binding.defaultKey, platform)
                    .matched,
                true,
                binding.id,
            );
        }
        assert.equal(APP_SHORTCUTS.find((b) => b.id === 'app.toggle-fullscreen').defaultKey, 'Alt+Enter');
        for (const binding of providers)
            assert.ok(binding.defaultKey.startsWith('CommandOrControl+'));
        for (const binding of SHORT_FORM_VIDEO_SHORTCUTS)
            assert.ok(binding.defaultKey.startsWith('Control+'));
        assert.equal(
            APP_SHORTCUTS.find((b) => b.id === 'app.toggle-picture-in-picture')
                .defaultKey,
            'Control+P',
        );
    });
