const { getTestTempRoot } = require('../Helpers/Paths.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const Module = require('node:module');
const { EventEmitter } = require('node:events');
const { mkdtempSync, rmSync } = require('node:fs');
const { buildSync } = require('esbuild');

const filename = path.resolve(
    __dirname,
    '../../src/Main/Manager/ExternalBrowserManager.ts',
);
const loaded = new Module(filename, module);
loaded.paths = module.paths;
const logged = [];
loaded.require = (id) => {
    if (id === '__test_console__')
        return Object.fromEntries(
            ['info', 'warn', 'debug'].map((level) => [
                level,
                (...args) => logged.push([level, ...args]),
            ]),
        );
    if (id === 'patchright') return { chromium: {} };
    if (id === '../Functional/App/UserDataPaths')
        return {
            getKawaiDataPath: () => {
                throw new Error(
                    'User state must never be accessed in this test.',
                );
            },
        };
    return Module.prototype.require.call(loaded, id);
};
loaded._compile(
    'const console = require("__test_console__");\n' +
        buildSync({
            entryPoints: [filename],
            bundle: true,
            platform: 'node',
            format: 'cjs',
            write: false,
            external: ['patchright', '../Functional/App/UserDataPaths'],
        }).outputFiles[0].text,
    filename,
);
const { ExternalBrowserManager } = loaded.exports;
const required = [
    { name: 'NetflixId', domain: 'netflix.com' },
    { name: 'SecureNetflixId', domain: 'netflix.com' },
];
const origins = ['https://netflix.com', 'https://www.netflix.com'];
const cookie = (name = 'NetflixId', extra = {}) => ({
    name,
    value: `fake-${name}-value`,
    domain: '.netflix.com',
    path: '/',
    expires: -1,
    secure: true,
    httpOnly: true,
    sameSite: 'Lax',
    ...extra,
});
const authCookies = () => required.map(({ name }) => cookie(name));

function sessionFixture({
    failedName,
    discardedName,
    duplicates = false,
} = {}) {
    const events = [];
    let jar = [
        cookie('NetflixId', { value: 'old-session' }),
        cookie('OtherSite', {
            domain: 'other.example',
            value: 'unrelated-session',
        }),
    ];
    return {
        events,
        get jar() {
            return jar;
        },
        cookies: {
            async get() {
                return jar;
            },
            async set(details) {
                events.push(['set', details.name]);
                if (details.name === failedName)
                    throw new Error('simulated write failure');
                if (details.name === discardedName) return;
                const stored = {
                    ...details,
                    domain: details.domain ?? new URL(details.url).hostname,
                };
                jar = jar.filter(
                    (existing) =>
                        existing.name !== stored.name ||
                        existing.domain !== stored.domain,
                );
                jar.push(stored);
                if (duplicates)
                    jar.push({
                        ...stored,
                        domain: stored.domain.replace(/^\./, ''),
                    });
            },
            async flushStore() {
                events.push('flushCookies');
            },
        },
        async closeAllConnections() {
            events.push('closeConnections');
        },
        async clearData(details) {
            events.push(['clear', details]);
            jar = details.origins
                ? jar.filter(
                      (existing) =>
                          existing.domain.replace(/^\./, '') !== 'netflix.com',
                  )
                : [];
        },
        async flushStorageData() {
            events.push('flushStorage');
        },
    };
}

test('Netflix opts into scoped reset, cookie stabilization, required auth pair, and strict import', async () => {
    const {
        NetflixProvider,
    } = require('../../packages/builtin-sites/dist/Providers/Netflix/Provider.js');
    let options;
    const provider = new NetflixProvider({
        page: { register: () => ({ dispose() {} }), async refresh() {} },
        actions: { createUrl: () => 'kawaikara-test://login' },
        logger: { info() {} },
        externalBrowser: {
            async login(value) {
                options = value;
                return 'completed';
            },
        },
    });
    await provider.beforeLoad();
    await provider.onAction('login');
    assert.deepEqual(options.resetSessionOrigins, origins);
    assert.deepEqual(options.cookieImportDomains, ['netflix.com']);
    assert.deepEqual(options.requiredCookies, required);
    assert.equal(options.cookieSettleMs, 750);
    assert.equal(options.strictCookieSynchronization, true);
    assert.notEqual(
        options.replaceSessionCookies,
        true,
        'never erase unrelated user-assigned shared-profile cookies',
    );
    assert.equal(options.returnUrl, 'https://www.netflix.com/');
});

test('missing/empty/expired/wrong-domain/partitioned auth cookies leave existing Session untouched', async () => {
    for (const cookies of [
        [],
        [cookie()],
        [cookie(), cookie('SecureNetflixId', { value: '' })],
        [cookie(), cookie('SecureNetflixId', { expires: 1 })],
        [cookie(), cookie('SecureNetflixId', { domain: '.example.com' })],
        [
            cookie(),
            cookie('SecureNetflixId', { partitionKey: 'https://example.com' }),
        ],
    ]) {
        const manager = new ExternalBrowserManager();
        const session = sessionFixture();
        await assert.rejects(
            manager.replaceSessionLogin(
                cookies,
                session,
                {},
                origins,
                false,
                'domain-scoped-https',
                required,
                true,
            ),
            /required authentication cookie/,
        );
        assert.deepEqual(
            session.events,
            [],
            'validate before clearData or even closing connections',
        );
        assert.equal(session.jar[0].value, 'old-session');
    }
});

test('empty cookie jar cannot clear origins in the generic replacement flow either', async () => {
    for (const reset of [true, false]) {
        const session = sessionFixture();
        await assert.rejects(
            new ExternalBrowserManager().replaceSessionLogin(
                [],
                session,
                {},
                reset ? origins : [],
                !reset,
            ),
            /without cookies/,
        );
        assert.deepEqual(session.events, []);
    }
});

test('valid import clears only Netflix origins before writes and preserves unrelated cookies', async () => {
    const manager = new ExternalBrowserManager();
    const session = sessionFixture();
    await manager.replaceSessionLogin(
        authCookies(),
        session,
        {},
        origins,
        false,
        'domain-scoped-https',
        required,
        true,
    );
    assert.deepEqual(session.events.slice(0, 2), [
        'closeConnections',
        [
            'clear',
            {
                dataTypes: [
                    'cache',
                    'cookies',
                    'indexedDB',
                    'localStorage',
                    'serviceWorkers',
                ],
                origins,
                originMatchingMode: 'origin-in-all-contexts',
            },
        ],
    ]);
    assert.equal(
        session.jar.find((entry) => entry.name === 'NetflixId').value,
        cookie().value,
    );
    assert.equal(
        session.jar.find((entry) => entry.name === 'OtherSite').value,
        'unrelated-session',
    );
    assert.deepEqual(session.events.slice(-2), [
        'flushStorage',
        'closeConnections',
    ]);
});

test('strict import rejects failed writes, silently discarded writes, and conflicting identities', async () => {
    for (const settings of [
        { failedName: 'SecureNetflixId' },
        { discardedName: 'SecureNetflixId' },
        { duplicates: true },
    ]) {
        await assert.rejects(
            new ExternalBrowserManager().replaceSessionLogin(
                authCookies(),
                sessionFixture(settings),
                {},
                origins,
                false,
                'domain-scoped-https',
                required,
                true,
            ),
            /cookie (verification|synchronization) failed/,
        );
    }
});

test('non-strict legacy Providers retain warning-only partial-cookie behavior', async () => {
    await new ExternalBrowserManager().syncCookies(
        authCookies(),
        sessionFixture({ failedName: 'SecureNetflixId' }),
        {},
        'preserve-source',
    );
});

test('strict verification detects missing, changed, or ambiguous stored cookies', async () => {
    const manager = new ExternalBrowserManager();
    for (const jar of [
        [],
        [cookie('NetflixId', { value: 'wrong' })],
        [cookie(), cookie('NetflixId', { domain: 'netflix.com' })],
    ]) {
        await assert.rejects(
            manager.verifyCookieSynchronization(
                [cookie()],
                {
                    cookies: {
                        async get() {
                            return jar;
                        },
                    },
                },
                true,
            ),
            /verification failed/,
        );
    }
});

test('failure diagnostics never include captured or stored credential values', async () => {
    const manager = new ExternalBrowserManager();
    const secret = 'probe-only-sensitive-cookie-value';
    await assert.rejects(
        manager.verifyCookieSynchronization(
            [cookie('NetflixId', { value: secret })],
            {
                cookies: {
                    async get() {
                        return [
                            cookie('NetflixId', { value: `${secret}-wrong` }),
                        ];
                    },
                },
            },
            true,
        ),
        /verification failed/,
    );
    assert.equal(JSON.stringify(logged).includes(secret), false);
});

test('domain-scoped HTTPS conversion preserves required __Host- cookie restrictions', () => {
    const manager = new ExternalBrowserManager();
    const host = manager.toElectronCookie(
        cookie('__Host-Test', { domain: 'www.netflix.com' }),
        'domain-scoped-https',
    );
    assert.equal(host.url, 'https://www.netflix.com/');
    assert.equal(Object.hasOwn(host, 'domain'), false);
    assert.equal(host.secure, true);
    assert.equal(host.path, '/');
    assert.equal(
        manager.toElectronCookie(cookie(), 'domain-scoped-https').domain,
        '.netflix.com',
    );
});

test('cookie stability capture waits after the last jar change; defaults still capture immediately', async () => {
    const manager = new ExternalBrowserManager();
    let reads = 0;
    const context = {
        async cookies() {
            reads += 1;
            return [
                cookie('NetflixId', {
                    value: reads === 1 ? 'initial' : 'settled',
                }),
            ];
        },
    };
    assert.equal(
        (await manager.captureSettledCookies(context, 30))[0].value,
        'settled',
    );
    assert.ok(reads >= 3);
    reads = 0;
    await manager.captureSettledCookies(context, 0);
    assert.equal(reads, 1);
});

test('Netflix imports only its domain tree without touching shared-profile cookies', async (t) => {
    const manager = new ExternalBrowserManager();
    const captured = [
        ...authCookies(),
        cookie('Host', { domain: 'www.netflix.com' }),
        cookie('OtherSite', { domain: 'other.example' }),
        cookie('Suffix', { domain: 'notnetflix.com' }),
        cookie('Prefix', { domain: 'netflix.com.example' }),
        cookie('ThirdParty', {
            domain: '.google.com',
            partitionKey: 'https://netflix.com',
        }),
    ];
    const browser = browserFixture(t, captured);
    const session = sessionFixture();
    assert.deepEqual(
        await manager.captureSettledCookies(browser.context, 0),
        captured,
    );
    const result = await manager.waitForLogin(
        browser.context,
        browser.page,
        browser.profile,
        /\/browse/,
        'https://www.netflix.com/login',
        session,
        {},
        origins,
        false,
        'domain-scoped-https',
        false,
        30,
        undefined,
        required,
        true,
        ['netflix.com'],
    );
    assert.equal(result, 'completed');
    assert.deepEqual(
        session.events
            .filter((event) => event[0] === 'set')
            .map((event) => event[1]),
        ['NetflixId', 'SecureNetflixId', 'Host'],
    );
    assert.equal(
        session.jar.find((entry) => entry.name === 'OtherSite').value,
        'unrelated-session',
    );
});

function browserFixture(t, cookies) {
    const profile = mkdtempSync(
        path.join(getTestTempRoot(), 'kawaikara-login-unit-'),
    );
    t.after(() => rmSync(profile, { recursive: true, force: true }));
    const context = new EventEmitter();
    const page = new EventEmitter();
    let url = 'about:blank';
    let closed = false;
    page.url = () => url;
    page.isClosed = () => closed;
    const mainFrame = { url: () => url, page: () => page };
    page.mainFrame = () => mainFrame;
    page.goto = async () => {
        url = 'https://www.netflix.com/browse';
        page.emit('framenavigated', mainFrame);
    };
    context.pages = () => [page];
    context.cookies = async () => cookies;
    context.close = async () => {
        closed = true;
        context.emit('close');
    };
    return {
        context,
        page,
        profile,
        get closed() {
            return closed;
        },
    };
}

test('completion URL with missing auth cookies rejects, closes the browser, and releases pending login', async (t) => {
    const manager = new ExternalBrowserManager();
    const browser = browserFixture(t, []);
    const session = sessionFixture();
    await assert.rejects(
        manager.waitForLogin(
            browser.context,
            browser.page,
            browser.profile,
            /\/browse/,
            'https://www.netflix.com/login',
            session,
            {},
            origins,
            false,
            'domain-scoped-https',
            false,
            0,
            undefined,
            required,
            true,
        ),
        /required authentication/,
    );
    assert.equal(browser.closed, true);
    assert.equal(manager.activeLogin, undefined);
    assert.equal(browser.context.listenerCount('page'), 0);
    assert.deepEqual(session.events, []);
});

test('a synchronization error cannot resolve as completed; next login can succeed', async (t) => {
    const manager = new ExternalBrowserManager();
    const failed = browserFixture(t, authCookies());
    await assert.rejects(
        manager.waitForLogin(
            failed.context,
            failed.page,
            failed.profile,
            /\/browse/,
            'https://www.netflix.com/login',
            sessionFixture({ failedName: 'SecureNetflixId' }),
            {},
            origins,
            false,
            'domain-scoped-https',
            false,
            0,
            undefined,
            required,
            true,
        ),
        /verification failed/,
    );
    assert.equal(manager.activeLogin, undefined);
    const next = browserFixture(t, authCookies());
    assert.equal(
        await manager.waitForLogin(
            next.context,
            next.page,
            next.profile,
            /\/browse/,
            'https://www.netflix.com/login',
            sessionFixture(),
            {},
            origins,
            false,
            'domain-scoped-https',
            false,
            0,
            undefined,
            required,
            true,
        ),
        'completed',
    );
    await manager.close();
    assert.equal(next.closed, true);
});

test('site cancellation settles login without waiting for browser/profile cleanup, including cleanup-wait Providers', async (t) => {
    const manager = new ExternalBrowserManager(),
        browser = browserFixture(t, []);
    let releaseBrowser;
    const blockedClose = new Promise((resolve) => {
        releaseBrowser = resolve;
    });
    browser.page.goto = async () => {};
    const close = browser.context.close;
    browser.context.close = async () => {
        await blockedClose;
        await close();
    };
    const result = manager.waitForLogin(
        browser.context,
        browser.page,
        browser.profile,
        /\/browse/,
        'https://www.netflix.com/login',
        sessionFixture(),
        {},
        [],
        false,
        'domain-scoped-https',
        true,
    );
    try {
        await manager.cancelLogin();
        assert.equal(await result, 'cancelled');
        assert.equal(browser.closed, false);
        assert.equal(manager.activeLogin, undefined);
        assert.ok(manager.browserCleanup);
        let drained = false;
        const draining = manager.close().then(() => {
            drained = true;
        });
        await Promise.resolve();
        await Promise.resolve();
        assert.equal(drained, false);
        releaseBrowser();
        await draining;
        assert.equal(browser.closed, true);
    } finally {
        releaseBrowser();
        await manager.close();
    }
});
test('site cancellation still waits for credential synchronization already in progress', async (t) => {
    const manager = new ExternalBrowserManager(),
        browser = browserFixture(t, authCookies());
    let releaseImport, importStarted;
    const started = new Promise((resolve) => {
        importStarted = resolve;
    });
    const blockedImport = new Promise((resolve) => {
        releaseImport = resolve;
    });
    manager.replaceSessionLogin = async () => {
        importStarted();
        await blockedImport;
    };
    const result = manager.waitForLogin(
        browser.context,
        browser.page,
        browser.profile,
        /\/browse/,
        'https://www.netflix.com/login',
        sessionFixture(),
        {},
        [],
        false,
        'domain-scoped-https',
        false,
    );
    await started;
    let settled = false;
    const cancellation = manager.cancelLogin().then(() => {
        settled = true;
    });
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(settled, false);
    releaseImport();
    await cancellation;
    assert.equal(await result, 'completed');
    assert.equal(settled, true);
    await manager.close();
});
test('completed cleanup-wait login releases site handoff after credentials, before Chrome exit', async (t) => {
    const manager = new ExternalBrowserManager(),
        browser = browserFixture(t, authCookies());
    let releaseBrowser, markImported;
    const imported = new Promise((resolve) => {
        markImported = resolve;
    });
    const blockedClose = new Promise((resolve) => {
        releaseBrowser = resolve;
    });
    const close = browser.context.close;
    browser.context.close = async () => {
        await blockedClose;
        await close();
    };
    manager.replaceSessionLogin = async () => {
        markImported();
    };
    let returned = false;
    const result = manager
        .waitForLogin(
            browser.context,
            browser.page,
            browser.profile,
            /\/browse/,
            'https://www.netflix.com/login',
            sessionFixture(),
            {},
            [],
            false,
            'domain-scoped-https',
            true,
        )
        .then((value) => {
            returned = true;
            return value;
        });
    try {
        await imported;
        await manager.cancelLogin();
        assert.equal(
            returned,
            false,
            'normal flow still waits for cleanup as requested',
        );
        assert.equal(browser.closed, false);
        releaseBrowser();
        assert.equal(await result, 'completed');
        await manager.close();
    } finally {
        releaseBrowser();
        await manager.close();
    }
});
test('a retired login request does not cancel a successor or launch a browser after its native target closes', async (t) => {
    const dead = new ExternalBrowserManager();
    dead.close = assert.fail;
    assert.equal(
        await dead.login({}, {}, { isDestroyed: () => true }),
        'cancelled',
    );
    const manager = new ExternalBrowserManager(),
        browser = browserFixture(t, []);
    manager.removeLegacyPersistentBrowserState = async () => {};
    let destroyed = false,
        markLaunch,
        releaseLaunch;
    const launched = new Promise((resolve) => {
        markLaunch = resolve;
    });
    const launch = new Promise((resolve) => {
        releaseLaunch = resolve;
    });
    manager.launchBrowser = async () => {
        markLaunch();
        await launch;
        return browser.context;
    };
    manager.waitForLogin = assert.fail;
    const running = manager.login(
        { completionUrlPattern: '/browse' },
        {},
        { isDestroyed: () => destroyed },
    );
    await launched;
    destroyed = true;
    releaseLaunch();
    assert.equal(await running, 'cancelled');
    assert.equal(browser.closed, true);
});
