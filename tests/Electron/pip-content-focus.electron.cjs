const { app, BrowserWindow, WebContentsView } = require('electron');
const assert = require('node:assert/strict');
const path = require('node:path');
const { buildSync } = require('esbuild');
const { createTestTempDirectory, projectRoot } = require('../Helpers/Paths.cjs');

function loadSourceModule(relative) {
    const code = buildSync({ entryPoints: [path.join(projectRoot, relative)],
        bundle: true, platform: 'node', format: 'cjs', external: ['electron'], write: false }).outputFiles[0].text;
    const loaded = { exports: {} };
    new Function('require', 'module', 'exports', code)(require, loaded, loaded.exports);
    return loaded.exports;
}
const { bindPictureInPictureContentFocus } = loadSourceModule('src/Main/Functional/Window/PictureInPicture/PictureInPictureFocus.ts');
const { transferWebContentsView } = loadSourceModule('src/Main/Functional/Window/WebContentsViewTransfer.ts');
const { handlePictureInPicturePointerInput } = loadSourceModule('src/Main/Functional/Window/PictureInPicture/PictureInPictureInput.ts');
app.setPath('userData', createTestTempDirectory('pip-content-focus'));
app.disableHardwareAcceleration();
if (process.platform === 'darwin') app.setActivationPolicy('accessory');
const timeout = setTimeout(() => { console.error('PiP focus probe timed out'); app.exit(1); }, 30000);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(predicate, message) {
    for (let attempt = 0; attempt < 100; attempt++) {
        if (await predicate()) return;
        await delay(20);
    }
    throw new Error(message);
}

async function run() {
    await app.whenReady();
    const viewer = new BrowserWindow({ width: 640, height: 480 });
    const view = new WebContentsView();
    viewer.contentView.addChildView(view);
    view.setBounds({ x: 0, y: 0, width: 640, height: 480 });
    await view.webContents.loadURL('data:text/html,<body style="margin:0;background:black;color:white">Retained PiP input fixture</body>');
    viewer.focus();
    view.webContents.focus();

    for (let cycle = 0; cycle < 3; cycle++) {
        const pip = new BrowserWindow({ x: 200, y: 200, width: 400, height: 240, frame: false, show: false });
        await transferWebContentsView({ sourceWindow: viewer, targetWindow: pip, view });
        viewer.hide();
        pip.focus();
        // Reproduce the wrong first responder explicitly, without depending on a native race.
        pip.webContents.focus();
        await until(() => pip.isFocused() && !view.webContents.isFocused(), 'Empty host did not own focus');
        await delay(50);
        assert.equal(view.webContents.isFocused(), false, 'Baseline must expose retained-view focus loss');
        let current = true;
        const dispose = bindPictureInPictureContentFocus(pip, view.webContents, () => current);
        await until(() => view.webContents.isFocused(), 'Retained view focus was not repaired');
        pip.webContents.focus();
        await until(() => view.webContents.isFocused(), 'Later host activation was not repaired');

        // Exercise the real native input-event -> PiP control/drag adapter after repair.
        // sendInputEvent targets this WebContents directly; this is not an OS mouse hit-test probe.
        const actions = [];
        const state = { pipWindow: pip, closing: false, controlsVisible: true };
        const input = (_event, event) => handlePictureInPicturePointerInput(state, event, {
            activate: action => actions.push(action), interruptResize() {}, updateAspectRatio() {},
        });
        view.webContents.on('input-event', input);
        const mouse = (type, x, y) => {
            const [windowX, windowY] = pip.getPosition();
            view.webContents.sendInputEvent({ type, x, y, globalX: windowX + x,
                globalY: windowY + y, button: 'left', clickCount: 1 });
        };
        mouse('mouseDown', 25, 25); mouse('mouseUp', 25, 25);
        await until(() => actions.includes('restore'), 'Return control lost native input');
        mouse('mouseDown', 200, 120); mouse('mouseUp', 200, 120);
        await until(() => actions.includes('playback'), 'Playback control lost native input');
        mouse('mouseDown', 90, 80);
        await until(() => Boolean(state.dragState), 'Drag did not receive mouseDown');
        const [startX, startY] = pip.getPosition();
        mouse('mouseMove', 130, 100);
        await until(() => {
            const [x, y] = pip.getPosition();
            return x !== startX || y !== startY;
        }, 'Drag did not move the native window');
        mouse('mouseUp', 130, 100);
        await until(() => !state.dragState, 'Drag did not release');
        view.webContents.off('input-event', input);

        viewer.show(); viewer.focus();
        await until(() => !pip.isFocused(), 'Viewer activation did not blur PiP');
        view.webContents.emit('dom-ready');
        await delay(50);
        assert.equal(viewer.isFocused(), true, 'PiP must not steal native focus');
        current = false;
        await transferWebContentsView({ sourceWindow: pip, targetWindow: viewer, view });
        dispose();
        viewer.focus(); view.webContents.focus();
        pip.destroy();
        assert.equal(view.webContents.isDestroyed(), false, 'Returning must retain the media renderer');
    }
    viewer.contentView.removeChildView(view);
    view.webContents.close();
    viewer.destroy();
    console.log('PASS: repeated PiP transfers, blank-host focus repair, control/drag input and nonactivation');
}
run().then(() => { clearTimeout(timeout); app.exit(0); }, error => {
    console.error(error); clearTimeout(timeout); app.exit(1);
});
