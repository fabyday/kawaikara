import {
    isObject,
    isRecord,
    isBoundedString,
} from '../../../Common/Validation';
import {
    browserClientExtension,
    type BridgeState,
    type BrowserClient,
} from './WebExtensionSession';
import {
    isLoopbackRequestHost,
    hasExactDeclaredActions,
    isBrowserExtensionOrigin,
    isBridgeRequestId,
} from './ConnectionValidation';

import {
    isLowercaseHex256,
    isConnectionInstanceId,
} from '../../../Common/TextValidation';
import {
    connectionPage,
    connectionPageCss,
    connectionPageScript,
    type ConnectionPageLabels,
} from './ConnectionPage';
import {
    createServer,
    type IncomingMessage,
    type ServerResponse,
    type Server,
} from 'node:http';
import {
    randomBytes,
    createHash,
    createHmac,
    timingSafeEqual,
} from 'node:crypto';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import path from 'node:path';
import {
    WEB_EXTENSION_DISCOVERY_PORTS,
    resolveWebExtensionProvider,
    validateWebExtensionProviders,
    webExtensionPermissionKey,
    webExtensionSettings,
    type WebExtensionResult,
    type WebExtensionProvider,
    type WebExtensionAction,
} from '@kawaikara/site-api';

const CONNECTION_PAGE_ROUTES = new Set([
    '/extension-connect',
    '/extension-connect-status.js',
    '/extension-connect.css',
    '/extension-connect.png',
]);

/** Desktop dependencies, kept separate from the transport for tests and reuse. */
export interface WebExtensionBridgeOptions {
    /** Credential file inside the current desktop profile. */
    statePath: string;
    /** Whether the development option is enabled. */
    development?: boolean;
    /** Performs the page labels operation. */
    pageLabels?(): ConnectionPageLabels;
    /** Performs the page image operation. */
    pageImage?(): Promise<Buffer>;
    /** Null when this runtime cannot be launched by the OS (unpackaged macOS/Linux). */
    launchUrl?: string | null;
    /** Authenticated instance details; never exposed by public discovery. */
    desktop?: {
        /** The name value. */
        name: string;
        /** The version value. */
        version: string;
        /** The channel value. */
        channel: string;
        /** The runtime value. */
        runtime: string;
        /** The app path value. */
        appPath: string;
        /** The profile ID value. */
        profileId: string;
    };
    /** Focuses the authenticated running app without an OS protocol round trip. */
    focus?(): void;
    /** Reads all currently installed Provider declarations. */
    providers(): WebExtensionProvider[];
    /** Performs the desktop operation after current authorization is checked. */
    execute(
        providerId: string,
        action: WebExtensionAction,
        url: string,
        settings: Readonly<Record<string, boolean>>,
    ): Promise<WebExtensionResult | void>;
    /** Confirms pairing or a scoped permission request in trusted desktop UI. */
    confirm(detail: string): Promise<boolean>;
}

/** Authenticated loopback adapter; no Electron or OS-specific APIs are needed. */
export class WebExtensionBridge {
    /** Current persistent authorization. */
    private state: BridgeState = {
        port: 0,
        clients: [],
    };
    /** Active listener. */
    private server?: Server;
    /** Stable discovery listener for code-free connection to running desktop profiles. */
    private discoveryServer?: Server;
    /** Limits unauthenticated native consent prompts. */
    private nextConnectAt = 0;
    /** One-use app-initiated authorization, never published by discovery. */
    private handoff?: {
        /** The token value. */
        token: string;
        /** The expires value. */
        expires: number;
        /** Whether the development option is enabled. */
        development: boolean;
    };
    /** Short-lived, single-use setup credential. */
    private setup?: {
        /** The token value. */
        token: string;
        /** The expires value. */
        expires: number;
    };
    /** Serializes consent dialogs and prevents duplicate operation submission. */
    private busy = false;
    /** Changes whenever setup or authorization is explicitly replaced. */
    private generation = 0;
    /** Serializes credential writes without discarding newer revocations. */
    private writes: Promise<void> = Promise.resolve();
    /** Bounded deduplication set for side-effecting requests in this process. */
    private readonly requests = new Set<string>();
    /** Builds an inert bridge; start is explicit. */
    constructor(
        /** The options value. */
        private readonly options: WebExtensionBridgeOptions,
    ) {}

