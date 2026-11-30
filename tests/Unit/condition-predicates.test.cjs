const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { buildSync } = require('esbuild');

function load(name) {
    const code = buildSync({
        entryPoints: [path.resolve(__dirname, '../../src/Common', name)],
        bundle: true, platform: 'node', format: 'cjs', write: false,
    }).outputFiles[0].text;
    const loaded = { exports: {} };
    new Function('require', 'module', 'exports', code)(require, loaded, loaded.exports);
    return loaded.exports;
}
const validation = load('Validation.ts');
const keyboard = load('KeyboardInput.ts');
const { isPointerOutsideBounds } = load('PointerInput.ts');
const { isCredentialFreeLoopbackHttpUrl } = load('UrlValidation.ts');

test('scalar validation preserves coercion, blank text, length and object boundaries', () => {
    for (const value of [NaN, Infinity, -Infinity, null, undefined, '1', true, {}]) {
        assert.equal(validation.isFiniteNumber(value), false);
    }
    for (const value of [0, -1, 0.5, Number.MAX_VALUE]) assert.equal(validation.isFiniteNumber(value), true);
    assert.equal(validation.isBoundedString('', 0), true);
    assert.equal(validation.isBoundedString(' ', 1), true);
    assert.equal(validation.isNonBlankString(' ', 1), false);
    assert.equal(validation.isNonBlankString(' x ', 3), true);
    assert.equal(validation.isNonBlankString(' x ', 2), false);
    for (const value of [null, undefined, [], 'object']) assert.equal(validation.isRecord(value), false);
    assert.equal(validation.isRecord(Object.create(null)), true);
});

test('DOM and native keyboard modifier rules agree for every combination', () => {
    for (let mask = 0; mask < 16; mask++) {
        const [control, meta, alt, shift] = [1, 2, 4, 8].map(bit => Boolean(mask & bit));
        assert.equal(keyboard.hasKeyboardModifiers({ ctrlKey: control, metaKey: meta, altKey: alt, shiftKey: shift }), mask !== 0);
        assert.equal(keyboard.hasNativeKeyboardModifiers({ control, meta, alt, shift }), mask !== 0);
    }
});

test('dialog edges remain inside while every outside direction dismisses', () => {
    const bounds = { left: 10, right: 20, top: 30, bottom: 40 };
    for (const [clientX, clientY] of [[10, 30], [20, 40], [15, 35]]) {
        assert.equal(isPointerOutsideBounds({ clientX, clientY }, bounds), false);
    }
    for (const [clientX, clientY] of [[9, 35], [21, 35], [15, 29], [15, 41]]) {
        assert.equal(isPointerOutsideBounds({ clientX, clientY }, bounds), true);
    }
});

test('loopback transport rejects credentials and other hosts without imposing path policies', () => {
    for (const url of ['http://127.0.0.1/', 'http://127.0.0.1:8765/manifest.json?x=1#fragment']) {
        assert.equal(isCredentialFreeLoopbackHttpUrl(new URL(url)), true);
    }
    for (const url of ['https://127.0.0.1/', 'http://localhost/', 'http://[::1]/', 'http://example.com/', 'http://user:password@127.0.0.1/']) {
        assert.equal(isCredentialFreeLoopbackHttpUrl(new URL(url)), false);
    }
});

const textRules = load('TextValidation.ts');
test('identifiers keep namespace and length policies separate', () => {
    assert.equal(textRules.isBundleIdentifier('bundle.name'), true);
    assert.equal(textRules.isBundleIdentifier('bundle:name'), false);
    assert.equal(textRules.isProviderIdentifier('provider:action'), true);
    assert.equal(textRules.isProviderIdentifier('a'.repeat(160)), true);
    assert.equal(textRules.isProviderIdentifier('a'.repeat(161)), false);
    assert.equal(textRules.isInjectionIdentifier('a'.repeat(512)), true);
    assert.equal(textRules.isInjectionIdentifier('a'.repeat(513)), false);
    assert.equal(textRules.isProviderIdentifier('../provider'), false);
});

test('connection and distribution identities preserve their distinct wire formats', () => {
    assert.equal(textRules.isLowercaseHex256('a'.repeat(64)), true);
    assert.equal(textRules.isLowercaseHex256('A'.repeat(64)), false);
    assert.equal(textRules.isLowercaseHex256('a'.repeat(63)), false);
    assert.equal(textRules.isConnectionInstanceId('12345678-1234-1234-1234-123456789abc'), true);
    assert.equal(textRules.isConnectionInstanceId('not-an-instance'), false);
    assert.equal(textRules.isDistributionAppId('day.faby.kawai-downloader'), true);
    assert.equal(textRules.isDistributionAppId('Day.Faby.App'), false);
});

test('URL and path recognition does not silently become destination validation', () => {
    assert.equal(textRules.hasHttpsScheme('HTTPS://example.com'), true);
    assert.equal(textRules.hasHttpsScheme('http://example.com'), false);
    assert.equal(textRules.hasUrlScheme('custom:payload'), true);
    assert.equal(textRules.hasUrlScheme('example.com'), false);
    assert.equal(textRules.hasWindowsDrivePrefix('C:relative'), true);
    assert.equal(textRules.isWindowsDriveAbsolutePath('C:relative'), false);
    assert.equal(textRules.isWindowsDriveAbsolutePath('C:\\data'), true);
    assert.equal(textRules.isLiteralFileExtension('.mp4'), true);
    assert.equal(textRules.isLiteralFileExtension('.MP4'), false);
    assert.equal(textRules.containsLineBreak('safe\r\nInjected: value'), true);
    assert.equal(textRules.containsLineBreak('safe'), false);
});
