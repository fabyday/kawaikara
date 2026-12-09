const { asViewerRuntime } = require('../Helpers/ViewerRuntime.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { buildSync } = require('esbuild');

function load(
    file,
    mocks = {},
    platform = process.platform,
    updateProfile = null,
) {
    const source = buildSync({
        entryPoints: [path.resolve(__dirname, '../..', file)],
        bundle: true,
        write: false,
        define: {
            __KAWAIKARA_UPDATE_TEST_PROFILE__: JSON.stringify(updateProfile),
        },
        platform: 'node',
        format: 'cjs',
        external: ['electron', './UserDataPaths'],
    }).outputFiles[0].text;
    const module = { exports: {} };
    vm.runInNewContext(source, {
        module,
        exports: module.exports,
        URL,
        console,
        process: { ...process, platform, argv: ['fixture.exe'] },
        require: (id) => (id in mocks ? mocks[id] : require(id)),
    });
    return module.exports;
}
const parser = load('src/Main/Functional/External/ExternalOpen.ts');

test('OS file handoff dispatches through the owning Provider without assuming a decoder', async () => {
    const { openExternalRequest } = load('src/Main/Functional/App/ApplicationPostInitialization.ts', {electron:{}, './UserDataPaths':{}});
    const calls=[];
    const application = {
        sites: {ensureRuntime:async()=>{}, getActiveProviderId:()=> 'custom.player', dragDrop:{openFiles:async(paths, active, open)=>{
            assert.equal(active(),'custom.player');
            const opened = await open({providerId:'custom.player',descriptor:{action:'open'}},paths);
            return {status:opened?'opened':'unsupported'};
        }}},
        viewerRuntime: {viewer:{focusViewer:()=>calls.push('focus')}, viewServices:[{providerId:'custom.player',openFiles:async(action, paths)=>{
            assert.equal(action,'open'); if(paths[0]==='missing') throw new Error('missing file');
            calls.push(['open',...paths]); return true;
        }}]},
    };
    assert.equal(await openExternalRequest(application,{localFilePath:'movie',targetUrl:'file:///movie'}),true);
    assert.deepEqual(calls,[['open','movie'],'focus']);
    await assert.rejects(openExternalRequest(application,{localFilePath:'missing'}),/missing file/);
    application.viewerRuntime.viewServices=[];
    assert.equal(await openExternalRequest(application,{localFilePath:'movie'}),false);
});

test('default app settings target this installed channel in the registered scope, with a safe fallback', async () => {
    for (const scope of ['HKCU', 'HKLM', 'none']) {
        const opened = [],
            queries = [];
        const settings = load(
            'src/Main/Platform/DefaultVideoApp.ts',
            {
                electron: {
                    app: {
                        isPackaged: true,
                        getName: () => 'Kawaikara Nightly',
                    },
                    shell: { openExternal: async (url) => opened.push(url) },
                },
                'node:child_process': {
                    execFile: (exe, args, options, callback) => {
                        queries.push(args);
                        callback(
                            args[1].startsWith(scope)
                                ? null
                                : new Error('unregistered'),
                            '',
                            '',
                        );
                    },
                },
            },
            'win32',
        );
        await settings.openDefaultVideoAppSettings();
        const key =
            scope === 'HKCU' ? 'registeredAppUser' : 'registeredAppMachine';
        assert.equal(
            opened[0],
            'ms-settings:defaultapps' +
                (scope === 'none' ? '' : `?${key}=Kawaikara%20Nightly`),
        );
        assert.ok(
            queries.every(
                (args) =>
                    args[0] === 'query' && args[3] === 'Kawaikara Nightly',
            ),
        );
    }
    for (const [platform, packaged, profile] of [
        ['darwin', true, undefined],
        ['win32', false, undefined],
        ['win32', true, {}],
    ]) {
        const settings = load(
            'src/Main/Platform/DefaultVideoApp.ts',
            {
                electron: {
                    app: { isPackaged: packaged },
                    shell: {
                        openExternal: () =>
                            assert.fail('must not launch settings'),
                    },
                },
            },
            platform,
            profile ?? null,
        );
        assert.equal(settings.canConfigureDefaultVideoApp(), false);
        await assert.rejects(
            settings.openDefaultVideoAppSettings(),
            /installed Windows/,
        );
    }
});

test('second-instance file requests queue before readiness and are delivered serially afterward', async () => {
    const events = new (require('node:events').EventEmitter)();
    events.requestSingleInstanceLock = () => true;
    const { ApplicationLifecycleManager } = load(
        'src/Main/Manager/ApplicationLifecycleManager.ts',
        { electron: { app: events } },
    );
    const manager = new ApplicationLifecycleManager(
        {},
        { error: (error) => assert.fail(String(error)) },
    );
    assert.equal(manager.start(), true);
    const first = path.resolve('first.mp4'),
        second = path.resolve('second.mkv');
    events.emit('second-instance', {}, ['app.exe', first]);
    assert.equal(manager.takeStartupRequest().localFilePath, first);
    events.emit('second-instance', {}, ['app.exe', second]);
    const received = [];
    manager.activateExternalOpenHandler(async (request) => {
        received.push(request.localFilePath);
    });
    events.emit('second-instance', {}, ['app.exe', first]);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(received, [second, first]);
});