    /** Restores pairing and binds only the IPv4 loopback interface. */
    async start(): Promise<void> {
        try {
            const saved = JSON.parse(
                await readFile(this.options.statePath, 'utf8'),
            );
            if (
                Number.isInteger(saved.port) &&
                saved.port >= 1024 &&
                saved.port <= 65535
            ) {
                let clients: BrowserClient[] = [];
                if (Array.isArray(saved.clients)) {
                    clients = saved.clients;
                } else if (
                    typeof saved.client === 'string' &&
                    isLowercaseHex256(saved.token)
                ) {
                    clients = [
                        {
                            id: randomBytes(16).toString('hex'),
                            client: saved.client,
                            token: saved.token,
                            grants: saved.grants,
                            extension: saved.extension,
                        },
                    ];
                }
                this.state = {
                    port: saved.port,
                    useDevelopment:
                        typeof saved.useDevelopment === 'boolean'
                            ? saved.useDevelopment
                            : undefined,
                    clients: clients.filter(
                        (c: BrowserClient) =>
                            c &&
                            typeof c.id === 'string' &&
                            typeof c.client === 'string' &&
                            isLowercaseHex256(c.token) &&
                            Array.isArray(c.grants),
                    ),
                };
            }
        } catch {
            /* First run requires pairing. */
        }
        for (const client of this.state.clients)
            client.grants = this.snapshot(client).grants;
        /** Performs the bind operation. */
        const bind = (port: number): Promise<Server> =>
            new Promise((resolve, reject) => {
                const server = createServer((request, response) => {
                    void this.handle(request, response);
                });
                server.requestTimeout = 10_000;
                server.headersTimeout = 10_000;
                server.on('error', reject);
                server.listen(port, '127.0.0.1', () => resolve(server));
            });
        this.server = await bind(this.state.port).catch(() => bind(0));
        const address = this.server.address();
        if (!address || typeof address === 'string')
            throw new Error('Bridge has no loopback port.');
        this.state.port = address.port;
        await this.persist();
        for (const port of WEB_EXTENSION_DISCOVERY_PORTS) {
            if (port === this.state.port) break;
            try {
                this.discoveryServer = await bind(port);
                break;
            } catch {
                /* Another profile or local service owns this discovery slot. */
            }
        }
    }

    /** Creates an expiring setup code without changing existing browser authorizations. */
    async createConnectionCode(): Promise<string> {
        this.handoff = undefined;
        this.generation++;
        this.setup = {
            token: randomBytes(32).toString('hex'),
            expires: Date.now() + 600_000,
        };
        await this.persist();
        return JSON.stringify({
            version: 1,
            url: `http://127.0.0.1:${this.state.port}`,
            token: this.setup.token,
        });
    }

    /** Opens a two-minute connection window without revoking an existing pairing. */
    createConnectionUrl(
        development = this.connectionStatus().useDevelopment,
    ): string {
        if (!this.server) throw new Error('Bridge is unavailable.');
        this.handoff = {
            token: randomBytes(32).toString('hex'),
            expires: Date.now() + 120_000,
            development,
        };
        return `http://127.0.0.1:${this.state.port}/extension-connect#${this.handoff.token}:${this.handoff.development ? 'development' : 'production'}`;
    }

    /** Public connection metadata never includes credentials. */
    connectionStatus() {
        const connections = this.state.clients
            .filter((c) => !c.revoked)
            .map((c) => ({
                /** Stable connection identity; never the authentication token. */
                id: c.id,
                /** Display name supplied during browser handshake. */
                client: c.client,
                /** Validated browser and extension version metadata. */
                extension: c.extension,
            }));
        return {
            connected: connections.length > 0,
            useDevelopment:
                this.state.useDevelopment ?? this.options.development ?? false,
            client: connections[0]?.client ?? '',
            extension: connections[0]?.extension,
            connections,
        };
    }
    /** Persist the automatic extension selection independently of pairing. */
    async setDevelopment(value: boolean): Promise<void> {
        this.generation++;
        this.state.useDevelopment = value;
        this.handoff = undefined;
        await this.persist();
    }

