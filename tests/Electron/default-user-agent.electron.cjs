// Exercise the real pre-ready policy with disposable profiles and a loopback HTTP server.
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { app, BrowserWindow, session } = require('electron');
const { buildSync } = require('esbuild');
const {
    createTestTempDirectory,
    projectRoot,
} = require('../Helpers/Paths.cjs');

const profile = createTestTempDirectory('default-user-agent-');
const output = path.join(profile, 'startup.cjs');
const timeout = setTimeout(() => app.exit(1), 20000);

async function run() {
    app.setPath('userData', profile);
    buildSync({
        stdin: {
            contents: `
                export { preInitializeApplication } from './src/Main/Functional/App/ApplicationPreInitialization';
                export { ProviderSiteHost } from './src/Main/Functional/Bundle/Provider/ProviderSiteHost';
                export { createPlatformChromeUserAgent } from './src/Main/Platform/Runtime';
            `,
            resolveDir: projectRoot,
        },
        bundle: true,
        platform: 'node',
        format: 'cjs',
        outfile: output,
        external: ['electron', 'electron-log/main'],
        define: {
            __KAWAIKARA_BUILD_CHANNEL__: '"nightly"',
            __KAWAIKARA_DISTRIBUTION_BUILD__: 'false',
            __KAWAIKARA_DISCORD_APP_ID__: '""',
            __KAWAIKARA_UPDATE_TEST_PROFILE__: JSON.stringify({
                stateRoot: profile,
            }),
        },
    });
    const {
        preInitializeApplication,
        ProviderSiteHost,
        createPlatformChromeUserAgent,
    } = require(output);
    assert.equal(app.isReady(), false);
    const { logging } = preInitializeApplication();
    const expected = createPlatformChromeUserAgent(
        process.versions.chrome,
        process.platform,
    );
    assert.equal(app.userAgentFallback, expected);

    await app.whenReady();
    const siteSession = session.fromPartition('persist:provider-test');
    assert.equal(session.defaultSession.getUserAgent(), expected);
    assert.equal(siteSession.getUserAgent(), expected);
    const win = new BrowserWindow({
        show: false,
        webPreferences: { session: siteSession },
    });
    const wc = win.webContents;
    const host = new ProviderSiteHost(
        { assertViewerRequestsAccepted() {} },
        logging,
    );
    host.siteView = { webContents: wc };
    host.configureSiteSession(siteSession);

    const server = http.createServer((req, res) => {
        res.writeHead(200, {
            'Content-Type': 'text/plain',
            'Cache-Control': 'no-store',
        });
        res.end(req.headers['user-agent']);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const url = 'http://127.0.0.1:' + server.address().port;
    async function checkUA(value, destination = url) {
        await wc.loadURL(destination);
        assert.equal(wc.getUserAgent(), value);
        assert.equal(await wc.executeJavaScript('navigator.userAgent'), value);
        assert.equal(
            await wc.executeJavaScript('document.body.innerText'),
            value,
        );
    }
    try {
        await checkUA(expected);
        const fixed = 'ExampleProvider/1.0';
        const loginUrl = url.replace('127.0.0.1', 'localhost');
        const identity = host.useSiteBrowserIdentity(wc, { userAgent: fixed });
        await checkUA(fixed);
        await checkUA(fixed, loginUrl);
        identity.dispose();
        await checkUA(expected);
        console.log(
            'Verified application fallback, session UA, first request and Provider override restoration:',
            expected,
        );
    } finally {
        server.close();
        win.destroy();
    }
}
run().then(
    () => {
        clearTimeout(timeout);
        app.exit(0);
    },
    (error) => {
        console.error(error);
        app.exit(1);
    },
);
