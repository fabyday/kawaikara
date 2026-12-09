// Tests consume the same manifest-based loader as application startup.
const path = require('node:path');
const Module = require('node:module');
const { buildSync } = require('esbuild');
const root = path.resolve(__dirname, '../..');
const filename = path.join(root, 'dist/main/bundled-test-loader.cjs');
const fixture = new Module(filename, module);
fixture.paths = module.paths;
const external = fixture.require.bind(fixture);
fixture.require = name => name === 'electron' ? {app:{getLocale:()=> 'en-US'}} : external(name);
fixture._compile(buildSync({stdin:{resolveDir:root,contents:`export {loadBundledPackages} from './src/Main/Functional/Bundle/BundledPackages';`,loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs',external:['electron','@kawaikara/site-api']}).outputFiles[0].text,filename);
exports.loadBundledFixture = () => fixture.exports.loadBundledPackages(['@kawaikara/builtin-sites']);
// A relocated archive is loaded without any package entry barrel or installed bridge files.
const runtimeFile=path.join(root,'src/Main/Functional/Bundle/BundleRuntime.ts');
const runtime=new Module(runtimeFile,module);runtime.paths=module.paths;runtime.require=fixture.require;
runtime._compile(buildSync({entryPoints:[runtimeFile],bundle:true,write:false,platform:'node',format:'cjs',external:['electron','@kawaikara/site-api']}).outputFiles[0].text,runtimeFile);
exports.bundleRuntime=runtime.exports;
exports.loadBundleDirectory=async directory=>runtime.exports.loadBundleDefinition(await runtime.exports.inspectBundle(directory,await runtime.exports.readBundleManifest(directory)));