    /** Immediately invalidates both active and pending connections. */
    async revoke(id?: string): Promise<void> {
        this.setup = undefined;
        this.handoff = undefined;
        this.generation++;
        for (const client of this.state.clients)
            if (!id || client.id === id) {
                client.revoked = true;
                client.grants = [];
            }
        await this.persist();
    }

    /** Closes connections before application shutdown. */
    async dispose(): Promise<void> {
        this.handoff = undefined;
        this.generation++;
        this.setup = undefined;
        this.discoveryServer?.closeAllConnections();
        await new Promise<void>((resolve) =>
            this.discoveryServer
                ? this.discoveryServer.close(() => resolve())
                : resolve(),
        );
        this.discoveryServer = undefined;
        this.server?.closeAllConnections();
        await new Promise<void>((resolve) =>
            this.server ? this.server.close(() => resolve()) : resolve(),
        );
        this.server = undefined;
        await this.writes;
    }

    /** Prunes grants immediately on Provider removal or a permission-scope change. */
    async invalidateCatalog(): Promise<void> {
        for (const client of this.state.clients)
            client.grants = this.snapshot(client).grants;
        await this.persist();
    }

    /** Produces a content-addressed snapshot; unchanged polling transfers no catalog body. */
    private snapshot(session?: BrowserClient) {
        const providers = this.options.providers();
        validateWebExtensionProviders(providers);
        const grants = (session?.revoked ? [] : (session?.grants ?? [])).filter(
            (grant) =>
                providers.some(
                    (provider) =>
                        provider.id === grant.id &&
                        webExtensionPermissionKey(provider) === grant.key,
                ),
        );
        const payload = {
            /** Bridge snapshot protocol version. */
            version: 2,
            /** Current validated Provider descriptors. */
            providers,
            /** Session grants still valid against this catalog. */
            grants,
            /** Public desktop identity for the extension UI. */
            desktop: this.options.desktop,
            /** Optional desktop wake URL; excluded from credential handling. */
            launchUrl:
                this.options.launchUrl === undefined
                    ? 'kawaikara://bridge/wake'
                    : this.options.launchUrl,
        };
        const revision = createHash('sha256')
            .update(JSON.stringify(payload))
            .digest('hex');
        return {
            ...payload,
            revision,
        };
    }

