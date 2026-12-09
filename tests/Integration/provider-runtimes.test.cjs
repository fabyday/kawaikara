const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs/promises');
const path = require('node:path');
const Module = require('node:module');
const { buildSync } = require('esbuild');
const { createBuildDefinitions } = require('../../scripts/lib/build-definitions.cjs');
const { getTestTempRoot } = require('../Helpers/Paths.cjs');
const root = path.resolve(__dirname, '../..');
const filename = path.join(root, 'dist/main/runtime-fixture.cjs');
const fixture = new Module(filename, module);
fixture.paths = module.paths;
const originalRequire = fixture.require.bind(fixture);
fixture.require = id => id === 'electron' ? {
    app: {getLocale:()=> 'en-US',getPath:()=>root,isPackaged:false,isHardwareAccelerationEnabled:()=>true},
    nativeImage: {createThumbnailFromPath:async()=>({isEmpty:()=>true})},
} : originalRequire(id);
fixture._compile(buildSync({stdin:{resolveDir:root,loader:'ts',contents:`
export { ProviderRuntimes } from './src/Main/Functional/ProviderView/ProviderRuntimes';
export { createProviderRuntimeContext } from './src/Main/Functional/ProviderView/ProviderRuntimeContext';
export { approvedNativeDeclaration, createNativeRuntimeContext, resolveNativePreload } from './src/Main/Functional/ProviderView/NativeRuntimeHost';
export { PreferenceManager } from './src/Main/Manager/PreferenceManager';
export { loadBundledPackages } from './src/Main/Functional/Bundle/BundledPackages';
export { prepareBundleRegistration } from './src/Main/Functional/Bundle/Provider/ProviderRegistration';
`},bundle:true,write:false,platform:'node',format:'cjs',external:['electron'],define:createBuildDefinitions(root,{})}).outputFiles[0].text,filename);
const {ProviderRuntimes,createProviderRuntimeContext,approvedNativeDeclaration,createNativeRuntimeContext,resolveNativePreload,PreferenceManager,loadBundledPackages,prepareBundleRegistration}=fixture.exports;
const tick = () => new Promise(setImmediate);
const deferred = () => {let resolve; const promise = new Promise(done=>{resolve=done;}); return {promise,resolve};};
function registration(create){return {providerId:'test.local',owner:{},permissions:[],create};}

test('concurrent surfaces share initialization and retained operations are revoked on removal', async()=>{
    const gate=deferred();let created=0,disposed=0;
    let source=registration(async()=>{created++;await gate.promise;return {methods:{ping:{run:()=>42}},dispose(){disposed++;}};});
    const services=[];
    const host=new ProviderRuntimes(()=>source,async()=>({}),services);
    const first=host.ensure(source.providerId),second=host.ensure(source.providerId);
    await tick();assert.equal(created,1);gate.resolve();
    const [a,b]=await Promise.all([first,second]);assert.equal(a,b);assert.equal(services.length,1);
    assert.equal(await a.methods.ping.run({viewId:1,audience:'panel'}),42);
    source=undefined;await host.release('test.local');
    assert.equal(disposed,1);assert.equal(services.length,0);
    await assert.rejects(a.methods.ping.run({viewId:1,audience:'panel'}),/retired/);
    await host.dispose();assert.equal(disposed,1);
});

test('replacement drains the old factory and detach before publishing exactly one new owner',async()=>{
    const factory=deferred(),detach=deferred();let disposed=0,nextCreated=0;
    let source=registration(async()=>{await factory.promise;return {methods:{},dispose(){disposed++;}};});
    const services=[];
    const host=new ProviderRuntimes(()=>source,async()=>({}),services,()=>detach.promise);
    const old=assert.rejects(host.ensure('test.local'),/retired/);await tick();
    source=registration(async()=>{nextCreated++;return {methods:{}};});
    const a=host.ensure('test.local'),b=host.ensure('test.local');
    factory.resolve();await old;assert.equal(disposed,1);assert.equal(nextCreated,0);
    detach.resolve();const values=await Promise.all([a,b]);assert.equal(values[0],values[1]);assert.equal(nextCreated,1);assert.equal(services.length,1);
    await host.dispose();
});

test('failed detach still disposes domain resources, and failed initialization remains retryable',async()=>{
    let attempts=0,disposed=0;
    const source=registration(async()=>{if(++attempts===1)throw Error('initialization failed');return {methods:{},dispose(){disposed++;}};});
    const services=[];
    const host=new ProviderRuntimes(()=>source,async()=>({}),services,async()=>{throw Error('detach failed');});
    await assert.rejects(host.ensure('test.local'),/initialization failed/);assert.equal(services.length,0);
    await host.ensure('test.local');await assert.rejects(host.release('test.local'),/retirement failed/);
    assert.equal(disposed,1);assert.equal(services.length,0);await host.dispose();
});

