const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');
const { createTestTempDirectory } = require('../Helpers/Paths.cjs');
const root = path.resolve(__dirname, '../..');
const folder = createTestTempDirectory('input-api');
app.setPath('userData', folder);
if (process.platform === 'darwin') app.setActivationPolicy('accessory');
const timeout = setTimeout(() => { console.error('Input SDK fixture timed out'); app.exit(1); }, 15000);
const script = buildSync({ stdin: { resolveDir: root, loader: 'ts', contents: `
import { registerViewShortcuts, ShortcutKey as Key, ShortcutModifier as Mod } from '@kawaikara/site-api';
window.actions = [];
window.bind = () => registerViewShortcuts(window, 'darwin', [
 { action: 'toggle', accelerator: Key.Space },
 { action: 'close', accelerator: Key.Escape, allowInEditable: true },
 { action: 'seek', accelerator: Key.Left, modifierVariants: [Mod.Control, Mod.Alt], repeat: true },
 { action: 'disabled', accelerator: '' },
], action => window.actions.push(action));
window.stop = window.bind();
window.emit = (id, key, options = {}) => {
 const target = document.getElementById(id); target.focus();
 const event = new KeyboardEvent('keydown', { key, code: key === ' ' ? 'Space' : key, bubbles: true, cancelable: true, composed: true, ...options });
 target.dispatchEvent(event); return { canceled: event.defaultPrevented, actions: window.actions.splice(0) };
};
` }, bundle: true, write: false, platform: 'browser', format: 'iife' }).outputFiles[0].text;
const file = path.join(folder, 'input.html');
fs.writeFileSync(file, '<!doctype html><button id="button">Play</button><input id="text"><input id="range" type="range"><div id="editor" contenteditable="plaintext-only"><span id="child">Text</span></div><script>'+script+'</script>');
let win;
(async () => {
 await app.whenReady(); win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
 await win.loadFile(file); const run = code => win.webContents.executeJavaScript(code);
 assert.deepEqual(await run(`emit('button', ' ')`), { canceled: true, actions: [{ action: 'toggle', extraModifiers: [], repeat: false }] });
 assert.deepEqual(await run(`emit('button', ' ', {repeat:true})`), { canceled: true, actions: [] });
 for(const target of ['text','child']) assert.deepEqual(await run(`emit('${target}', ' ')`), { canceled: false, actions: [] });
 assert.equal((await run(`emit('text', 'Escape')`)).actions[0].action, 'close');
 assert.deepEqual(await run(`emit('button', 'Escape', {isComposing:true})`), { canceled: false, actions: [] });
 assert.deepEqual(await run(`emit('button', 'ArrowLeft', {isComposing:true})`), { canceled: false, actions: [] });
 assert.deepEqual(await run(`emit('range', 'ArrowLeft', {ctrlKey:true,altKey:true,repeat:true})`), { canceled: true, actions: [{ action:'seek',extraModifiers:['control','alt'],repeat:true }] });
 assert.deepEqual(await run(`emit('button', 'x')`), { canceled: false, actions: [] });
 await run(`stop(); stop(); void 0`);
 assert.deepEqual(await run(`emit('button', ' ')`), { canceled: false, actions: [] });
 await run(`window.stop = bind(); void 0`);
 assert.equal((await run(`emit('button', ' ')`)).actions.length, 1);
 // Exercise the same trusted input API used by Provider plugins, not synthetic events.
 await run(`stop(); document.getElementById('button').focus(); window.trustedKeys = [];
   window.addEventListener('keydown', event => { if(event.isTrusted) trustedKeys.push(event.key); }); void 0`);
 win.webContents.focus();
 const { ShortcutKey } = require('@kawaikara/site-api');
 for (const keyCode of [ShortcutKey.Up, ShortcutKey.Down]) {
   win.webContents.sendInputEvent({ type: 'keyDown', keyCode });
   win.webContents.sendInputEvent({ type: 'keyUp', keyCode });
 }
 let received = [];
 for (let attempt = 0; attempt < 50; attempt++) {
   received = await run('trustedKeys');
   if (received.length >= 2) break;
   await new Promise(resolve => setTimeout(resolve, 20));
 }
 assert.deepEqual(received, ['ArrowUp', 'ArrowDown']);
 console.log('PASS SDK DOM actions, editors, IME, repeats, modifiers, cleanup and trusted ShortcutKey arrow input');
 win.destroy(); clearTimeout(timeout); app.exit(0);
})().catch(error => { console.error(error); win?.destroy(); clearTimeout(timeout); app.exit(1); });