    /** Validates transport origin, authentication, payload size and current authorization. */
    private async handle(
        request: IncomingMessage,
        response: ServerResponse,
    ): Promise<void> {
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('Content-Type', 'application/json');
        /** Performs the reply operation. */
        const reply = (status: number, body: unknown) => {
            response.statusCode = status;
            response.end(JSON.stringify(body));
        };
        const isConnectionPage =
            request.method === 'GET' &&
            CONNECTION_PAGE_ROUTES.has(request.url ?? '');
        const isCurrentListener =
            isLoopbackRequestHost(request.headers.host, this.state.port) &&
            request.socket.localPort === this.state.port;
        if (isConnectionPage && isCurrentListener) {
            await this.serveConnectionPage(request, response);
            return;
        }
        const client = request.headers['x-kawaikara-client'];
        const origin = request.headers.origin;
        const validClient =
            typeof client === 'string' && isBrowserExtensionOrigin(client);
        // No web-page CORS grants, wildcard origins, DNS hostnames, cookies or query tokens.
        if (
            !isLoopbackRequestHost(
                request.headers.host,
                request.socket.localPort,
            ) ||
            !validClient ||
            (origin && origin !== client)
        ) {
            reply(403, { error: 'forbidden' });
            return;
        }
        const instanceValue = request.headers['x-kawaikara-instance'];
        const instance =
            typeof instanceValue === 'string' &&
            isConnectionInstanceId(instanceValue)
                ? instanceValue
                : undefined;
        const discovery = new URL(request.url || '/', 'http://127.0.0.1');
        if (discovery.pathname === '/v1/discover' && request.method === 'GET') {
            const url = `http://127.0.0.1:${this.state.port}`;
            const nonce = discovery.searchParams.get('nonce') || '';
            // Revoked clients may verify a moved listener so they can receive signed revocation.
            const known =
                this.state.clients.find(
                    (c) => c.client === client && c.instance === instance,
                ) ??
                this.state.clients.find(
                    (c) => c.client === client && !c.instance,
                );
            const proof =
                isLowercaseHex256(nonce) && known
                    ? createHmac('sha256', known.token)
                          .update(`${nonce}\n${url}\n${client}`)
                          .digest('hex')
                    : undefined;
            reply(200, {
                protocol: 'kawaikara-web-extension',
                adapterVersion: 2,
                development: this.options.development ?? false,
                url,
                ...(proof ? { proof } : {}),
            });
            return;
        }
        const automatic =
            request.url === '/v1/connect' && request.method === 'POST';
        const token =
            request.headers.authorization?.replace(/^Bearer /, '') ?? '';
        /** Performs the matches operation. */
        const matches = (secret: string) =>
            isLowercaseHex256(secret) &&
            isLowercaseHex256(token) &&
            timingSafeEqual(Buffer.from(secret), Buffer.from(token));
        const authenticated = this.state.clients.find(
            (c) => c.client === client && matches(c.token),
        );
        const session: BrowserClient = authenticated ??
            this.state.clients.find(
                (c) => c.client === client && c.instance === instance,
            ) ?? {
                id: randomBytes(16).toString('hex'),
                client,
                instance,
                token: '',
                grants: [],
            };
        if (authenticated?.revoked) {
            const nonce = request.headers['x-kawaikara-nonce'];
            const proof =
                typeof nonce === 'string' && isConnectionInstanceId(nonce)
                    ? createHmac('sha256', authenticated.token)
                          .update(`revoked\n${nonce}\n${client}`)
                          .digest('hex')
                    : undefined;
            reply(401, { error: 'revoked', proof });
            return;
        }
        const pairing = request.url === '/v1/pair' && request.method === 'POST';
        if (
            !automatic &&
            (pairing
                ? !this.setup ||
                  this.setup.expires < Date.now() ||
                  !matches(this.setup.token)
                : !authenticated || authenticated.revoked)
        ) {
            reply(401, { error: 'unpaired' });
            return;
        }
        const generation = this.generation;
        const authenticatedToken = session.token;
        try {
            if (request.url === '/v1/catalog' && request.method === 'GET') {
                const snapshot = this.snapshot(session);
                response.setHeader('ETag', `"${snapshot.revision}"`);
                if (
                    request.headers['if-none-match'] ===
                    `"${snapshot.revision}"`
                ) {
                    response.statusCode = 304;
                    response.end();
                } else reply(200, snapshot);
                return;
            }
            if (
                request.method !== 'POST' ||
                request.headers['content-type'] !== 'application/json'
            ) {
                reply(400, { error: 'invalid-request' });
                return;
            }
            if (this.busy) {
                reply(409, { error: 'busy' });
                return;
            }
            this.busy = true;
            try {
                let body = '';
                for await (const chunk of request) {
                    body += chunk.toString();
                    if (
                        Buffer.byteLength(body) >
                        (request.url === '/v1/configure' ? 524_288 : 16_384)
                    ) {
                        reply(413, { error: 'too-large' });
                        request.destroy();
                        return;
                    }
                }
                const parsed: unknown = JSON.parse(body || '{}');
                if (
                    generation !== this.generation ||
                    (!pairing && authenticatedToken !== session.token)
                ) {
                    reply(401, { error: 'revoked' });
                    return;
                }
                const data = bridgeRequestFields(parsed, request.url);
                const context: BridgeRequestContext = {
                    reply,
                    session,
                    client,
                    instance,
                    generation,
                    response,
                };
                await this.dispatch(context, data, request.url, {
                    automatic,
                    pairing,
                });
            } finally {
                this.busy = false;
            }
        } catch {
            if (!response.writableEnded)
                reply(400, { error: 'request-failed' });
        }
    }

