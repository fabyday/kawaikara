const assert = require('node:assert/strict');
const { test } = require('node:test');
const { matchKeyboardShortcut: match, ShortcutKey: Key, ShortcutModifier: Mod } = require('@kawaikara/site-api');
const input = overrides => ({ key: 'k', code: 'KeyK', control: false, meta: false, alt: false, shift: false, ...overrides });
test('SDK shortcuts resolve primary modifiers across platforms and physical keyboard layouts', () => {
    assert.equal(match(input({ key: 'ㅏ', meta: true }), 'CommandOrControl+K', 'darwin').matched, true);
    assert.equal(match(input({ control: true }), 'CmdOrCtrl+K', 'win32').matched, true);
    assert.equal(match(input({ control: true }), 'CmdOrCtrl+K', 'linux').matched, true);
    assert.equal(match(input({ control: true }), 'CmdOrCtrl+K', 'darwin').matched, false);
    assert.equal(match(input({ code: 'Comma', key: 'Unidentified' }), Key.Comma, 'darwin').matched, true);
    assert.equal(match(input({ code: 'Period', key: '>' }), Key.Period, 'darwin').matched, true);
    assert.equal(match(input({ key: ' ', code: 'Space' }), Key.Space, 'darwin').matched, true);
});
test('SDK reports only additional modifiers and rejects disabled or malformed shortcuts', () => {
    const arrow = input({ key: 'ArrowLeft', code: 'ArrowLeft', control: true, alt: true });
    assert.deepEqual(match(arrow, Key.Left, 'darwin', [Mod.Control, Mod.Alt]), { matched: true, extraModifiers: [Mod.Control, Mod.Alt] });
    assert.deepEqual(match(arrow, 'Control+Left', 'darwin', [Mod.Control, Mod.Alt]), { matched: true, extraModifiers: [Mod.Alt] });
    assert.equal(match({ ...arrow, shift: true }, Key.Left, 'darwin', [Mod.Control, Mod.Alt]).matched, false);
    assert.equal(match(arrow, Key.Left, 'darwin').matched, false);
    for (const accelerator of ['', 'Hyper+K', 'Control+']) assert.equal(match(input(), accelerator, 'darwin').matched, false);
});
