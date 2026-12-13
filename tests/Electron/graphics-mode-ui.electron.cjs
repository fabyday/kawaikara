const { getTestTempRoot } = require('../Helpers/Paths.cjs');
// Exercises the real preference screen with an isolated, in-memory IPC bridge.
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
    os = require('node:os'),
    path = require('node:path');
const { buildSync } = require('esbuild');
const root = path.resolve(__dirname, '../..');
const profile = fs.mkdtempSync(
    path.join(getTestTempRoot(), 'kawaikara-graphics-ui-'),
);
app.setPath('userData', profile);
app.disableHardwareAcceleration();
const { outputFiles } = buildSync({
    outfile: 'fixture.js',
    stdin: {
        resolveDir: root,
        loader: 'jsx',
        contents: `
  import {createRoot} from 'react-dom/client'; import {flushSync} from 'react-dom';
  import {App} from './src/Renderer/View/Menu/App';
  import {GraphicsModeControl} from './src/Renderer/View/Preference/GraphicsModeControl';
  import {getApplicationMessages} from './src/Main/Functional/Localization/AppCatalog';
  import {installKawaikaraMock,STORY_MESSAGES} from './stories/Mocks/KawaikaraMock';
  const api=installKawaikaraMock({preferences:{
    shortcuts:{'app.toggle-fullscreen':'Ctrl+K','site:kawaikara.youtube':''},
    automaticUpdates:true, kawaiShortcutEnabled:false,
    browserProfiles:[{id:'test',name:'Test',persistent:true}],
    siteBrowserProfiles:{'kawaikara.youtube':'user:test'},
  }}); window.labels=STORY_MESSAGES; window.graphicsUpdates=[];
  const updatePreferences=api.preferences.update;
  api.preferences.update=async(patch,options)=>{
    window.graphicsUpdates.push({patch,options});return updatePreferences(patch,options);
  };
  window.errors=[]; window.addEventListener('error',e=>errors.push(e.message));
  window.addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
  window.clickLabel=(label,scope=document)=>{
    const button=[...scope.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')===label||b.textContent.trim()===label);
    if(!button)throw Error('Missing button: '+label);button.click();
  };
  const root=createRoot(document.getElementById('root'));
  flushSync(()=>root.render(<App/>));
  window.renderControl=(locale,width)=>flushSync(()=>root.render(<div style={{width,padding:16}}>
    <GraphicsModeControl disabled={false} value="capture" onChange={()=>{}} messages={getApplicationMessages(locale,'en-US').app}/>
  </div>));
`,
    },
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'iife',
    jsx: 'automatic',
    loader: { '.png': 'dataurl' },
    define: { 'process.env.NODE_ENV': '"production"' },
});
const script = outputFiles.find((file) => file.path.endsWith('.js')).text;
const css =
    [
        require.resolve('@kawaikara/kawai-ui/styles.css'),
        path.join(root, 'src/Renderer/Styles/Overlay.css'),
    ]
        .map((file) => fs.readFileSync(file, 'utf8'))
        .join('\n') +
    outputFiles
        .filter((file) => file.path.endsWith('.css'))
        .map((file) => file.text)
        .join('\n');