    /** Serves fixed local assets after the listener/host boundary has accepted the request. */
    private async serveConnectionPage(
        request: IncomingMessage,
        response: ServerResponse,
    ): Promise<void> {
        response.setHeader('X-Content-Type-Options', 'nosniff');
        response.setHeader('Referrer-Policy', 'no-referrer');
        if (request.url === '/extension-connect.png') {
            try {
                const image = await this.options.pageImage?.();
                if (!image) throw new Error('No image');
                response.setHeader('Content-Type', 'image/png');
                response.end(image);
            } catch {
                response.statusCode = 404;
                response.end();
            }
        } else if (request.url === '/extension-connect.css') {
            response.setHeader('Content-Type', 'text/css; charset=utf-8');
            response.end(connectionPageCss);
        } else if (request.url === '/extension-connect-status.js') {
            response.setHeader(
                'Content-Type',
                'application/javascript; charset=utf-8',
            );
            response.end(connectionPageScript);
        } else {
            response.setHeader('Content-Type', 'text/html; charset=utf-8');
            response.setHeader(
                'Content-Security-Policy',
                "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
            );
            response.end(connectionPage(this.options.pageLabels?.()));
        }
    }

    /** Resolves provider operations against one authenticated catalog snapshot. */
    private async dispatch(
        context: BridgeRequestContext,
        data: Record<string, unknown>,
        route: string | undefined,
        mode: {
            /** Initial connection uses app handoff or an explicit consent prompt. */
            automatic: boolean;
            /** Explicit setup-token pairing bypasses established-session authentication. */
            pairing: boolean;
        },
    ): Promise<void> {
        const { reply, session } = context;
        const { automatic, pairing } = mode;
        if (automatic) {
            return await this.connectClient(context, data);
        }
        if (pairing) {
            return await this.pairClient(context, data);
        }
        if (route === '/v1/wake') {
            this.options.focus?.();
            reply(200, { ok: true });
            return;
        }
        if (route === '/v1/disconnect') {
            await this.revoke(session.id);
            reply(200, { ok: true });
            return;
        }
        const authorization = session.token;
        const snapshot = this.snapshot(session);
        const authorizedContext: AuthorizedBridgeRequest = {
            ...context,
            authorization,
            snapshot,
        };
        if (route === '/v1/configure') {
            return await this.configureProviders(authorizedContext, data);
        }
        const provider = snapshot.providers.find(
            (entry) => entry.id === data.providerId,
        );
        if (!provider) {
            reply(404, { error: 'provider-removed' });
            return;
        }
        const providerContext: ProviderBridgeRequest = {
            ...authorizedContext,
            provider,
        };
        if (route === '/v1/revoke') {
            session.grants = session.grants.filter(
                (grant) => grant.id !== provider.id,
            );
            await this.persist();
            reply(200, { ok: true });
            return;
        }
        if (data.revision !== snapshot.revision) {
            reply(409, { error: 'catalog-changed' });
            return;
        }
        if (route === '/v1/settings') {
            return await this.updateProviderSettings(providerContext, data);
        }
        if (route === '/v1/grant') {
            return await this.grantProvider(providerContext, data);
        }
        if (route === '/v1/invoke') {
            return await this.invokeProvider(providerContext, data);
        }
        reply(404, { error: 'unknown-operation' });
    }

