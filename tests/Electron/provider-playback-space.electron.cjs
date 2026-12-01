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

const { createServer } = require('node:http');
const { ViewerInput } = loadSourceModule(
    'src/Main/Functional/Viewer/ViewerInput.ts',
);
const { createPictureInPictureInputListener } = loadSourceModule(
    'src/Main/Functional/Window/PictureInPicture/PictureInPictureInput.ts',
);
const { NetflixProvider } = loadSourceModule(
    'packages/builtin-sites/src/Providers/Netflix/Provider.ts',
);
const { transferWebContentsView } = loadSourceModule(
    'src/Main/Functional/Window/WebContentsViewTransfer.ts',
);
app.setPath('userData', createTestTempDirectory('provider-playback-space'));
app.disableHardwareAcceleration();
if (process.platform === 'darwin') app.setActivationPolicy('accessory');
const timeout = setTimeout(() => {
    console.error('Provider playback probe timed out');
    app.exit(1);
}, 45000);
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function run() {
    await app.whenReady();
    const server = createServer((_request, response) =>
        response
            .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
            .end(
                '<canvas id="canvas" width="160" height="90"></canvas><video id="video" muted style="width:320px;height:180px"></video><button id="seek">Forward 10s</button><input id="search">',
            ),
    );
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const viewer = new BrowserWindow({ width: 640, height: 400 });
    await viewer.loadURL('about:blank');
    const view = new WebContentsView({
        webPreferences: { backgroundThrottling: false },
    });
    viewer.contentView.addChildView(view);
    view.setBounds({ x: 0, y: 0, width: 640, height: 400 });
    await view.webContents.loadURL(
        `http://127.0.0.1:${server.address().port}/watch/123`,
    );
    const evaluate = (code) => view.webContents.executeJavaScript(code, true);
    await evaluate(`(async () => {
        const ctx = canvas.getContext('2d');
        setInterval(() => ctx.fillRect(0,0,160,90), 30);
        window.stream = canvas.captureStream(30); video.srcObject = stream; await video.play();
        window.seeks = 0; seek.onclick = () => window.seeks++;
        seek.click(); seek.focus();
    })()`);
    let pending,
        actions = 0,
        accidentalExits = 0,
        menus = 0;
    const provider = {
        context: {
            page: {
                execute: (_id, script, _signal, userGesture) => {
                    assert.equal(userGesture, true);
                    return view.webContents.executeJavaScript(
                        script,
                        userGesture,
                    );
                },
            },
        },
    };
    const command = async () => {
        actions++;
        return NetflixProvider.prototype.onAction.call(
            provider,
            'netflix.toggle-playback',
        );
    };
    const inputOwner = new ViewerInput(
        {
            siteView: view,
            areViewerRequestsAccepted: () => true,
            toggleOverlay: () => menus++,
            overlayVisible: false,
            closeMenuOnEscape: true,
            internalVideoVisible: false,
        },
        { getLogger: () => ({ warn: assert.fail }) },
    );
    inputOwner.tabNavigationPolicyResolver = () => 'menu';
    inputOwner.spaceActionResolver = () => () => (pending = command());
    inputOwner.setShortcutHandler((input, editing) => {
        if (editing) return false;
        if (input.key === ' ') {
            accidentalExits++;
            return true;
        }
        if (input.key === 'Tab' && input.type === 'keyDown') {
            menus++;
            return true;
        }
        return false;
    });
    const disposeSite = inputOwner.connectWindowInput(view.webContents, 'site');
    const disposeHost = inputOwner.connectWindowInput(
        viewer.webContents,
        'viewer',
    );
    viewer.focus();
    view.webContents.focus();
    const press = async (target) => {
        pending = undefined;
        target.sendInputEvent({ type: 'keyDown', keyCode: 'Space' });
        target.sendInputEvent({ type: 'keyUp', keyCode: 'Space' });
        for (let i = 0; i < 100 && !pending; i++) await delay(10);
        assert.ok(pending, 'Space must dispatch one Provider action');
        assert.equal(await pending, true);
    };
    await press(view.webContents);
    assert.equal(await evaluate('video.paused'), true);
    assert.equal(await evaluate('window.seeks'), 1);
    assert.equal(actions, 1);
    for (let cycle = 0; cycle < 2; cycle++) {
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
        const listener = createPictureInPictureInputListener(
            () => accidentalExits++,
            () => (pending = command()),
        );
        view.webContents.prependListener('before-input-event', listener);
        pip.webContents.on('before-input-event', listener);
        const before = actions;
        await press(view.webContents);
        assert.equal(
            actions,
            before + 1,
            'PiP and normal listeners must not both dispatch',
        );
        assert.equal(accidentalExits, 0);
        view.webContents.off('before-input-event', listener);
        pip.webContents.off('before-input-event', listener);
        await transferWebContentsView({
            sourceWindow: pip,
            targetWindow: viewer,
            view,
        });
        pip.destroy();
        viewer.show();
        viewer.focus();
        view.webContents.focus();
        // Netflix can replace its player when the full viewport returns; never use a stale reference.
        await evaluate(`(async () => {
            const previous = video; window.oldVideo = previous; previous.pause();
            const replacement = document.createElement('video'); replacement.id='video'; replacement.muted=true;
            replacement.style.cssText='width:320px;height:180px'; replacement.srcObject=stream;
            previous.replaceWith(replacement); await replacement.play(); seek.focus();
        })()`);
        await press(view.webContents);
        assert.equal(
            await evaluate('video.paused'),
            true,
            'First Space after return pauses the replacement player',
        );
        assert.equal(await evaluate('window.seeks'), 1);
        // Even if the empty viewer host receives input, it must target the same current Provider.
        viewer.webContents.focus();
        await press(viewer.webContents);
        assert.equal(await evaluate('video.paused'), false);
        assert.equal(accidentalExits, 0);
    }
    inputOwner.setEditingState(view.webContents.id, true);
    await evaluate('search.focus()');
    view.webContents.focus();
    const beforeEditing = actions;
    view.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Space' });
    view.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Space' });
    await delay(50);
    assert.equal(actions, beforeEditing, 'Editing must not trigger playback');
    inputOwner.setEditingState(view.webContents.id, false);
    await evaluate('seek.focus()');
    view.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Tab' });
    view.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Tab' });
    await delay(50);
    assert.equal(menus, 1);
    disposeSite();
    disposeHost();
    viewer.contentView.removeChildView(view);
    view.webContents.close();
    viewer.destroy();
    await new Promise((resolve) => server.close(resolve));
    console.log(
        'PASS: seek-button focus, one-owner PiP Space, repeated return with replaced video, host focus, editors and TAB',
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
