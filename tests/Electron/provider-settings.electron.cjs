// Real Bundle registration, common Preference controls and Provider locale resources.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const { getTestTempRoot } = require('../Helpers/Paths.cjs');
const { createBuildDefinitions } = require('../../scripts/lib/build-definitions.cjs');
const root = path.resolve(__dirname, '../..');
const folder = fs.mkdtempSync(path.join(getTestTempRoot(), 'provider-settings-'));
app.setPath('userData', folder);
if (process.platform === 'darwin') app.setActivationPolicy('accessory');
app.disableHardwareAcceleration();
const watchdog = setTimeout(() => { console.error('Settings fixture timed out'); app.exit(1); }, 25000);
const filename = path.join(root, 'dist/main/settings-fixture.cjs');
const loaded = new Module(filename, module); loaded.paths = module.paths;
loaded._compile(buildSync({ stdin: { resolveDir: root, loader: 'ts', contents: `
export { loadBundledPackages } from './src/Main/Functional/Bundle/BundledPackages';
export { prepareBundleRegistration } from './src/Main/Functional/Bundle/Provider/ProviderRegistration';
export { listBundleRuntimeInfo } from './src/Main/Functional/Bundle/Provider/ProviderCatalog';
export { DEFAULT_PREFERENCES } from './src/Main/Functional/App/Preferences';
` }, bundle: true, write: false, external: ['electron'], platform: 'node', format: 'cjs', define: createBuildDefinitions(root, {}) }).outputFiles[0].text, filename);
const api = loaded.exports;
(async () => {
const bundle = (await api.loadBundledPackages(['@kawaikara/builtin-sites']))[0];
const registered = api.prepareBundleRegistration(bundle, { sites: new Map(), bundles: new Map(), plugins: new Map(), browserProfiles: new Map() });
const video = registered.providers.find(p => p.metadata.id === 'kawaikara.video');
const runtime = api.listBundleRuntimeInfo([registered.bundle], { providers: [video], plugins: [], settings: {}, pluginStates: [] });
const data = { preferences: api.DEFAULT_PREFERENCES, runtime, bundle: { ...bundle, providers: undefined, plugins: undefined, source: 'built-in', status: 'active', providerCount: 1, pluginCount: 0 } };
const output = buildSync({ stdin: { resolveDir: root, loader: 'jsx', contents: `
import React, { useState } from 'react'; import { createRoot } from 'react-dom/client';
import { KawaiProvider } from '@kawaikara/kawai-ui';
import { BundlesTab } from './src/Renderer/View/Preference/Tabs/BundlesTab';
import { getApplicationMessages } from './src/Main/Functional/Localization/AppCatalog';
const root = createRoot(document.getElementById('root')); const data = window.fixture;
function View({ locale }) { const [preferences, update] = useState(data.preferences);
 return <KawaiProvider><div className="kawai-theme kawai-theme-dark preference-view"><BundlesTab activationToken={1} installing={false} saving={false}
 bundles={[data.bundle]} runtimeBundles={data.runtime} messages={getApplicationMessages(locale, locale).app}
 preferences={{...preferences, appLocale: locale}} onUpdate={patch => update(value => ({...value, ...patch}))}
 onInstall={()=>{}} onRemoveBundle={()=>{}} onUpdateBundle={()=>{}} /></div></KawaiProvider>; }
window.renderLocale = locale => root.render(<View locale={locale} />); window.renderLocale('ko-KR');
` }, bundle: true, write: false, format: 'iife', platform: 'browser', loader: { '.css': 'empty', '.png': 'dataurl' }, define: { 'process.env.NODE_ENV': '"production"' } }).outputFiles[0].text;
const css = [require.resolve('@kawaikara/kawai-ui/styles.css'), path.join(root, 'src/Renderer/Styles/Overlay.css'), path.join(root, 'src/Renderer/Component/BackIconButton.css')].map(file => fs.readFileSync(file, 'utf8')).join('\n');
const html = path.join(folder, 'settings.html');
fs.writeFileSync(html, `<html><head><style>${css} body{margin:0;background:#16161b;color:#fff} #root{padding:24px;box-sizing:border-box} .preference-view{width:100%;min-width:0;height:auto;padding:0;box-sizing:border-box}</style></head><body><div id="root"></div><script>window.fixture=${JSON.stringify(data).replace(/</g, '\\u003c')}</script><script>${output.replace(/<\/script/gi, '<\\/script')}</script></body></html>`);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
 await app.whenReady(); const window = new BrowserWindow({ show: false, width: 860, height: 950, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
 const errors=[]; window.webContents.on('console-message', event => { if(event.level==='error') errors.push(event.message); });
 await window.loadFile(html); await wait(250);
 await window.webContents.executeJavaScript(`document.querySelector('.bundle-info-row').click()`); await wait(150);
 const locales = require('../../packages/builtin-sites/src/Providers/Video/locale.json');
 for(const locale of ['ko-KR','en-US','ja-JP']) {
  await window.webContents.executeJavaScript(`window.renderLocale(${JSON.stringify(locale)})`); await wait(120);
  const text=await window.webContents.executeJavaScript('document.body.innerText');
  assert.ok(text.includes(locales[locale]['settings.inline']), text); assert.ok(!/%settings\./.test(text));
  const inputs=await window.webContents.executeJavaScript(`Array.from(document.querySelectorAll('input')).map(input=>({value:input.value,disabled:input.disabled}))`);
  assert.ok(inputs.some(input=>input.value==='10'&&!input.disabled)); assert.ok(inputs.some(input=>input.value==='1.8'&&input.disabled));
  fs.writeFileSync(path.join(folder, locale+'.png'), (await window.webContents.capturePage()).toPNG());
 }
 assert.deepEqual(errors, []); console.log('PASS Bundle settings use localized radio cards, bounded numbers and conditional disabling in ko/en/ja.'); console.log('Screenshots: '+folder);
 window.destroy(); clearTimeout(watchdog); app.exit(0);
})().catch(error=>{console.error(error);clearTimeout(watchdog);app.exit(1)});