    /** Handles connect client after transport authentication. */
    private async connectClient(
        context: BridgeRequestContext,
        data: Record<string, unknown>,
    ): Promise<void> {
        const { reply, session, client, generation, response } = context;
        const extension = isObject(data.extension) ? data.extension : {};

        if (data.adapterVersion !== 2) {
            reply(400, { error: 'unsupported-adapter-version' });
            return;
        }
        const ticket = this.handoff;
        const appInitiated =
            typeof data.handoff === 'string' &&
            isLowercaseHex256(data.handoff) &&
            ticket &&
            ticket.expires >= Date.now() &&
            timingSafeEqual(
                Buffer.from(ticket.token),
                Buffer.from(data.handoff),
            );
        if (data.handoff !== undefined && !appInitiated) {
            reply(403, { error: 'handoff-expired-or-invalid' });
            return;
        }
        if (
            appInitiated &&
            ticket.development !== (extension.development === true)
        ) {
            reply(409, { error: 'extension-channel-mismatch' });
            return;
        }
        if (appInitiated) this.handoff = undefined;
        if (!appInitiated && Date.now() < this.nextConnectAt) {
            reply(429, { error: 'connection-rate-limited' });
            return;
        }
        this.nextConnectAt = Date.now() + 10_000;
        if (
            (!appInitiated &&
                !(await this.options.confirm(
                    `Connect browser extension ${client}? Site access is approved separately.`,
                ))) ||
            generation !== this.generation ||
            response.destroyed
        ) {
            reply(403, { error: 'denied' });
            return;
        }
        if (session.revoked) session.grants = [];
        this.setup = undefined;
        this.handoff = undefined;
        this.generation++;
        return await this.completePairing(context, data.extension);
    }

    /** Handles pair client after transport authentication. */
    private async pairClient(
        context: BridgeRequestContext,
        data: Record<string, unknown>,
    ): Promise<void> {
        const { reply, client, generation } = context;

        if (data.adapterVersion !== 2) {
            reply(400, { error: 'unsupported-adapter-version' });
            return;
        }
        const pending = this.setup;
        this.setup = undefined;
        if (
            !(await this.options.confirm(
                `Connect browser extension ${client}? Site access is approved separately.`,
            )) ||
            generation !== this.generation ||
            !pending ||
            pending.expires < Date.now()
        ) {
            reply(403, { error: 'denied' });
            return;
        }
        return await this.completePairing(context, data.extension);
    }

    /** Handles configure providers after transport authentication. */
    private async configureProviders(
        context: AuthorizedBridgeRequest,
        data: Record<string, unknown>,
    ): Promise<void> {
        const {
            reply,
            session,
            generation,
            response,
            authorization,
            snapshot,
        } = context;

        if (data.revision !== snapshot.revision) {
            reply(409, { error: 'catalog-changed' });
            return;
        }
        if (
            !Array.isArray(data.changes) ||
            !data.changes.length ||
            data.changes.length > snapshot.providers.length
        ) {
            reply(400, { error: 'invalid-changes' });
            return;
        }
        const ids = new Set<string>();
        const next = new Map(snapshot.grants.map((grant) => [grant.id, grant]));
        const summary: string[] = [];
        for (const change of data.changes) {
            if (!isObject(change) || typeof change.providerId !== 'string') {
                reply(400, { error: 'invalid-changes' });
                return;
            }
            if (
                typeof change.enabled !== 'boolean' ||
                ids.has(change.providerId)
            ) {
                reply(400, { error: 'invalid-changes' });
                return;
            }
            ids.add(change.providerId);
            const entry = snapshot.providers.find(
                (provider) => provider.id === change.providerId,
            );
            if (!entry) {
                reply(404, { error: 'provider-removed' });
                return;
            }
            if (change.enabled) {
                const settings = webExtensionSettings(
                    entry,
                    change.settings ?? {},
                );
                next.set(entry.id, {
                    id: entry.id,
                    key: webExtensionPermissionKey(entry),
                    actions: [...entry.actions],
                    settings,
                });
                summary.push(
                    `${entry.title} (${entry.id}) — ${snapshot.grants.some((grant) => grant.id === entry.id) ? 'Update' : 'Enable'}\nSites: ${entry.domains.join(', ')}\nActions: ${Object.values(
                        entry.actionDefinitions,
                    )
                        .map((action) => action.title)
                        .join(
                            ', ',
                        )}\nDOM access: ${Boolean(entry.domActions?.length)}\nSettings: ${
                        Object.entries(settings)
                            .map(([key, value]) => `${key}: ${value}`)
                            .join(', ') || 'None'
                    }`,
                );
            } else {
                next.delete(entry.id);
                summary.push(`${entry.title} (${entry.id}) — Disable`);
            }
        }
        if (
            !(await this.options.confirm(
                `${data.changes.length} Provider changes\n\n${summary.join('\n\n')}`,
            ))
        ) {
            reply(403, { error: 'denied' });
            return;
        }
        const authorizationChanged =
            generation !== this.generation ||
            authorization !== session.token ||
            session.revoked;
        if (authorizationChanged || response.destroyed) {
            reply(409, { error: 'authorization-changed' });
            return;
        }
        if (this.snapshot(session).revision !== snapshot.revision) {
            reply(409, { error: 'authorization-changed' });
            return;
        }
        const previous = session.grants;
        session.grants = [...next.values()];
        try {
            await this.persist();
        } catch (error) {
            session.grants = previous;
            throw error;
        }
        reply(200, { ok: true });
        return;
    }

