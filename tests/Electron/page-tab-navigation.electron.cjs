const { app, BrowserWindow, ipcMain } = require('electron');
const assert = require('node:assert/strict');
const { writeFileSync } = require('node:fs');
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
const { ViewerInput } = loadSourceModule(
    'src/Main/Functional/Viewer/ViewerInput.ts',
);
const { IPC_CHANNELS } = loadSourceModule('src/Common/IPC.ts');
const profile = createTestTempDirectory('page-tab-navigation');
app.setPath('userData', profile);
app.disableHardwareAcceleration();
if (process.platform === 'darwin') app.setActivationPolicy('accessory');
const timeout = setTimeout(() => {
    console.error('Tab navigation probe timed out');
    app.exit(1);
}, 30000);
const preload = path.join(profile, 'preload.cjs');
writeFileSync(
    preload,
    buildSync({
        stdin: {
            contents:
                "import { installEditableFocusReporter } from './src/Preload/EditableFocus'; installEditableFocusReporter(true);",
            resolveDir: projectRoot,
        },
        bundle: true,
        platform: 'node',
        format: 'cjs',
        external: ['electron'],
        write: false,
    }).outputFiles[0].text,
);

async function run() {
    await app.whenReady();
    const window = new BrowserWindow({
        width: 600,
        height: 400,
        show: true,
        webPreferences: { preload, contextIsolation: true, sandbox: true },
    });
    const contents = window.webContents;
    let editing = false,
        pageTabNavigation = false,
        menus = 0,
        policy = 'controls';
    const viewerInput = new ViewerInput(
        {
            siteView: { webContents: contents },
            areViewerRequestsAccepted: () => true,
            toggleOverlay: () => menus++,
            overlayVisible: false,
            closeMenuOnEscape: true,
            localDocumentVisible: false,
        },
        { getLogger: () => ({}) },
    );
    viewerInput.tabNavigationPolicyResolver = () => policy;
    const report = (event, value) => {
        if (event.sender === contents) {
            editing = value;
            viewerInput.setEditingState(contents.id, value);
        }
    };
    const tabReport = (event, value) => {
        if (event.sender === contents) {
            pageTabNavigation = value;
            viewerInput.setTabNavigationState(contents.id, value);
        }
    };
    ipcMain.on(IPC_CHANNELS.overlay.editingChanged, report);
    ipcMain.on(IPC_CHANNELS.overlay.tabNavigationChanged, tabReport);
    viewerInput.setShortcutHandler((input, ownsInput) => {
        if (
            input.type === 'keyDown' &&
            input.key.toLowerCase() === 'tab' &&
            !input.shift &&
            !ownsInput
        ) {
            menus++;
            return true;
        }
        return false;
    });
    const dispose = viewerInput.connectWindowInput(contents, 'site');
    const html = `<input id="user"><button id="clear">Clear</button><input id="password" type="password">
      <input id="remember" type="checkbox"><a id="help" href="#help">Help</a>
      <div id="custom" role="button" tabindex="0">Custom</div><div id="shadow"></div>
      <button id="disabled" disabled>Disabled</button><div id="outside" style="height:100px">Outside</div>
      <script>shadow.attachShadow({mode:'open'}).innerHTML='<button id="nested">Nested</button>';
      document.addEventListener('keydown', e => { if(e.key==='Escape') { window.escapes=(window.escapes||0)+1;
      if(window.restoreFocus) user.focus(); } });</script>`;
    await window.loadURL(
        'data:text/html;charset=utf-8,' + encodeURIComponent(html),
    );
    window.focus();
    contents.focus();
    const evaluate = (code) => contents.executeJavaScript(code);
    const until = async (predicate) => {
        for (let i = 0; i < 100; i++) {
            if (await predicate()) return;
            await new Promise((r) => setTimeout(r, 20));
        }
        throw new Error('Focus/report condition did not settle');
    };
    const key = (keyCode, modifiers = []) => {
        contents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
        contents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
    };
    const click = async (expression) => {
        const point = await evaluate(
            `(() => { const r = (${expression}).getBoundingClientRect(); return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}; })()`,
        );
        contents.sendInputEvent({
            type: 'mouseDown',
            button: 'left',
            clickCount: 1,
            ...point,
        });
        contents.sendInputEvent({
            type: 'mouseUp',
            button: 'left',
            clickCount: 1,
            ...point,
        });
    };
    await evaluate('user.focus()');
    await until(() => pageTabNavigation && editing);
    key('Tab');
    await until(
        async () => (await evaluate('document.activeElement.id')) === 'clear',
    );
    await until(() => pageTabNavigation && !editing);
    key('Tab');
    await until(
        async () =>
            (await evaluate('document.activeElement.id')) === 'password',
    );
    key('Tab');
    await until(
        async () =>
            (await evaluate('document.activeElement.id')) === 'remember',
    );
    key('Tab');
    await until(
        async () => (await evaluate('document.activeElement.id')) === 'help',
    );
    key('Tab', ['shift']);
    await until(
        async () =>
            (await evaluate('document.activeElement.id')) === 'remember',
    );
    assert.equal(menus, 0);
    // Same-turn Escape/Tab must work before any asynchronous focus report arrives.
    key('Escape');
    key('Tab');
    await until(() => menus === 1);
    await until(async () => (await evaluate('window.escapes')) === 1);
    assert.equal(await evaluate('document.activeElement.id'), '');
    // Explicit interaction re-arms navigation; a page restoring focus after Escape does not.
    await click('custom');
    await until(() => pageTabNavigation);
    await evaluate('window.restoreFocus=true');
    key('Escape');
    await until(
        async () => (await evaluate('document.activeElement.id')) === 'user',
    );
    key('Tab');
    await until(() => menus === 2);
    await click("shadow.shadowRoot.querySelector('button')");
    await until(() => pageTabNavigation && !editing);
    key('Tab');
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(menus, 2);
    // Clicking a noninteractive surface releases the remaining navigation ownership.
    await click('outside');
    await until(() => !pageTabNavigation);
    key('Tab');
    await until(() => menus === 3);
    // A route policy change applies immediately, even without another focus report.
    await click('clear');
    await until(() => pageTabNavigation && !editing);
    policy = 'menu';
    key('Tab');
    await until(() => menus === 4);
    assert.equal(await evaluate('document.activeElement.id'), 'clear');
    // Editors on player routes (search/dialogs) retain Tab; Escape still releases them.
    await click('user');
    await until(() => editing);
    key('Tab');
    await until(
        async () => (await evaluate('document.activeElement.id')) === 'clear',
    );
    assert.equal(menus, 4);
    await until(() => !editing);
    key('Tab');
    await until(() => menus === 5);
    policy = 'controls';
    key('Tab');
    await until(
        async () =>
            (await evaluate('document.activeElement.id')) === 'password',
    );
    await until(() => editing);
    key('Escape');
    key('Tab');
    await until(() => menus === 6);
    // Exercise the real CHZZK policy, including SPA route changes, not a hardcoded fixture policy.
    const { ChzzkProvider } = require('../../packages/builtin-sites/dist/Providers/Chzzk/Provider');
    const chzzk = new ChzzkProvider({});
    let chzzkUrl='https://chzzk.naver.com/live/fixture';
    viewerInput.tabNavigationPolicyResolver=()=>chzzk.getTabNavigationPolicy(chzzkUrl);
    await click('clear');
    await until(()=>pageTabNavigation&&!editing);
    const menuBefore=menus;
    key('Tab'); await until(()=>menus===menuBefore+1);
    assert.equal(await evaluate('document.activeElement.id'),'clear');
    await click('user'); await until(()=>editing);
    key('Tab'); await until(async()=>await evaluate('document.activeElement.id')==='clear');
    assert.equal(menus,menuBefore+1);
    await until(()=>!editing);
    chzzkUrl='https://chzzk.naver.com/';
    key('Tab'); await until(async()=>await evaluate('document.activeElement.id')==='password');
    assert.equal(menus,menuBefore+1);
    for(const route of ['video/123','clips/abc']) assert.equal(chzzk.getTabNavigationPolicy('https://chzzk.naver.com/'+route),'menu');
    assert.equal(chzzk.getTabNavigationPolicy('https://nid.naver.com/login'),'controls');
    // YouTube must behave the same on watch, Shorts and live routes, including SPA changes.
    const { YouTubeProvider } = require('../../packages/builtin-sites/dist/Providers/YouTube/Provider');
    const youtube = new YouTubeProvider({});
    let youtubeUrl = 'https://www.youtube.com/watch?v=fixture';
    viewerInput.tabNavigationPolicyResolver = () => youtube.getTabNavigationPolicy(youtubeUrl);
    for (const url of [youtubeUrl, 'https://www.youtube.com/shorts/fixture', 'https://www.youtube.com/live/fixture']) {
        youtubeUrl = url;
        await click('clear'); await until(() => pageTabNavigation && !editing);
        const before = menus;
        key('Tab'); await until(() => menus === before + 1);
        assert.equal(await evaluate('document.activeElement.id'), 'clear');
    }
    await click('user'); await until(() => editing);
    const beforeEditor = menus;
    key('Tab'); await until(async () => await evaluate('document.activeElement.id') === 'clear');
    assert.equal(menus, beforeEditor);
    await until(() => !editing);
    youtubeUrl = 'https://www.youtube.com/results?search_query=fixture';
    key('Tab'); await until(async () => await evaluate('document.activeElement.id') === 'password');
    assert.equal(menus, beforeEditor);
    for (const url of ['https://accounts.google.com/login', 'https://www.youtube.com/', 'https://www.youtube.com/watch', 'https://youtube.com.example/watch?v=fixture'])
        assert.equal(youtube.getTabNavigationPolicy(url), 'controls');

    // No route override: other Providers use geometry only for focused media controls.
    viewerInput.tabNavigationPolicyResolver = () => 'controls';
    const mediaHtml = `<style>
      body { margin:0; } #player { position:relative;width:400px;height:200px; }
      video { width:400px;height:200px;background:black; }
      .on-video { position:absolute;top:30px;left:20px; }
      #volume { top:65px; } #search { top:100px; }
      #shadow-player { position:relative;display:block;width:400px;height:200px; }
      dialog { position:absolute;top:10px;left:0;margin:0; }
      </style>
      <div id="player"><video id="media" tabindex="0"></video>
        <button id="play" class="on-video">Play</button>
        <input id="volume" class="on-video" type="range">
        <input id="search" class="on-video">
        <form id="form" class="on-video" hidden><button id="form-button">Submit</button><input id="form-next"></form>
        <dialog id="dialog"><button id="dialog-button">Confirm</button><input id="dialog-next"></dialog>
      </div>
      <button id="outside-button">Outside</button><input id="outside-next">
      <div id="shadow-player"></div><script>
      document.getElementById('shadow-player').attachShadow({mode:'open'}).innerHTML =
        '<video style="width:400px;height:100px;background:black"></video><button id="shadow-play" style="position:absolute;top:20px;left:10px">Play</button>';
      </script>`;
    await window.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(mediaHtml));
    window.focus(); contents.focus();
    for (const id of ['media', 'play', 'volume']) {
        await evaluate(`document.getElementById('${id}').focus()`);
        await until(() => !editing && !pageTabNavigation);
        const before = menus;
        key('Tab'); await until(() => menus === before + 1);
        assert.equal(await evaluate('document.activeElement.id'), id);
    }
    await evaluate(`document.getElementById('search').focus()`);
    await until(() => editing && pageTabNavigation);
    let before = menus;
    key('Tab'); await until(async () => await evaluate('document.activeElement.id') === 'outside-button');
    assert.equal(menus, before);
    await until(() => !editing && pageTabNavigation);
    key('Tab'); await until(async () => await evaluate('document.activeElement.id') === 'outside-next');
    assert.equal(menus, before);
    for (const group of ['form', 'dialog']) {
        await evaluate(group === 'form' ? `document.getElementById('form').hidden=false` : `document.getElementById('dialog').show()`);
        await evaluate(`document.getElementById('${group}-button').focus()`);
        await until(() => !editing && pageTabNavigation);
        before = menus;
        key('Tab'); await until(async () => await evaluate('document.activeElement.id') === group + '-next');
        assert.equal(menus, before);
        await evaluate(group === 'form' ? `document.getElementById('form').hidden=true` : `document.getElementById('dialog').close()`);
    }
    await evaluate(`document.getElementById('shadow-player').shadowRoot.getElementById('shadow-play').focus()`);
    await until(() => !editing && !pageTabNavigation);
    before = menus;
    key('Tab'); await until(() => menus === before + 1);
    // A hidden video must not capture an unrelated button at the same coordinates.
    await evaluate(`document.getElementById('media').style.visibility='hidden'; document.getElementById('play').focus()`);
    await until(() => !editing && pageTabNavigation);
    before = menus;
    key('Tab'); await until(async () => await evaluate('document.activeElement.id') === 'volume');
    assert.equal(menus, before);
    dispose();
    ipcMain.removeListener(IPC_CHANNELS.overlay.editingChanged, report);
    ipcMain.removeListener(
        IPC_CHANNELS.overlay.tabNavigationChanged,
        tabReport,
    );
    window.destroy();
    console.log(
        'PASS: CHZZK/YouTube routes, generic media controls, editors/forms/dialogs, hidden media, shadow traversal and Escape -> menu',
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
