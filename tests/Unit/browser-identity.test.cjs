const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const vm = require('node:vm');
const { buildSync } = require('esbuild');

function load(relative) {
    const filename = path.resolve(__dirname, relative);
    const code = buildSync({
        entryPoints: [filename],
        bundle: true,
        platform: 'node',
        format: 'cjs',
        write: false,
    }).outputFiles[0].text;
    const module = { exports: {} };
    vm.runInNewContext(code, {
        module,
        exports: module.exports,
        require,
        URL,
    });
    return module.exports;
}

const { isValidBrowserUserAgent } = load(
    '../../src/Main/Functional/Bundle/Provider/SiteRuntime.ts',
);
const { createPlatformChromeUserAgent } = load(
    '../../src/Main/Platform/Runtime.ts',
);

test('the application fallback uses the host OS and a reduced bundled Chromium version', () => {
    for (const [platform, token] of [
        ['win32', 'Windows NT 10.0; Win64; x64'],
        ['darwin', 'Macintosh; Intel Mac OS X 10_15_7'],
        ['linux', 'X11; Linux x86_64'],
    ]) {
        assert.equal(
            createPlatformChromeUserAgent('144.0.7559.236', platform),
            `Mozilla/5.0 (${token}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36`,
        );
    }
});

test('CHZZK inherits the Kawaikara platform identity throughout playback and login', () => {
    const identity =
        require('../../packages/builtin-sites/src/Providers/Chzzk/manifest.json')
            .descriptors.browserIdentity;
    assert.equal(identity, undefined);
});

test('browser identity accepts literal UAs and the chromium token as strings', () => {
    const ua =
        require('../../packages/builtin-sites/src/Providers/CoupangPlay/manifest.json')
            .descriptors.browserIdentity.userAgent;
    assert.equal(isValidBrowserUserAgent(ua), true);
    assert.equal(isValidBrowserUserAgent('chromium'), true);
    for (const invalid of [
        { win32: 'chromium' },
        undefined,
        ' ',
        'a\nb',
        'a'.repeat(1001),
    ]) {
        assert.equal(isValidBrowserUserAgent(invalid), false);
    }
});

test('Chrome Client Hints keep the default brand order and follow the UA major version', () => {
    const { createChromiumClientHints } = require('@kawaikara/site-api');
    assert.equal(
        createChromiumClientHints('Chrome/144.0.0.0'),
        '"Google Chrome";v="144", "Chromium";v="144", "Not_A Brand";v="24"',
    );
    assert.equal(
        createChromiumClientHints('Chrome/125.0.0.0'),
        '"Google Chrome";v="125", "Chromium";v="125", "Not_A Brand";v="24"',
    );
    assert.equal(createChromiumClientHints('ExampleProvider/1.0'), undefined);
});

test('manifest header overrides accept literal fields and reject malformed or repeated fields', () => {
    const { validateProviderDescriptors } = load(
        '../../src/Main/Functional/Bundle/Provider/SiteRuntime.ts',
    );
    const metadata = {
        id: 'request-header-fixture',
        menu: { category: 'Video' },
        permissions: ['network-interception'],
    };
    const validate = (fields) =>
        validateProviderDescriptors({
            ...metadata,
            browserIdentity: { requestHeaderOverrides: fields },
        });
    validate({ 'Sec-CH-UA': '"Google Chrome";v="131"', 'X-Provider': 'demo' });
    for (const invalid of [
        {},
        { 'Bad Name': 'x' },
        { X: 'a\r\nb' },
        { X: 123 },
        { X: 'a', x: 'b' },
    ]) {
        assert.throws(() => validate(invalid), /invalid browser identity/);
    }
});