    /** Handles update provider settings after transport authentication. */
    private async updateProviderSettings(
        context: ProviderBridgeRequest,
        data: Record<string, unknown>,
    ): Promise<void> {
        const { reply, session, provider } = context;

        const grant = session.grants.find(
            (entry) =>
                entry.id === provider.id &&
                entry.key === webExtensionPermissionKey(provider),
        );
        if (!grant) {
            reply(403, { error: 'provider-disabled' });
            return;
        }
        grant.settings = webExtensionSettings(provider, data.settings);
        await this.persist();
        reply(200, { ok: true });
        return;
    }

    /** Handles grant provider after transport authentication. */
    private async grantProvider(
        context: ProviderBridgeRequest,
        data: Record<string, unknown>,
    ): Promise<void> {
        const { reply, session, authorization, provider } = context;

        if (!hasExactDeclaredActions(data.actions, provider.actions)) {
            reply(400, { error: 'invalid-actions' });
            return;
        }
        const settings = webExtensionSettings(provider, data.settings ?? {});
        const key = webExtensionPermissionKey(provider);
        if (
            !(await this.options.confirm(
                `${provider.title} (${provider.id})\nSites (including subdomains): ${provider.domains.join(', ')}\nActions: ${data.actions.join(', ')}\nDOM access: ${Boolean(provider.domActions?.length)}`,
            ))
        ) {
            reply(403, { error: 'denied' });
            return;
        }
        const current = this.snapshot(session).providers.find(
            (entry) => entry.id === provider.id,
        );
        if (authorization !== session.token || session.revoked) {
            reply(409, { error: 'authorization-changed' });
            return;
        }
        if (!current || key !== webExtensionPermissionKey(current)) {
            reply(409, { error: 'authorization-changed' });
            return;
        }
        session.grants = [
            ...session.grants.filter((grant) => grant.id !== provider.id),
            {
                id: provider.id,
                key,
                settings,
                actions: [...new Set<WebExtensionAction>(data.actions)],
            },
        ];
        await this.persist();
        reply(200, { ok: true });
        return;
    }

    /** Handles invoke provider after transport authentication. */
    private async invokeProvider(
        context: ProviderBridgeRequest,
        data: Record<string, unknown>,
    ): Promise<void> {
        const { reply, snapshot, provider } = context;

        const grant = snapshot.grants.find((entry) => entry.id === provider.id);
        if (
            typeof data.action !== 'string' ||
            !grant?.actions.includes(data.action)
        ) {
            reply(403, { error: 'permission-denied' });
            return;
        }
        if (
            typeof data.url !== 'string' ||
            resolveWebExtensionProvider([provider], data.url)?.id !==
                provider.id
        ) {
            reply(403, { error: 'permission-denied' });
            return;
        }
        if (
            typeof data.requestId !== 'string' ||
            !isBridgeRequestId(data.requestId)
        ) {
            reply(403, { error: 'permission-denied' });
            return;
        }
        if (this.requests.has(data.requestId)) {
            reply(409, { error: 'duplicate-request' });
            return;
        }
        if (this.requests.size >= 4096) {
            reply(429, { error: 'session-request-limit' });
            return;
        }
        this.requests.add(data.requestId);
        const target = new URL(data.url);
        target.protocol = 'https:';
        const result = await this.options.execute(
            provider.id,
            data.action,
            target.href,
            webExtensionSettings(provider, grant.settings ?? {}),
        );
        if (
            !isPermittedBrowserEffect(
                result,
                provider.actionDefinitions[data.action]?.clipboard,
            )
        ) {
            reply(400, { error: 'invalid-browser-effect' });
            return;
        }
        reply(200, {
            ok: true,
            ...(result?.clipboard === undefined
                ? {}
                : { clipboard: result.clipboard }),
        });
        return;
    }

