const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { buildSync } = require('esbuild');
const { createTestTempDirectory, projectRoot: root } = require('../Helpers/Paths.cjs');
const profile = createTestTempDirectory('provider-panel');
app.setPath('userData', profile);
app.disableHardwareAcceleration();
if (process.platform === 'darwin') app.setActivationPolicy('accessory');
const deadline = setTimeout(() => { console.error('Panel fixture timed out'); app.exit(1); }, 30000);
for (const name of ['main', 'renderer', 'provider']) fs.mkdirSync(path.join(profile, name), { recursive: true });
function bundle(contents, platform='browser', loader='tsx') {
    return buildSync({stdin:{resolveDir:root,loader,contents},bundle:true,jsx:'automatic',platform,format:platform==='node'?'cjs':'iife',external:platform==='node'?['electron']:[],write:false}).outputFiles[0].text;
}
const moduleFile = path.join(profile, 'main/fixture.cjs');
const loaded = new Module(moduleFile, module);
loaded.paths = module.paths;
loaded._compile(bundle([
    "export { connectProviderViewIpc } from './src/Main/Functional/IPC/ProviderViewIpc';",
    "export { registerProviderPanelScheme } from './src/Main/Functional/ProviderView/ProviderPanels';",
    "export { PROVIDER_VIEW_CHANNELS } from './src/Common/ProviderViewChannels';",
].join('\n'), 'node'), moduleFile);
const { connectProviderViewIpc, registerProviderPanelScheme, PROVIDER_VIEW_CHANNELS } = loaded.exports;
registerProviderPanelScheme();
const preload = path.join(profile, 'preload.cjs');
fs.writeFileSync(preload, [
    "const { contextBridge, ipcRenderer } = require('electron');",
    'const c='+JSON.stringify(PROVIDER_VIEW_CHANNELS)+';',
    "contextBridge.exposeInMainWorld('kawaikara', {providerPanels:{",
    'open:(id,panel)=>ipcRenderer.invoke(c.panelOpen,id,panel),',
    'request:(token,method,args)=>ipcRenderer.invoke(c.panelRequest,token,method,args),',
    'close:token=>ipcRenderer.invoke(c.panelClose,token)}});',
].join('\n'));
const fixtureScript=bundle([
    "import { createRoot } from 'react-dom/client';",
    "import { ProviderDocumentPanel } from './src/Renderer/View/Menu/ProviderDocumentPanel';",
    "const root=createRoot(document.getElementById('root'));",
    'window.errors=[]; const onError=message=>window.errors.push(message);',
    "window.mount=(providerId='example',theme='dark',locale='ko-KR')=>root.render(",
    "<ProviderDocumentPanel providerId={providerId} panelId={'provider:'+providerId+':library'}",
    'title="Library" theme={theme} locale={locale} refreshKey={0} onError={onError}/>);',
    'window.unmount=()=>root.render(null); window.mount();',
].join('\n'));
fs.writeFileSync(path.join(profile,'renderer/index.html'), '<!doctype html><style>html,body,#root{margin:0;width:100%;height:100%}iframe{border:0;width:100%;height:100%}</style><div id="root"></div><script src="fixture.js"></script>');
fs.writeFileSync(path.join(profile,'renderer/fixture.js'),fixtureScript);
const sdkScript=bundle([
    "import { connectProviderPanel } from '@kawaikara/site-api';",
    'connectProviderPanel().then(async client=>{',
    "window.client=client;window.result=await client.request('echo','hello');window.context=client.context;",
    'try{window.parent.document.body;window.parentReadable=true;}catch{window.parentReadable=false;}',
    'window.ready=true;});',
].join('\n'));
fs.writeFileSync(path.join(profile,'provider/index.html'), '<!doctype html><link rel="stylesheet" href="style.css"><h1>Example</h1><script src="index.js"></script>');
fs.writeFileSync(path.join(profile,'provider/index.js'),sdkScript);
fs.writeFileSync(path.join(profile,'provider/style.css'),'h1 { color:rgb(100, 20, 30); }');
let win,dispose,owner={};
const calls=[];
const snapshot={locations:[],favoriteFolders:[],recentFolders:[{name:'Fixture Videos',path:'/fixture/videos',pinned:true,lastOpenedAt:'2026-01-01'}],recentVideos:[]};
const until=async fn=>{for(let i=0;i<150;i++){if(await fn())return;await new Promise(r=>setTimeout(r,30));}throw new Error('Condition did not settle');};
async function run(){
    await app.whenReady();
    win=new BrowserWindow({width:700,height:520,show:false,webPreferences:{preload,sandbox:true,contextIsolation:true,nodeIntegration:false}});
    const contents=win.webContents;
    contents.on('console-message',(_e,_level,message)=>{if(/Refused|Error|failed/i.test(message))console.log(message);});
    const sources=id=>id==='example'?{root:path.join(profile,'provider'),entry:'index.html'}:id==='kawaikara.video'?{root:path.join(root,'packages/builtin-sites/dist/Providers/Video'),entry:'Panels/Library/index.html'}:undefined;
    dispose=connectProviderViewIpc({
        viewerRuntime:{viewer:{overlaySurface:{webContents:contents}},localView:{},site:{}},
        preferences:{},services:[{providerId:'kawaikara.video',methods:{
            librarySnapshot:{audience:'both',run:()=>snapshot},
            openLibraryItem:{audience:'both',run:(_caller,item)=>{calls.push(item);}},
            secret:{run:()=>{throw new Error('Panel must not call playback-only operation');}},
        }}],
        sites:{
            getPanelSource(id,panelId){const source=sources(id);return source&&panelId==='provider:'+id+':library'?{...source,providerId:id,panelId,owner}:undefined;},
            handleViewRequest:async(id,method,args)=>{if(id!=='example'||method!=='echo')throw new Error('Unknown operation');return {value:args[0]};},
        },
    });
    await win.loadFile(path.join(profile,'renderer/index.html'));
    let child;
    await until(async()=>{child=contents.mainFrame.frames[0];return child&&await child.executeJavaScript('window.ready===true');});
    assert.deepEqual(await child.executeJavaScript('result'),{value:'hello'});
    assert.deepEqual(await child.executeJavaScript('context'),{locale:'ko-KR',theme:'dark',platform:process.platform});
    assert.equal(await child.executeJavaScript('parentReadable'),false);
    assert.equal(await child.executeJavaScript('typeof require'),'undefined');
    assert.equal(await child.executeJavaScript('typeof window.kawaikara'),'undefined');
    assert.equal(await child.executeJavaScript("getComputedStyle(document.querySelector('h1')).color"),'rgb(100, 20, 30)');
    assert.match(await contents.executeJavaScript("window.kawaikara.providerPanels.open('example','provider:example:missing').then(()=>'',e=>e.message)"),/unavailable/);
    const oldUrl=child.url;
    owner={};
    assert.match(await child.executeJavaScript("client.request('echo','stale').then(()=>'',e=>e.message)"),/not authorized/);
    assert.equal((await contents.session.fetch(oldUrl)).status,403);
    await contents.executeJavaScript("window.mount('kawaikara.video','light','ko-KR')");
    await until(async()=>{child=contents.mainFrame.frames[0];return child&&await child.executeJavaScript("document.querySelector('.video-library-folder-card')!==null");});
    assert.equal(await child.executeJavaScript("document.documentElement.classList.contains('kawai-theme-light')"),true);
    assert.match(await child.executeJavaScript('document.body.innerText'),/Fixture Videos/);
    assert.doesNotMatch(await child.executeJavaScript('document.body.innerText'),/%[a-z.]+%/);
    const bounds=await child.executeJavaScript("(()=>{const r=document.querySelector('.video-library-menu-panel').getBoundingClientRect();return {width:r.width,height:r.height,viewport:innerWidth};})()");
    assert.equal(bounds.width,bounds.viewport);
    fs.writeFileSync(path.join(profile,'library-panel.png'),(await contents.capturePage()).toPNG());
    await child.executeJavaScript("document.querySelector('.video-library-folder-card').click()");
    await until(()=>calls.length===1);
    assert.equal(calls[0],'/fixture/videos');
    const token=new URL(child.url).hostname;
    assert.match(await contents.executeJavaScript("window.kawaikara.providerPanels.request("+JSON.stringify(token)+",'secret',[]).then(()=>'',e=>e.message)"),/not available/);
    await contents.executeJavaScript("window.mount('kawaikara.video','dark','en-US')");
    await until(async()=>{child=contents.mainFrame.frames[0];return child&&await child.executeJavaScript("document.querySelector('.video-library-folder-card')!==null && !document.documentElement.classList.contains('kawai-theme-light')");});
    assert.match(await child.executeJavaScript('document.body.innerText'), /Recent local/);
    const foreground=await child.executeJavaScript("getComputedStyle(document.querySelector('h2')).color");
    assert.ok(Number(foreground.match(/[0-9.]+/)[0]) > (foreground.startsWith('oklch') ? 0.7 : 180), foreground);
    fs.writeFileSync(path.join(profile,'library-panel-dark.png'),(await contents.capturePage()).toPNG());
    const videoUrl=child.url;
    await contents.executeJavaScript('window.unmount()');
    await until(async()=>contents.mainFrame.frames.length===0);
    assert.equal((await contents.session.fetch(videoUrl)).status,403);
    assert.deepEqual(await contents.executeJavaScript('errors'),[]);
    console.log('PASS isolated Provider/Video HTML: scoped RPC, locale/theme, CSS, library click, replacement and close revocation');
    console.log('SCREENSHOT '+path.join(profile,'library-panel.png'));
}
run().then(()=>finish(0),error=>{console.error(error);finish(1);});
function finish(code){clearTimeout(deadline);dispose?.();win?.destroy();app.exit(code);}