const fixture = path.join(profile, 'fixture.html');
fs.writeFileSync(
    fixture,
    '<style>' +
        css +
        '</style><div id="root"></div><script>' +
        script.replace(/<\/script/gi, '<\\/script') +
        '</script>',
);
const watchdog = setTimeout(() => {
    console.error('Graphics UI timed out');
    app.exit(1);
}, 30000);
app.whenReady()
    .then(async () => {
        const win = new BrowserWindow({
            show: false,
            width: 1280,
            height: 900,
            webPreferences: { backgroundThrottling: false },
        });
        const evaluate = (expression) =>
            win.webContents.executeJavaScript(expression);
        const waitFor = async (expression) => {
            const deadline = Date.now() + 4000;
            while (Date.now() < deadline) {
                if (await evaluate(expression)) return;
                await new Promise((r) => setTimeout(r, 25));
            }
            throw Error('Timed out: ' + expression);
        };
        await win.loadFile(fixture);
        await waitFor('document.querySelector(".menu-panel")');
        await evaluate('clickLabel(labels.app.common.openPreferences)');
        await waitFor(
            'document.querySelectorAll(".preference-tab-list [role=tab]").length >= 7',
        );

        await evaluate('clickLabel(labels.app.general.general)');
        const selectedMode = () =>
            evaluate(
                '[...document.querySelectorAll(".graphics-mode-control [role=radio]")].findIndex(button => button.getAttribute("aria-checked") === "true")',
            );
        const originalMode = await selectedMode();
        const beforeUpdates = await evaluate('graphicsUpdates.length');
        const cancelledMode = (originalMode + 1) % 3;
        await evaluate(
            `document.querySelectorAll('.graphics-mode-control [role=radio]')[${cancelledMode}].click()`,
        );
        await waitFor('document.querySelector("#graphics-restart-title")');
        await evaluate(
            'clickLabel(labels.app.common.cancel, document.querySelector("#graphics-restart-title").closest("[role=dialog]"))',
        );
        await waitFor('!document.querySelector("#graphics-restart-title")');
        assert.equal(await selectedMode(), originalMode);
        assert.equal(await evaluate('graphicsUpdates.length'), beforeUpdates);
        for (let offset = 1; offset <= 3; offset++) {
            const index = (originalMode + offset) % 3;
            await evaluate(
                `document.querySelectorAll('.graphics-mode-control [role=radio]')[${index}].click()`,
            );
            await waitFor('document.querySelector("#graphics-restart-title")');
            await evaluate(
                'clickLabel(labels.app.general.applyAndRestart, document.querySelector("#graphics-restart-title").closest("[role=dialog]"))',
            );
            await waitFor('!document.querySelector("#graphics-restart-title")');
            assert.equal(await selectedMode(), index);
            assert.deepEqual(
                await evaluate(
                    '({mode:graphicsUpdates.at(-1).patch.graphicsMode,options:graphicsUpdates.at(-1).options})',
                ),
                {
                    mode: ['native', 'capture', 'software'][index],
                    options: { restartForGraphicsChange: true },
                },
            );
        }

        // Cancelling leaves the draft untouched. Confirm only changes the active tab.
        const resetTab = async (tab, confirm = true) => {
            await evaluate(`clickLabel(labels.app.${tab})`);
            await waitFor(
                `document.querySelector(".preference-section-reset").textContent.includes(labels.app.${tab})`,
            );
            await evaluate(
                'document.querySelector(".preference-section-reset").click()',
            );
            await waitFor(
                `document.querySelector(".preference-reset-dialog[open] #reset-section-title")?.textContent.includes(labels.app.${tab})`,
            );
            await evaluate(
                `clickLabel(labels.app.common.${confirm ? 'confirmReset' : 'cancel'},document.querySelector("dialog[open]"))`,
            );
            await waitFor('!document.querySelector("dialog[open]")');
        };
        const saveDraft = async () => {
            await waitFor('document.querySelector(".preference-save-bar")');
            await evaluate('clickLabel(labels.app.common.saveChanges)');
        };
        await resetTab('keyboard.shortcuts', false);
        assert.equal(
            await evaluate('!!document.querySelector(".preference-save-bar")'),
            false,
        );
        await resetTab('keyboard.shortcuts');
        assert.equal(
            await evaluate('graphicsUpdates.length'),
            beforeUpdates + 3,
        );
        await saveDraft();
        await waitFor('!document.querySelector(".preference-save-bar")');
        const shortcutsReset = await evaluate('graphicsUpdates.at(-1).patch');
        assert.deepEqual(shortcutsReset.shortcuts, {});
        assert.equal(shortcutsReset.openMenuOnStartup, true);
        assert.equal(shortcutsReset.automaticUpdates, true);
        assert.equal(
            shortcutsReset.siteBrowserProfiles['kawaikara.youtube'],
            'user:test',
        );
        assert.equal(shortcutsReset.kawaiShortcutEnabled, false);
        assert.equal(shortcutsReset.developmentMode, true);
        assert.ok(shortcutsReset.providerSettings['kawaikara.youtube']);

        for (const tab of [
            'profiles.browserProfiles',
            'general.advanced',
            'bundle.bundles',
            'development.developer',
        ])
            await resetTab(tab);
        await evaluate('clickLabel(labels.app.about.appInfo)');
        await waitFor('!document.querySelector(".preference-section-reset")');
        await saveDraft();
        await waitFor('!document.querySelector(".preference-save-bar")');
        const reset = await evaluate('graphicsUpdates.at(-1).patch');
        assert.deepEqual(reset.siteBrowserProfiles, {});
        assert.deepEqual(reset.browserProfiles, shortcutsReset.browserProfiles);
        assert.equal(reset.browserProfiles[0].id, 'test');
        assert.deepEqual(reset.providerSettings, {});
        assert.equal(reset.automaticUpdates, true);
        assert.equal(reset.kawaiShortcutEnabled, true);
        assert.equal(reset.developmentMode, false);
        assert.equal(reset.openMenuOnStartup, true);

        await evaluate('clickLabel(labels.app.general.general)');
        await evaluate(
            'document.querySelectorAll(".graphics-mode-control [role=radio]")[2].click()',
        );
        await waitFor('document.querySelector("#graphics-restart-title")');
        await evaluate('clickLabel(labels.app.general.applyAndRestart)');
        await waitFor('!document.querySelector("#graphics-restart-title")');
        await resetTab('general.general');
        await saveDraft();
        await waitFor('document.querySelector("#graphics-restart-title")');
        assert.equal(
            await evaluate('graphicsUpdates.at(-1).patch.graphicsMode'),
            'software',
        );
        await evaluate('clickLabel(labels.app.general.applyAndRestart)');
        await waitFor('!document.querySelector("#graphics-restart-title")');
        const general = await evaluate('graphicsUpdates.at(-1)');
        assert.equal(general.patch.graphicsMode, 'capture');
        assert.equal(general.options.restartForGraphicsChange, true);
        assert.equal(general.patch.openMenuOnStartup, false);
        console.log(
            'Six sections reset with confirmation. App Info has no reset action.',
        );

        for (const locale of ['ko-KR', 'en-US', 'ja-JP'])
            for (const width of [300, 420, 600]) {
                await evaluate(
                    `renderControl(${JSON.stringify(locale)},${width})`,
                );
                assert.equal(
                    await evaluate(`(()=>{
      const control=document.querySelector('.graphics-mode-control'),bounds=control.getBoundingClientRect();
      return [...control.querySelectorAll('button')].every(button=>{
        const rect=button.getBoundingClientRect();const range=document.createRange();range.selectNodeContents(button);
        const text=range.getBoundingClientRect();
        return rect.left>=bounds.left-1&&rect.right<=bounds.right+1&&text.top>=rect.top&&text.bottom<=rect.bottom&&button.scrollWidth<=button.clientWidth;
      });
    })()`),
                    true,
                    locale + ' width ' + width,
                );
            }
        assert.deepEqual(await evaluate('errors'), []);
        console.log(
            'Graphics mode UI: cancel preserves mode; all three apply with explicit restart confirmation.',
        );
        clearTimeout(watchdog);
        win.destroy();
        app.exit(0);
    })
    .catch((error) => {
        console.error(error);
        app.exit(1);
    });