    /** Commits the shared pairing result after the selected consent flow has completed. */
    private async completePairing(
        context: BridgeRequestContext,
        extension: unknown,
    ): Promise<void> {
        const { session, client, instance, reply } = context;
        session.client = client;
        session.extension = browserClientExtension(extension, client);
        session.token = randomBytes(32).toString('hex');
        session.instance = instance;
        session.revoked = false;
        this.state.clients = [
            ...this.state.clients.filter((c) => c.id !== session.id),
            session,
        ];
        await this.persist();
        reply(200, {
            token: session.token,
            adapterVersion: 2,
            launchUrl:
                this.options.launchUrl === undefined
                    ? 'kawaikara://bridge/wake'
                    : this.options.launchUrl,
        });
        return;
    }

    /** Atomically stores credentials with owner-only POSIX permissions. */
    private persist(): Promise<void> {
        const state = JSON.stringify(this.state);
        this.writes = this.writes
            .catch(() => undefined)
            .then(async () => {
                await mkdir(path.dirname(this.options.statePath), {
                    recursive: true,
                });
                const temporary = `${this.options.statePath}.tmp`;
                await writeFile(temporary, state, { mode: 0o600 });
                await rename(temporary, this.options.statePath);
            });
        return this.writes;
    }
}

/** Transport lifetime shared by one authenticated request and its consent operation. */
interface BridgeRequestContext {
    /** Sends the bounded protocol result through this request’s response. */
    reply(status: number, body: unknown): void;
    /** Mutable session whose identity must be rechecked after consent. */
    session: BrowserClient;
    /** Validated browser-extension origin. */
    client: string;
    /** Optional installation/profile identity supplied by the extension. */
    instance: string | undefined;
    /** Bridge generation captured before asynchronous body and consent processing. */
    generation: number;
    /** Response lifetime used to reject an abandoned consent operation. */
    response: ServerResponse;
}
/** Immutable authorization snapshot captured before provider operations. */
interface AuthorizedBridgeRequest extends BridgeRequestContext {
    /** Captured token; session rotation invalidates this operation. */
    authorization: string;
    /** Catalog and grants resolved together before provider dispatch. */
    snapshot: ReturnType<WebExtensionBridge['snapshot']>;
}
/** Provider resolution belongs to the same catalog snapshot as its authority. */
interface ProviderBridgeRequest extends AuthorizedBridgeRequest {
    /** Provider descriptor from the captured catalog. */
    provider: WebExtensionProvider;
}
function bridgeRequestFields(
    value: unknown,
    route: string | undefined,
): Record<string, unknown> {
    if (isObject(value)) return value;
    if (value === null && route !== '/v1/wake' && route !== '/v1/disconnect')
        throw new Error('Invalid request body.');
    return {};
}

function isPermittedBrowserEffect(
    value: unknown,
    clipboardAllowed: boolean | undefined,
): boolean {
    if (value === undefined) return true;
    if (!isRecord(value)) return false;
    if (Object.keys(value).some((key) => key !== 'clipboard')) return false;
    if (value.clipboard === undefined) return true;
    return (
        Boolean(clipboardAllowed) && isBoundedString(value.clipboard, 16_384)
    );
}
