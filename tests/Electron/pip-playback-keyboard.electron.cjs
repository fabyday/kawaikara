const { app, BrowserWindow, WebContentsView } = require('electron');
const assert = require('node:assert/strict');
const path = require('node:path');
const { buildSync } = require('esbuild');
const {
    createTestTempDirectory,
    projectRoot,
} = require('../Helpers/Paths.cjs');

function loadSourceModule(relative) {
    const code = buildSync({
        entryPoints: [path.join(projectRoot, relative)],
        bundle: true,
        platform: 'node',
        format: 'cjs',
        external: ['electron'],
        write: false,
    }).outputFiles[0].text;
    const loaded = { exports: {} };
    new Function('require', 'module', 'exports', code)(
        require,
        loaded,
        loaded.exports,
    );
    return loaded.exports;
}

const { createPictureInPictureInputListener } = loadSourceModule(
    'src/Main/Functional/Window/PictureInPicture/PictureInPictureInput.ts',
);
const { createTogglePictureInPicturePlaybackScript } = loadSourceModule(
    'src/Main/Inject/PictureInPictureControls.ts',
);
const { transferWebContentsView } = loadSourceModule(
    'src/Main/Functional/Window/WebContentsViewTransfer.ts',
);
app.setPath('userData', createTestTempDirectory('pip-playback-keyboard'));
app.disableHardwareAcceleration();
if (process.platform === 'darwin') app.setActivationPolicy('accessory');
const timeout = setTimeout(() => {
    console.error('PiP playback probe timed out');
    app.exit(1);
}, 30000);
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function run() {
    await app.whenReady();
    const viewer = new BrowserWindow({ width: 640, height: 400 });
    const view = new WebContentsView({
        webPreferences: { backgroundThrottling: false },
    });
    viewer.contentView.addChildView(view);
    view.setBounds({ x: 0, y: 0, width: 640, height: 400 });
    await view.webContents.loadURL(
        'data:text/html,<canvas id="canvas" width="160" height="90"></canvas><video id="video" muted></video><button id="playerControl">Player control</button>',
    );
    await view.webContents.executeJavaScript(
        `(async () => {
        const ctx = canvas.getContext('2d');
        setInterval(() => { ctx.fillStyle = 'green'; ctx.fillRect(0,0,160,90); }, 30);
        video.srcObject = canvas.captureStream(30);
        await video.play();
        window.pageKeys = 0;
        // Deliberately unready site handlers cannot service playback shortcuts yet.
        for (const type of ['keydown', 'keyup']) window.addEventListener(type, e => { window.pageKeys++; e.preventDefault(); }, true);
        window.__kawaikaraUnifiedPictureInPicture = {video, renderPlaybackButton() {}};
        playerControl.focus();
    })()`,
        true,
    );
    const pip = new BrowserWindow({
        width: 320,
        height: 180,
        frame: false,
        show: false,
    });
    await pip.loadURL('about:blank');
    await transferWebContentsView({
        sourceWindow: viewer,
        targetWindow: pip,
        view,
    });
    viewer.hide();
    pip.focus();
    view.webContents.focus();
    let completed = 0;
    let pending;
    const input = createPictureInPictureInputListener(
        () => {},
        () => {
            pending = view.webContents
                .executeJavaScript(
                    createTogglePictureInPicturePlaybackScript(),
                    true,
                )
                .then((result) => {
                    assert.equal(result.status, 'toggled');
                    completed++;
                });
        },
    );
    view.webContents.on('before-input-event', input);
    pip.webContents.on('before-input-event', input);
    const press = async (target) => {
        pending = undefined;
        target.sendInputEvent({ type: 'keyDown', keyCode: 'Space' });
        target.sendInputEvent({ type: 'keyUp', keyCode: 'Space' });
        for (let i = 0; i < 100 && !pending; i++) await delay(10);
        assert.ok(
            pending,
            'First Space must dispatch without waiting for site readiness',
        );
        await pending;
    };
    await press(view.webContents);
    assert.equal(
        await view.webContents.executeJavaScript('video.paused'),
        true,
    );
    assert.equal(completed, 1);
    assert.equal(
        await view.webContents.executeJavaScript('window.pageKeys'),
        0,
        'Page must not toggle again',
    );
    // The empty host also routes keys to the retained media, rather than swallowing them.
    pip.webContents.focus();
    await press(pip.webContents);
    assert.equal(
        await view.webContents.executeJavaScript('video.paused'),
        false,
    );
    assert.equal(completed, 2);
    view.webContents.off('before-input-event', input);
    pip.webContents.off('before-input-event', input);
    pip.contentView.removeChildView(view);
    view.webContents.close();
    pip.destroy();
    viewer.destroy();
    console.log(
        'PASS: first PiP Space pauses immediately, host Space resumes, site handlers receive neither event',
    );
}
run().then(
    () => {
        clearTimeout(timeout);
        app.exit(0);
    },
    (error) => {
        console.error(error);
        clearTimeout(timeout);
        app.exit(1);
    },
);
