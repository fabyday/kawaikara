// Actual sandboxed preload + scoped broker, using isolated fixture documents only.
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { buildSync } = require('esbuild');
const { getTestTempRoot } = require('../Helpers/Paths.cjs');
const root = path.resolve(__dirname, '../..');
const profile = fs.mkdtempSync(path.join(getTestTempRoot(), 'provider-view-'));
app.setPath('userData', profile);
if (process.platform === 'darwin') app.setActivationPolicy('accessory');
const watchdog = setTimeout(() => { console.error('Provider view fixture timed out'); app.exit(1); }, 20000);
const loaded = new Module(path.join(root, 'dist/main/provider-view-fixture.cjs'), module);
loaded.paths = module.paths;
loaded._compile(buildSync({
    stdin: { resolveDir: root, loader: 'ts', contents: `export { connectProviderViewIpc } from './src/Main/Functional/IPC/ProviderViewIpc'; export { PROVIDER_VIEW_CHANNELS } from './src/Common/ProviderViewChannels';` },
    bundle: true, write: false, platform: 'node', format: 'cjs', external: ['electron'],
}).outputFiles[0].text, path.join(root, 'dist/main/provider-view-fixture.cjs'));
const { connectProviderViewIpc, PROVIDER_VIEW_CHANNELS } = loaded.exports;
let first, second, dispose;
async function run() {
    await app.whenReady();
    const document = path.join(profile, 'index.html');
    fs.writeFileSync(document, '<!doctype html><title>Provider fixture</title><p>Local view</p>');
    const options = { show: false, webPreferences: { preload: path.join(root, 'dist/preload/provider.js'), sandbox: true, contextIsolation: true, nodeIntegration: false } };
    first = new BrowserWindow(options);
    second = new BrowserWindow(options);
    const local = { localDocument: document, localProviderId: 'test.example', localView: { webContents: first.webContents } };
    dispose = connectProviderViewIpc({
        viewerRuntime: { localView: local, viewer: {}, site: {} },
        preferences: {}, services: [],
        sites: { handleViewRequest: async (id, method, args) => {
            assert.equal(id, 'test.example');
            if (method !== 'echo') throw new Error('Unknown operation');
            return { value: args[0] };
        } },
    });
    await first.loadFile(document);
    assert.deepEqual(await first.webContents.executeJavaScript(`({ node: typeof require, ipc: typeof window.ipcRenderer, bridge: typeof window.kawaikaraProvider.request, native: typeof window.mpv })`),
        { node: 'undefined', ipc: 'undefined', bridge: 'function', native: 'undefined' });
    assert.deepEqual(await first.webContents.executeJavaScript(`window.kawaikaraProvider.request('echo', 'hello')`), { value: 'hello' });
    await first.webContents.executeJavaScript(`window.received = []; window.stopEvent = window.kawaikaraProvider.on('refresh', value => window.received.push(value)); void 0;`);
    first.webContents.send(PROVIDER_VIEW_CHANNELS.event, 'refresh', 42);
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.deepEqual(await first.webContents.executeJavaScript('window.received'), [42]);
    await first.webContents.executeJavaScript('window.stopEvent()');
    first.webContents.send(PROVIDER_VIEW_CHANNELS.event, 'refresh', 43);
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.deepEqual(await first.webContents.executeJavaScript('window.received'), [42]);
    await second.loadFile(document);
    assert.match(await second.webContents.executeJavaScript(`window.kawaikaraProvider.request('echo', 'foreign').then(() => 'allowed', error => error.message)`), /not authorized/);
    const other = path.join(profile, 'other.html');
    fs.writeFileSync(other, '<!doctype html><p>Different document</p>');
    await first.loadFile(other);
    assert.match(await first.webContents.executeJavaScript(`window.kawaikaraProvider.request('echo', 'navigated').then(() => 'allowed', error => error.message)`), /not authorized/);
    console.log('PASS sandboxed local Provider client, scoped calls, events, foreign and navigated sender rejection');
}
run().then(() => finish(0), error => { console.error(error); finish(1); });
function finish(code) {
    clearTimeout(watchdog);
    dispose?.();
    first?.destroy(); second?.destroy();
    app.exit(code);
}