test('native declarations require both grants and cannot turn Node or Electron into native packages',()=>{
    for(const modules of [['fs'],['node:fs'],['electron'],['../escape']])
        assert.throws(()=>approvedNativeDeclaration({native:{modules},permissions:['internal-view','native-modules']}));
    assert.throws(()=>approvedNativeDeclaration({native:{modules:['example-addon']},permissions:['internal-view']}),/grants/);
    assert.ok(approvedNativeDeclaration({native:{modules:['example-addon']},permissions:['internal-view','native-modules']}));
});

test('packaged Provider owns settings/library migration through revocable namespaced capabilities',async(t)=>{
    const directory=await fs.mkdtemp(path.join(getTestTempRoot(),'runtime-storage-'));
    t.after(()=>fs.rm(directory,{recursive:true,force:true}));
    const preferencesFile=path.join(directory,'preferences.json');
    await fs.writeFile(preferencesFile,JSON.stringify({videoSeekSeconds:37,videoVolume:41,providerSettings:{other:{enabled:true}}}));
    const oldLibrary=JSON.stringify({locations:[],recentFolders:[],recentVideos:[]});
    await fs.writeFile(path.join(directory,'video-library.json'),oldLibrary);
    const preferences=new PreferenceManager(preferencesFile);await preferences.load();
    await preferences.update({appTheme:'light'});
    assert.equal(JSON.parse(await fs.readFile(preferencesFile,'utf8')).videoSeekSeconds,37);
    assert.equal(preferences.get().videoSeekSeconds,undefined);
    const [bundle]=await loadBundledPackages(['@kawaikara/builtin-sites']);
    const installed=prepareBundleRegistration(bundle,{sites:new Map(),bundles:new Map(),plugins:new Map(),browserProfiles:new Map()});
    const video=installed.providers.find(item=>item.metadata.id==='kawaikara.video');
    assert.equal(typeof video.constructor.createRuntime,'function');
    let live=true;
    const check=()=>{if(!live)throw Error('revoked');};
    const hosts={dataDirectory:directory,preferences,sites:{isCurrentSite:()=>false},viewer:{localView:{},viewer:{hideOverlay(){}}}};
    const source={providerId:video.metadata.id,owner:video,permissions:video.metadata.permissions,create:video.constructor.createRuntime};
    const context=await createProviderRuntimeContext(source,hosts,check,check);
    const runtime=await source.create(context);assert.ok(runtime.methods.librarySnapshot);
    assert.equal(preferences.get().providerSettings['kawaikara.video'].seekSeconds,37);
    assert.equal(preferences.get().providerSettings['kawaikara.video'].volume,41);
    assert.deepEqual(preferences.get().providerSettings.other,{enabled:true});
    const owned=path.join(context.storage.directory,'video-library.json');
    assert.equal(await fs.readFile(owned,'utf8'),oldLibrary);
    await fs.writeFile(owned,'owner data');await context.storage.importLegacyFile('video-library.json');
    assert.equal(await fs.readFile(owned,'utf8'),'owner data');
    await assert.rejects(context.storage.importLegacyFile('../preferences.json'));
    const denied=await createProviderRuntimeContext({...source,providerId:'other',permissions:[]},hosts,check,check);
    assert.throws(()=>denied.storage.directory,/permission/);
    assert.throws(()=>denied.localView.activeViewId(),/permission/);
    live=false;assert.throws(()=>context.settings.get(),/revoked/);await assert.rejects(context.settings.update({volume:10}),/revoked/);
    await runtime.dispose?.();
});


test('native dependencies resolve from the installed Provider without a host-specific import',async(t)=>{
    const directory=await fs.mkdtemp(path.join(getTestTempRoot(),'runtime-native-'));
    t.after(()=>fs.rm(directory,{recursive:true,force:true}));
    const dependency=path.join(directory,'node_modules/example-addon');
    await fs.mkdir(dependency,{recursive:true});
    await fs.writeFile(path.join(dependency,'package.json'),JSON.stringify({name:'example-addon',main:'index.cjs'}));
    await fs.writeFile(path.join(dependency,'index.cjs'),'module.exports={identity:"owned-dependency"};');
    const declaration={modules:['example-addon'],preload:{module:'example-addon',export:'setup'}};
    const context=createNativeRuntimeContext(declaration,{}, {}, directory);
    assert.equal(context.loadModule('example-addon').identity,'owned-dependency');
    assert.equal(resolveNativePreload(declaration,directory).path,path.join(dependency,'index.cjs'));
    for(const name of ['electron','node:fs','fs','other-addon','example-addon/../../escape'])
        assert.throws(()=>context.loadModule(name));
});


test('retry waits for failed factory resource cleanup before starting a successor',async()=>{
    const cleanup=deferred();let calls=0;
    const source=registration(async()=>++calls===1
        ? {methods:{invalid:{run:42}},dispose:()=>cleanup.promise}
        : {methods:{}});
    const host=new ProviderRuntimes(()=>source,async()=>({}),[]);
    const first=assert.rejects(host.ensure('test.local'),/operation/);await tick();
    const retry=host.ensure('test.local');await tick();assert.equal(calls,1);
    cleanup.resolve();await first;await retry;assert.equal(calls,2);await host.dispose();
});
