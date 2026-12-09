const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs/promises');
const path=require('node:path');
const {getTestTempRoot}=require('../Helpers/Paths.cjs');
const {loadBundleDirectory,bundleRuntime}=require('../Helpers/BundledFixture.cjs');
const api=require('@kawaikara/site-api');

test('relocated built-in archive loads every declared entry through Site API without a root barrel or global bridge',async t=>{
 const directory=await fs.mkdtemp(path.join(getTestTempRoot(),'bundle-isolation-'));
 t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 await fs.cp(path.dirname(require.resolve('@kawaikara/builtin-sites')),directory,{recursive:true});
 assert.equal(JSON.parse(await fs.readFile(path.join(directory,'manifest.json'),'utf8')).providers.length,18);
 await assert.rejects(fs.access(path.join(directory,'Index.js')));
 const definition=await loadBundleDirectory(directory);
 assert.equal(definition.providers.length,18);
 assert.equal(definition.providers.flatMap(provider=>provider.plugins).length,7);
 for(const provider of definition.providers){
  assert.ok(api.getProviderMetadata(provider.provider),provider.manifest.id);
  for(const plugin of provider.plugins)assert.ok(api.getPluginMetadata(plugin.plugin),plugin.manifest.id);
 }
 assert.equal(globalThis.__kawaikaraSiteApiV1,undefined);
 await assert.rejects(fs.access(path.join(directory,'node_modules/@kawaikara/site-api')));
 const video=definition.providers.find(provider=>provider.manifest.id==='kawaikara.video');
 assert.equal(typeof video.provider.createRuntime,'function');
});

test('Plugin and update resolver loaders reject undeclared Node/Electron and cross-Bundle imports',async t=>{
 const directory=await fs.mkdtemp(path.join(getTestTempRoot(),'bundle-loader-policy-'));
 t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const owned=path.join(directory,'owned');await fs.mkdir(owned);
 const entry=path.join(owned,'entry.cjs');
 await fs.writeFile(path.join(directory,'outside.cjs'),'module.exports=()=>42');
 for(const specifier of ['electron','node:fs','../outside.cjs']){
  await fs.writeFile(entry,`module.exports = require(${JSON.stringify(specifier)});`);
  assert.throws(()=>bundleRuntime.loadConstructor(entry,'plugin'),/not granted|escapes/);
  assert.throws(()=>bundleRuntime.loadUpdateResolver(entry),/not granted|escapes/);
 }
 await fs.writeFile(entry,"const api=require('@kawaikara/site-api'); module.exports=()=>typeof api.AbstractProvider;");
 assert.equal(bundleRuntime.loadUpdateResolver(entry)(),'function');
});
