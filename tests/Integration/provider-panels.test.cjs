const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs/promises');
const path = require('node:path');
const Module = require('node:module');
const { buildSync } = require('esbuild');
const { createTestTempDirectory, projectRoot } = require('../Helpers/Paths.cjs');
const file = path.join(projectRoot, 'src/Main/Functional/ProviderView/ProviderPanels.ts');
const loaded = new Module(file, module);
loaded.paths = module.paths;
loaded.require = id => id === 'electron' ? { protocol: {} } : Module.prototype.require.call(loaded, id);
loaded._compile(buildSync({entryPoints:[file],bundle:true,write:false,platform:'node',format:'cjs',external:['electron']}).outputFiles[0].text,file);
const { ProviderPanels } = loaded.exports;

async function fixture() {
    const directory = createTestTempDirectory('panel-boundaries');
    const root = path.join(directory,'provider');
    await fs.mkdir(root);
    await fs.writeFile(path.join(root,'index.html'),'<h1>Panel</h1>');
    await fs.writeFile(path.join(root,'asset.js'),'window.fixture=true;');
    await fs.writeFile(path.join(root,'secret.node'),'native binary');
    await fs.writeFile(path.join(directory,'outside.html'),'secret');
    await fs.symlink(path.join(directory,'outside.html'),path.join(root,'escape.html'));
    let handler;
    const event = {sender:{id:1,session:{protocol:{
        handle(_scheme,fn){handler=fn;},
        unhandle(){handler=undefined;},
    }}}};
    const state={owner:{},entry:'index.html',enabled:true,invoke:async (_source,_id,_method,args)=>args};
    const host=new ProviderPanels(
        request=>request===event,
        (id,panel)=>id==='example'&&panel==='provider:example:main'&&state.enabled
            ?{owner:state.owner,providerId:id,panelId:panel,root,entry:state.entry}:undefined,
        (...args)=>state.invoke(...args),
    );
    return {host,state,event,resource:request=>handler(request),root};
}

test('document grants confine resources, reject foreign callers and revoke on close or replacement',async t=>{
    const f=await fixture();t.after(()=>f.host.dispose());
    const grant=await f.host.open(f.event,'example','provider:example:main');
    const base=new URL('.',grant.url).href;
    assert.equal((await f.resource(new Request(grant.url))).status,200);
    assert.equal((await f.resource(new Request(base+'asset.js'))).headers.get('content-type'),'text/javascript');
    for(const name of ['escape.html','secret.node','%2e%2e%2foutside.html','missing.js']) {
        assert.notEqual((await f.resource(new Request(base+name))).status,200,name);
    }
    await assert.rejects(()=>f.host.open({},'example','provider:example:main'),/authorized/);
    await assert.rejects(()=>f.host.open(f.event,'other','provider:other:main'),/unavailable/);
    await assert.rejects(()=>f.host.request({},grant.token,'echo',[]),/authorized/);
    await assert.rejects(()=>f.host.request(f.event,grant.token,'__proto__',[]),/Invalid/);
    await assert.rejects(()=>f.host.request(f.event,grant.token,'echo',['x'.repeat(1_048_577)]),/large/);
    assert.deepEqual(await f.host.request(f.event,grant.token,'echo',['hello']),['hello']);
    f.state.owner={};
    await assert.rejects(()=>f.host.request(f.event,grant.token,'echo',[]),/authorized/);
    assert.equal((await f.resource(new Request(grant.url))).status,403);
    const next=await f.host.open(f.event,'example','provider:example:main');
    f.host.close(f.event,next.token);
    f.host.close(f.event,next.token);
    assert.equal((await f.resource(new Request(next.url))).status,403);
    await assert.rejects(()=>f.host.request(f.event,next.token,'echo',[]),/authorized/);
});

test('document entry rejects traversal and pending results cannot cross mount retirement',async t=>{
    const f=await fixture();t.after(()=>f.host.dispose());
    for(const entry of ['../outside.html','escape.html','https://example.com/index.html','asset.js']) {
        f.state.entry=entry;
        await assert.rejects(()=>f.host.open(f.event,'example','provider:example:main'));
    }
    f.state.entry='index.html';
    const grant=await f.host.open(f.event,'example','provider:example:main');
    let complete;
    f.state.invoke=()=>new Promise(resolve=>{complete=resolve;});
    const pending=f.host.request(f.event,grant.token,'echo',[]);
    f.host.close(f.event,grant.token);
    complete('late result');
    await assert.rejects(()=>pending,/closed/);
});

test('the application renderer has no static Video panel registration or styles',async()=>{
    const source=await fs.readFile(path.join(projectRoot,'src/Renderer/View/Menu/PluginViewHost.tsx'),'utf8');
    assert.doesNotMatch(source,/BUILTIN_PANELS|builtin-sites|video-library|VideoLibrary/);
    const css=await fs.readFile(path.join(projectRoot,'src/Renderer/Styles/Overlay.css'),'utf8');
    assert.doesNotMatch(css,/video-library-|video-folder-context-menu|\.video-thumbnail/);
});
