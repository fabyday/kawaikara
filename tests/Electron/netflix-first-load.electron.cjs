const assert = require('node:assert/strict');
const { once } = require('node:events');
const { copyFileSync, mkdirSync, mkdtempSync } = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { app, BrowserWindow, WebContentsView } = require('electron');
const { buildSync } = require('esbuild');
const { getTestTempRoot } = require('../Helpers/Paths.cjs');

app.setPath(
    'userData',
    mkdtempSync(path.join(getTestTempRoot(), 'netflix-first-load-')),
);
const root = path.resolve(__dirname, '../..');

const fixtureDir = app.getPath('userData');
mkdirSync(path.join(fixtureDir, 'renderer'));
copyFileSync(
    path.join(root, 'src/Renderer/View/ExternalLogin/Index.html'),
    path.join(fixtureDir, 'renderer/external-login.html'),
);

function load(relative) {
    const module = { exports: {} };
    const bundle = buildSync({
        entryPoints: [path.join(root, relative)],
        bundle: true,
        platform: 'node',
        packages: 'external',
        format: 'cjs',
        write: false,
    });
    new Function(
        'module',
        'exports',
        'require',
        '__dirname',
        bundle.outputFiles[0].text,
    )(module, module.exports, require, path.join(fixtureDir, 'main'));
    return module.exports;
}

async function main() {
    await app.whenReady();
    let documentResponse;
    const imageRequested = Promise.withResolvers();
    const server = http.createServer((request, response) => {
        if (request.url === '/slow.png') {
            imageRequested.resolve(response);
            return;
        }
        if (request.url !== '/') {
            response.end('restored');
            return;
        }
        documentResponse = response;
        response.writeHead(200, { 'Content-Type': 'text/html' });
        response.write(
            '<!doctype html><title>Netflix fixture</title><body><button data-uia="login">Sign In</button><img src="/slow.png">',
        );
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    const win = new BrowserWindow({ show: false });
    const view = new WebContentsView();
    win.contentView.addChildView(view);
    view.setVisible(false);
    const contents = view.webContents;
    const { bindSiteSurfaceEvents } = load(
        'src/Main/Functional/Window/SiteSurfaceEvents.ts',
    );
    const { ProviderSiteHost } = load(
        'src/Main/Functional/Bundle/Provider/ProviderSiteHost.ts',
    );
    const loginHandled = Promise.withResolvers();
    let browserCalls = 0;
    const host = new ProviderSiteHost(
        {
            assertViewerRequestsAccepted() {},
            revealActiveSiteView() {},
            async exitPictureInPictureForTransition() {},
            appLocale: 'en',
            systemLocale: 'en-US',
            appTheme: 'dark',
        },
        { getLogger: () => console },
        {
            login: async () => {
                browserCalls++;
                assert.equal(new URL(contents.getURL()).protocol, 'file:');
                assert.ok(
                    new URL(contents.getURL()).pathname.endsWith(
                        '/external-login.html',
                    ),
                );
                return 'cancelled';
            },
        },
    );
    host.siteView = view;
    bindSiteSurfaceEvents(contents, contents.session, {
        ready: () => view.setVisible(true),
        isCurrent: () => true,
        getViewer: () => win,
        applyTheme() {},
        refreshSurface() {},
        parseAction: (url) => host.parseSiteAction(url),
        dispatchAction: (action) =>
            loginHandled.resolve(provider.onAction(action)),
        allowNavigation: () => true,
        navigated() {},
        clearEditing() {},
        titleChanged() {},
        logger: console,
    });
    const { createSitePagePipeline } = load(
        'src/Main/Functional/Bundle/Provider/SitePagePipeline.ts',
    );
    const { NetflixProvider } = require(
        path.join(
            root,
            'packages/builtin-sites/dist/Providers/Netflix/Provider.js',
        ),
    );
    const viewer = host.createSiteViewer(contents, new Set(['navigation']));
    const provider = new NetflixProvider({
        viewer: { loadURL: () => viewer.loadURL(origin + '/') },
        page: createSitePagePipeline(contents, console),
        actions: { createUrl: () => 'kawaikara-action://invoke/login' },
        externalBrowser: {
            login: (options) =>
                host.runExternalLogin(options, contents, contents.session, {
                    loadURL: () => viewer.loadURL(origin + '/restored'),
                }),
        },
        logger: console,
    });
    const committed = once(contents, 'did-navigate');
    const domReady = once(contents, 'dom-ready');
    const loading = provider.load();
    await committed;
    assert.ok(
        view.getVisible(),
        'streamed HTML should be visible before the server finishes sending the document',
    );
    documentResponse.end('</body>');
    await domReady;
    await contents.mainFrame.executeJavaScript(`new Promise(resolve => {
        const ready = () => document.documentElement.dataset.kawaikaraExternalLoginReady === 'true';
        if (ready()) return resolve();
        const observer = new MutationObserver(() => {
            if (ready()) { observer.disconnect(); resolve(); }
        });
        observer.observe(document.documentElement, { attributes: true });
    })`);
    assert.ok(
        contents.isLoading(),
        'Netflix login should be available while page resources are pending',
    );
    // The renderer can reach DOM-ready before the image request reaches the server.
    const imageResponse = await imageRequested.promise;
    await contents.mainFrame.executeJavaScript(
        'document.querySelector("button").click()',
        true,
    );
    assert.equal(await loginHandled.promise, true);
    assert.equal(browserCalls, 1);
    assert.equal(contents.getURL(), origin + '/restored');
    imageResponse.end();
    await loading;
    win.destroy();
    server.closeAllConnections();
    server.close();
}
const watchdog = setTimeout(() => {
    console.error('Netflix first-load test timed out');
    app.exit(1);
}, 15000);
main()
    .then(() => {
        clearTimeout(watchdog);
        console.log('Netflix first-load test passed');
        app.exit(0);
    })
    .catch((error) => {
        console.error(error);
        app.exit(1);
    });
