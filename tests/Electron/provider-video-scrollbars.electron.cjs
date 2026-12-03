const assert = require('node:assert/strict');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');
const { buildSync } = require('esbuild');
const {
    createTestTempDirectory,
    projectRoot,
} = require('../Helpers/Paths.cjs');

const profile = createTestTempDirectory('provider-video-scrollbars-');
app.setPath('userData', profile);
if (process.platform === 'darwin') app.setActivationPolicy('accessory');
const bundle = (source, output) => {
    const outfile = path.join(profile, output);
    buildSync({
        entryPoints: [path.join(projectRoot, source)],
        outfile,
        bundle: true,
        platform: 'node',
        external: ['electron'],
        alias: {
            'electron-mpv-video/preload': require.resolve(
                'electron-mpv-video/preload',
            ),
        },
    });
    return outfile;
};
const preload = bundle('src/Preload/ViewerPreload.ts', 'viewer.js');
const { bindSiteSurfaceEvents } = require(
    bundle(
        'src/Main/Functional/Window/SiteSurfaceEvents.ts',
        'site-events.cjs',
    ),
);
const watchdog = setTimeout(() => app.exit(1), 30000);

app.whenReady()
    .then(async () => {
        const win = new BrowserWindow({
            show: false,
            useContentSize: true,
            width: 800,
            height: 450,
            webPreferences: {
                preload,
                sandbox: true,
                backgroundThrottling: false,
                disableHtmlFullscreenWindowResize: true,
            },
        });
        const wc = win.webContents;
        bindSiteSurfaceEvents(wc, wc.session, {
            isCurrent: () => true,
            parseAction: () => undefined,
            allowNavigation: () => true,
            clearEditing() {},
            ready() {},
            applyTheme() {},
            refreshSurface() {},
            navigated() {},
            titleChanged() {},
            logger: console,
        });
        const load = (html) =>
            wc.loadURL(
                'data:text/html;charset=utf-8,' +
                    encodeURIComponent(
                        '<!doctype html><style>*{box-sizing:border-box}body{margin:0}video{display:block}</style>' +
                            html,
                    ),
            );
        const evaluate = (code) => wc.executeJavaScript(code, true);
        async function rightGap() {
            return evaluate(`(async () => {
            await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
            return innerWidth - document.querySelector('video').getBoundingClientRect().right;
        })()`);
        }
        // A nested player with native scrollbar colors previously received a transparent 12px track.
        await load(`<style>
        .player { height:100vh; overflow-y:scroll; scrollbar-color:auto }
        video { width:100%; height:100% }
        .chat { position:absolute; inset:0 0 auto auto; width:80px; height:50px; overflow:auto }
        .chat div { height:200px }
    </style><div class="player"><video></video><aside class="chat"><div></div></aside></div>`);
        assert.equal(
            await rightGap(),
            0,
            'window-filling player should reach the right edge',
        );
        // Force a non-overlay gutter even on machines configured to hide native scrollbars.
        await evaluate(`document.querySelector('style').insertAdjacentHTML('afterend',
        '<style>.player::-webkit-scrollbar { width:17px }</style>')`);
        assert.equal(
            await rightGap(),
            0,
            'a classic track must not indent a full-window player',
        );
        assert.equal(
            await evaluate(
                "getComputedStyle(document.querySelector('.chat')).scrollbarWidth",
            ),
            'auto',
        );
        win.setContentSize(1280, 720);
        assert.equal(
            await rightGap(),
            0,
            'resized player should reach the right edge',
        );
        await evaluate("document.querySelector('.player').requestFullscreen()");
        assert.equal(
            await rightGap(),
            0,
            'fullscreen player should reach the right edge',
        );
        await evaluate('document.exitFullscreen()');
        await evaluate("document.querySelector('video').style.height='120px'");
        assert.equal(
            await rightGap(),
            17,
            'the site regains its own track when the player shrinks',
        );

        await load(
            '<style>.feed{height:200vh}.ytp-contextmenu{height:100px;overflow:auto}</style><video width="200" height="100"></video><div class="feed"></div><div class="ytp-contextmenu"></div>',
        );
        assert.equal(
            await evaluate('scrollTo(0,100); scrollY'),
            100,
            'ordinary pages remain scrollable',
        );
        assert.equal(
            await evaluate(
                'getComputedStyle(document.documentElement).scrollbarWidth',
            ),
            'auto',
        );
        const menu = await evaluate(`(() => {
        const menu = document.querySelector('.ytp-contextmenu');
        const before = getComputedStyle(menu).scrollbarWidth;
        menu.innerHTML = '<div style="height:200px"></div>';
        menu.scrollTop = 30;
        return [before, getComputedStyle(menu).scrollbarWidth, menu.scrollTop];
    })()`);
        assert.deepEqual(
            menu,
            ['none', 'none', 30],
            'YouTube menus stay scrollable without flashing a track',
        );
        // Single-page Providers can create a player without a document navigation.
        await evaluate(`(() => {
        const player = document.createElement('div');
        player.style.cssText = 'position:fixed;inset:0;overflow-y:scroll;scrollbar-color:auto';
        player.className = 'late-player';
        document.head.insertAdjacentHTML('beforeend', '<style>.late-player::-webkit-scrollbar{width:17px}</style>');
        document.body.append(player);
        const video = document.createElement('video');
        video.style.cssText = 'width:100%;height:100%';
        player.append(video);
        video.srcObject = document.createElement('canvas').captureStream(0);
    })()`);
        const lateGap = await evaluate(`(async () => {
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        return innerWidth - document.querySelector('.late-player video').getBoundingClientRect().right;
    })()`);
        assert.equal(
            lateGap,
            0,
            'a dynamically created player releases its own gutter',
        );
        console.log(
            'PASS: windowed, resized, fullscreen, restored gutters, browsing, context menus and dynamic playback',
        );
        win.destroy();
        clearTimeout(watchdog);
        app.exit(0);
    })
    .catch((error) => {
        console.error(error);
        app.exit(1);
    });
