const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { test } = require('node:test');
const { setImmediate: nextTurn } = require('node:timers/promises');
const { loadSourceModule } = require('../Helpers/SourceModule.cjs');
const { bindPictureInPictureContentFocus } = loadSourceModule(
    'src/Main/Functional/Window/PictureInPicture/PictureInPictureFocus.ts',
);

function fixture() {
    const window = new EventEmitter();
    const host = new EventEmitter();
    const contents = new EventEmitter();
    const state = { focused: true, visible: true, current: true, destroyed: false, contentDestroyed: false, repairs: 0 };
    window.webContents = host;
    window.contentView = { children: [{ webContents: contents }] };
    window.isDestroyed = () => state.destroyed;
    window.isVisible = () => state.visible;
    window.isFocused = () => state.focused;
    window.focus = window.show = () => assert.fail('PiP must not activate itself');
    contents.isDestroyed = () => state.contentDestroyed;
    contents.focus = () => state.repairs++;
    const dispose = bindPictureInPictureContentFocus(window, contents, () => state.current);
    return { window, host, contents, state, dispose };
}

test('active retained content receives focus after attachment and subsequent host activation', async () => {
    const { window, host, contents, state, dispose } = fixture();
    await nextTurn();
    assert.equal(state.repairs, 1);
    window.emit('focus');
    host.emit('focus');
    contents.emit('blur');
    assert.equal(state.repairs, 1, 'repair waits for native focus routing to settle');
    await nextTurn();
    assert.equal(state.repairs, 2, 'one repair for the activation event burst');
    contents.emit('dom-ready');
    await nextTurn();
    assert.equal(state.repairs, 3);
    dispose();
});

for (const reason of ['inactive', 'hidden', 'closed', 'content destroyed', 'session ended', 'view transferred']) {
    test(`queued focus repair respects ${reason}`, async () => {
        const { window, state, dispose } = fixture();
        if (reason === 'inactive') state.focused = false;
        if (reason === 'hidden') state.visible = false;
        if (reason === 'closed') state.destroyed = true;
        if (reason === 'content destroyed') state.contentDestroyed = true;
        if (reason === 'session ended') state.current = false;
        if (reason === 'view transferred') window.contentView.children = [];
        await nextTurn();
        assert.equal(state.repairs, 0);
        dispose();
    });
}

test('blur cancels queued repair and a later activation can repair again', async () => {
    const { window, state, dispose } = fixture();
    window.emit('blur');
    await nextTurn();
    assert.equal(state.repairs, 0);
    window.emit('focus');
    await nextTurn();
    assert.equal(state.repairs, 1);
    dispose();
});

for (const end of ['dispose', 'closed', 'destroyed']) {
    test(`${end} cancels work and removes only this session's listeners`, async () => {
        const { window, host, contents, state, dispose } = fixture();
        const unrelated = () => {};
        window.on('focus', unrelated);
        if (end === 'dispose') dispose();
        if (end === 'closed') {
            state.destroyed = true;
            Object.defineProperty(window, 'webContents', { get() { throw new Error('Object has been destroyed'); } });
            window.emit('closed');
        }
        if (end === 'destroyed') contents.emit('destroyed');
        dispose();
        window.emit('focus');
        host.emit('focus');
        contents.emit('dom-ready');
        await nextTurn();
        assert.equal(state.repairs, 0);
        assert.deepEqual(window.listeners('focus'), [unrelated]);
        assert.equal(host.listenerCount('focus'), 0);
        assert.equal(contents.eventNames().length, 0);
    });
}
