// Emitted Provider renderer + emitted host preload, using generated silent media.
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { buildSync } = require('esbuild');
const { getTestTempRoot } = require('../Helpers/Paths.cjs');
const { createBuildDefinitions } = require('../../scripts/lib/build-definitions.cjs');
const root = path.resolve(__dirname, '../..');
const profile = fs.mkdtempSync(path.join(getTestTempRoot(), 'provider-video-'));
app.setPath('userData', profile);
if (process.platform === 'darwin') app.setActivationPolicy('accessory');
const native = process.argv.includes('--native');
let win, dispose, mpv;
const timeout = setTimeout(() => { console.error('Provider playback timed out'); finish(1); }, 45000);
const fixtureFile = path.join(profile, 'fixture.cjs');
buildSync({ stdin: { resolveDir: root, loader: 'ts', contents: `
    export { connectProviderViewIpc } from './src/Main/Functional/IPC/ProviderViewIpc';
    export { createNativeRuntimeContext, resolveNativePreload, approvedNativeDeclaration } from './src/Main/Functional/ProviderView/NativeRuntimeHost';
    export { loadBundledPackages } from './src/Main/Functional/Bundle/BundledPackages';
    export { prepareBundleRegistration } from './src/Main/Functional/Bundle/Provider/ProviderRegistration';
    export { resolveProviderDocument } from './src/Main/Functional/ProviderView/ProviderDocument';
    export { DEFAULT_PREFERENCES } from './src/Main/Functional/App/Preferences';
` }, outfile: fixtureFile, bundle: true, platform: 'node', format: 'cjs', external: ['electron', 'electron-mpv-video'], define: createBuildDefinitions(root, {}) });
const { connectProviderViewIpc, createNativeRuntimeContext, resolveNativePreload, approvedNativeDeclaration, DEFAULT_PREFERENCES, loadBundledPackages, prepareBundleRegistration, resolveProviderDocument } = require(fixtureFile);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function run() {
    const clip = path.join(profile, 'clip.mp4');
    const generated = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=160x90:rate=15', '-t', '60', '-c:v', 'libx264', '-g', '150', '-pix_fmt', 'yuv420p', clip], { encoding: 'utf8' });
    assert.equal(generated.status, 0, generated.stderr);
    await app.whenReady();
    const registered = prepareBundleRegistration((await loadBundledPackages(['@kawaikara/builtin-sites']))[0], { sites: new Map(), bundles: new Map(), plugins: new Map(), browserProfiles: new Map() }).providers.find(item => item.metadata.id === 'kawaikara.video');
    const document = await resolveProviderDocument(registered.resourceRoot, 'Renderer/index.html');
    const preferences = { get: () => DEFAULT_PREFERENCES, update: async patch => ({ ...DEFAULT_PREFERENCES, ...patch }) };
    let provider;
    let settings = {};
    const runtime = await registered.constructor.createRuntime({
        providerId: registered.metadata.id,
        application: { get: () => ({locale:'en-US',theme:'dark',shortcuts:{}}), systemLocale:()=> 'en-US', hideMenu(){} },
        settings: { get:()=> settings, update:async patch=>{settings={...settings,...patch};} },
        storage: { directory: profile, readLegacyPreferences:()=>({}), importLegacyFile:async()=>{} },
        files: { standardDirectories:()=>[], thumbnail:async()=>undefined },
        isActive:()=>false, activate:()=>provider.load(),
        localView: {
            activeViewId:()=>win.webContents.id,
            emit:(name,...args)=>{win.webContents.send('kawaikara:provider-view:event',name,...args);return true;},
            capabilities:()=>native?mpv.getCapabilities():{nativeBackendAvailable:false, platform:process.platform,arch:process.arch},
            recover:async()=>false, ready:id=>mpv?.markReady(id), present:()=>true,
        },
    });
    const service = {...runtime,providerId:registered.metadata.id};
    const declaration=approvedNativeDeclaration({...service,permissions:registered.metadata.permissions});
    const nativePreload = native ? resolveNativePreload(declaration, registered.resourceRoot) : undefined;
    win = new BrowserWindow({ show:false,width:720,height:480,webPreferences:{
        preload:path.join(root,native?'dist/preload/native-provider.js':'dist/preload/provider.js'),sandbox:!native,
        contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,disableBlinkFeatures:'WebGPU',
        additionalArguments:nativePreload?['--kawaikara-native-preload='+JSON.stringify(nativePreload)]:[],
    }});
    const errors=[];
    win.webContents.on('console-message',event=>{if(event.level==='error') errors.push(event.message);});
    win.webContents.on('preload-error',(_event,_path,error)=>errors.push(error.message));
    if(native){
        mpv=declaration.create(createNativeRuntimeContext(declaration,{getView:()=>({webContents:win.webContents}),isPictureInPicture:()=>false,replaceView:async()=>false},{warn(){},error(){}}, registered.resourceRoot));
        mpv.attach(win.webContents.id);
    }
    const local={localDocument:document,localProviderId:'kawaikara.video',localView:{webContents:win.webContents}};
    const viewerRuntime={localView:local,viewer:{isAppFullScreen:()=>false},site:{}};
    dispose=connectProviderViewIpc({viewerRuntime,sites:{},preferences,services:[service]});
    provider=new registered.constructor({viewer:{loadURL:async relative=>{
        assert.equal(relative,'Renderer/index.html');service.onPresent(false);
        await win.loadFile(await resolveProviderDocument(registered.resourceRoot,relative));
    }}});
    assert.equal(await service.openFiles('open-local-video',[clip]),true);
    const state = native
        ? `(() => { const p=document.querySelector('mpv-video'); return p ? { time: p.currentTime, status: p.status } : null; })()`
        : `(() => { const p=document.querySelector('video'); return p ? {time:p.currentTime,paused:p.paused} : null; })()`;
    let playing;
    for (let i = 0; i < 70; i++) {
        playing = await win.webContents.executeJavaScript(state);
        if (playing?.time > 0.1) break;
        await wait(100);
    }
    assert.ok(playing?.time > 0.1, JSON.stringify({ playing, errors, text: await win.webContents.executeJavaScript('document.body.innerText') }));
    // Exercise the host-delivered semantic action through the new shared event envelope.
    win.webContents.send('kawaikara:provider-view:event', 'playbackToggleRequested');
    await wait(200);
    const paused = await win.webContents.executeJavaScript(state);
    if (native) assert.equal(paused.status, 'Paused'); else assert.equal(paused.paused, true);
    // The same player also accepts native DOM input through the shared SDK.
    await win.webContents.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', {key:' ',code:'Space',bubbles:true,cancelable:true})); void 0`);
    await wait(200);
    const resumed = await win.webContents.executeJavaScript(state);
    if (native) assert.equal(resumed.status, 'Playing'); else assert.equal(resumed.paused, false);
    // Exercise the emitted renderer, DOM shortcut handler and real backend together.
    win.webContents.send('kawaikara:provider-view:event', 'playbackToggleRequested');
    await wait(200);
    const timelineState = () => win.webContents.executeJavaScript(`({
        value: Number(document.querySelector('.video-progress').value),
        actual: document.querySelector('${native ? 'mpv-video' : 'video'}').currentTime,
        status: ${native ? "document.querySelector('mpv-video').status" : "document.querySelector('video').paused ? 'Paused' : 'Playing'"}
    })`);
    const press = (key, count = 1) => win.webContents.executeJavaScript(`(() => {
        for(let i=0;i<${count};i++) window.dispatchEvent(new KeyboardEvent('keydown', {
            key:'${key}',code:'${key}',repeat:i>0,bubbles:true,cancelable:true
        }));
    })()`);
    // Chromium advances compositor animations only on a presented surface.
    win.showInactive();
    let origin = await timelineState();
    async function settle(expected) {
        let position;
        for (let i=0; i<80; i++) {
            position = await timelineState();
            if(Math.abs(position.actual-expected)<0.2 && Math.abs(position.value-expected)<0.2) return position;
            await wait(40);
        }
        assert.fail(JSON.stringify({expected,position}));
    }
    await win.webContents.executeJavaScript(`window.seekSamples=[]; window.thumbSamples=[];
        window.seekSampler=setInterval(()=>{
            window.seekSamples.push(Number(document.querySelector('.video-progress').value));
            window.thumbSamples.push(parseFloat(getComputedStyle(document.querySelector('.video-timeline-track'),'::after').left));
        },10); void 0`);
    await press('ArrowRight', 3);
    let sought = await settle(origin.value+30);
    assert.equal(sought.status,'Paused');
    await wait(200);
    const forward = await win.webContents.executeJavaScript('window.seekSamples.splice(0)');
    for(let i=1;i<forward.length;i++) assert.ok(forward[i]>=forward[i-1]-0.05, 'Forward seek bounced: '+JSON.stringify(forward));
    const visual = await win.webContents.executeJavaScript('window.thumbSamples.splice(0)');
    for(let i=1;i<visual.length;i++) assert.ok(visual[i]>=visual[i-1]-0.1, 'Animated thumb bounced: '+JSON.stringify(visual));
    assert.ok(new Set(visual.map(x=>x.toFixed(1))).size>2, 'Thumb must animate through intermediate positions: '+JSON.stringify(visual));
    await press('ArrowLeft', 2);
    sought = await settle(origin.value+10);
    assert.equal(sought.status,'Paused');
    await wait(200);
    const backward = await win.webContents.executeJavaScript('window.seekSamples.splice(0)');
    for(let i=1;i<backward.length;i++) assert.ok(backward[i]<=backward[i-1]+0.05, 'Backward seek bounced: '+JSON.stringify(backward));
    const reverseVisual = await win.webContents.executeJavaScript('window.thumbSamples.splice(0)');
    for(let i=1;i<reverseVisual.length;i++) assert.ok(reverseVisual[i]<=reverseVisual[i-1]+0.1, 'Animated reverse thumb bounced: '+JSON.stringify(reverseVisual));
    await press('ArrowLeft', 10);
    await settle(0);
    await win.webContents.executeJavaScript('clearInterval(window.seekSampler); void 0');
    // Same visual geometry and animation policy for both OS/backend paths.
    const animation = await win.webContents.executeJavaScript(`(() => {
        const track=document.querySelector('.video-timeline-track');
        const thumb=getComputedStyle(track,'::after');
        const fill=getComputedStyle(track,'::before');
        return {thumb:thumb.transitionDuration,fill:fill.transitionDuration};
    })()`);
    assert.equal(animation.thumb,'0.16s');
    assert.equal(animation.fill,animation.thumb);
    console.log('PASS repeated arrow seeks, monotonic playhead, paused-state preservation and start boundary', {native, origin});
    assert.equal(errors.length, 0, errors.join('\n'));
    console.log(`PASS emitted Video Provider ${native ? 'mpv' : 'Chromium'} playback, host pause event and SDK Space resume`);
}
run().then(() => finish(0), error => { console.error(error); finish(1); });
async function finish(code) {
    clearTimeout(timeout);
    dispose?.();
    if (mpv) await mpv.dispose().catch(() => {});
    win?.destroy();
    app.exit(code);
}
