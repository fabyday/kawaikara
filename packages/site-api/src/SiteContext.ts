import type { Disposable } from './Disposable';
import type { CapabilityRegistry } from './PluginAPI';
import type { VideoEffectsAPI } from './VideoEffects';

/** Defines the new window policy type. */
export type NewWindowPolicy =
    | 'external'
    | 'viewer'
    | 'popup'
    | 'deny'
    | 'default';

/** Defines the external login result type. */
export type ExternalLoginResult = 'completed' | 'cancelled';

/** Describes the external login options contract. */
export interface ExternalLoginOptions {
    /** The start URL value. */
    readonly startUrl: string;
    /**
     * Activate a login control once the temporary browser has rendered the
     * start page. This avoids asking the user to repeat the click that already
     * initiated external login in Kawaikara.
     */
    readonly autoActivate?: {
        /** The selector value. */
        readonly selector: string;
        /** The fallback labels value. */
        readonly fallbackLabels?: readonly string[];
    };
    /** A regular-expression source matched against the external page URL. */
    readonly completionUrlPattern: string;
    /** The completion URL flags value. */
    readonly completionUrlFlags?: string;
    /** Viewer URL restored after the external login browser closes. */
    readonly returnUrl?: string;
    /** Human-readable site name displayed by the temporary login view. */
    readonly siteTitle?: string;
    /** Locale used by the temporary login view. */
    readonly locale?: string;
    /**
     * HTTPS origins whose existing site data is cleared before the external
     * browser's cookies are imported. Use only for sites whose login state is
     * not safe to merge with an existing embedded-browser session.
     */
    readonly resetSessionOrigins?: readonly string[];
    /**
     * Replace every cookie in the target Electron Session with the completed
     * external browser's cookie jar. The external browser remains temporary;
     * no browser storage other than cookies is transferred.
     */
    readonly replaceSessionCookies?: boolean;
    /**
     * Seed the temporary external browser with the target Session's cookies.
     * Use only with a dedicated authentication profile. This preserves existing
     * accounts when a service opens an add-account flow.
     */
    readonly seedSessionCookies?: boolean;
    /**
     * Cookie conversion used while importing the completed browser cookie jar.
     * `domain-scoped-https` matches the legacy main-branch behavior required by
     * services whose anti-bot cookies depend on Chromium's HTTPS source scope.
     */
    readonly cookieImportMode?: 'preserve-source' | 'domain-scoped-https';
    /** Limit imported cookies to these domains and their subdomains. Omit to import all domains. */
    readonly cookieImportDomains?: readonly string[];
    /** Wait for the external browser process to close before restoring the viewer. */
    readonly awaitBrowserCleanup?: boolean;
    /** Milliseconds the captured cookie jar must remain unchanged before import. */
    readonly cookieSettleMs?: number;
    /** Required unpartitioned name/domain cookies, checked before clearing existing site data. */
    readonly requiredCookies?: readonly SiteCookieMetadata[];
    /** Reject cookie write/verification failures instead of reporting login completion. */
    readonly strictCookieSynchronization?: boolean;
}

/** Describes the site external browser contract. */
export interface SiteExternalBrowser {
    /**
     * Open the temporary external-login browser and synchronize its completed cookies
     * according to options. Resolves to completed or cancelled; setup, required-cookie
     * and strict synchronization failures may reject. Cancellation is not proof of
     * successful authentication.
     */
    login(options: ExternalLoginOptions): Promise<ExternalLoginResult>;
    /**
     * Ask the host to close the current temporary external-login browser and await its
     * close operation. This is cleanup, not a way to report login success.
     */
    close(): Promise<void>;
}

/** Describes the site cookie metadata contract. */
export interface SiteCookieMetadata {
    /** The name value. */
    readonly name: string;
    /** The domain value. */
    readonly domain: string;
}

/** Describes the site cookie query contract. */
export interface SiteCookieQuery {
    /** HTTPS host names. A parent host also includes its subdomains. */
    readonly domains: readonly string[];
}

/** Describes the site cookie clear options contract. */
export interface SiteCookieClearOptions extends SiteCookieQuery {
    /** Omit to remove every cookie in the requested domains. */
    readonly names?: readonly string[];
}

/** Describes the site cookie store contract. */
export interface SiteCookieStore {
    /** Returns cookie names and domains only. Cookie values are never exposed. */
    list(options: SiteCookieQuery): Promise<readonly SiteCookieMetadata[]>;
    /**
     * Remove cookies in the requested domain scope, optionally limited to names, and
     * return the removal count. Omitted names includes all cookies in that scope. This
     * does not clear localStorage or other site data.
     */
    clear(options: SiteCookieClearOptions): Promise<number>;
}

/** Describes the site actions contract. */
export interface SiteActions {
    /**
     * Create a host-routed action URL for a stable action id. Navigating the page to
     * it dispatches a registered Plugin action or Provider.onAction; this call only
     * creates the URL and does not execute the action.
     */
    createUrl(action: string): string;
}

/** Describes the site browser identity options contract. */
export interface SiteBrowserIdentityOptions {
    /** A complete UA used on every OS, or `chromium` to strip app tokens from the runtime UA. */
    readonly userAgent?: string;
    /** Literal HTTP header overrides applied to matching HTTPS requests. Names are case-insensitive. */
    readonly requestHeaderOverrides?: Readonly<Record<string, string>>;
    /** HTTPS hosts receiving the identity headers. Omit to cover every HTTPS request. */
    readonly requestHosts?: readonly string[];
    /** Omit or use `auto` for the Chrome UA’s brand list, or supply a literal Sec-CH-UA header. */
    readonly clientHints?: 'auto' | string;
}

/** Describes the site browser contract. */
export interface SiteBrowser {
    /** Applies the identity to the viewer, popups, and matching requests until disposed. */
    useIdentity(options: SiteBrowserIdentityOptions): Disposable;
}

/** Describes the site viewer contract. */
export interface SiteViewer {
    /**
     * Navigate to an HTTP(S) URL or a Provider-relative HTML document using the host navigation service.
     * Remote URLs require navigation permission; local HTML requires internal-view. Resolves after the host load operation; a
     * rejected navigation must be handled by the caller. This does not guarantee that
     * asynchronous site content or a player is ready.
     */
    loadURL(url: string): Promise<void>;
    /** Sends a bounded event to this activation's local document, returning false before it is mounted. */
    postMessage(name: string, ...args: unknown[]): boolean;
}

/** Defines the site page phase type. */
export type SitePagePhase = 'dom-ready' | 'did-finish-load' | 'frame-ready';
/** Defines the site page frame scope type. */
export type SitePageFrameScope = 'main' | 'all';

/** Describes the site page injection contract. */
export interface SitePageInjection {
    /** Host-supplied activation cancellation; prevents queued work after Plugin disable. */
    readonly signal?: AbortSignal;
    /** Stable, Provider-scoped name used in diagnostics. */
    readonly id: string;
    /** Rebuilt before every pass so settings and action URLs can stay current. */
    readonly source: string | (() => string | Promise<string>);
    /** Page-world teardown run by the host when the registration is disposed. */
    readonly cleanup?: string;
    /** Defaults to dom-ready and did-finish-load. */
    readonly phases?: readonly SitePagePhase[];
    /** Defaults to the main document. */
    readonly frames?: SitePageFrameScope;
    /** Also install immediately in the current document. Defaults to false. */
    readonly runImmediately?: boolean;
}

/**
 * Application-owned page pipeline. It centralizes document lifecycle retries,
 * frame traversal, failure isolation, diagnostics, and teardown for Providers.
 */
export interface SitePagePipeline {
    /**
     * Register an injection under a unique id and attach the requested lifecycle
     * hooks. Invalid ids, duplicate ids, empty/unknown phases and invalid frame scopes
     * throw. Returns a disposable that removes hooks and starts the optional cleanup
     * script. Lifecycle execution failures are logged rather than thrown from
     * registration.
     */
    register(injection: SitePageInjection): Disposable;
    /**
     * Rebuild and rerun a registered injection in the current document/frame scope. An
     * unknown id rejects. Source creation or page execution failures are logged by the
     * pipeline; successful promise resolution is not proof that a DOM change occurred.
     */
    refresh(id: string): Promise<void>;
    /**
     * Execute a JavaScript source string once in the current main document and return
     * its result. Logs and rethrows execution failures, inactive-view errors and
     * pre-execution cancellation. T is a compile-time expectation, not runtime
     * validation. Cancellation does not interrupt code already running in the page.
     */
    execute<T = unknown>(
        id: string,
        source: string,
        signal?: AbortSignal,
        /** Preserve activation only for operations directly requested by a user, such as playback. */
        userGesture?: boolean,
    ): Promise<T>;
    /**
     * Execute sequentially in the currently live main frame and descendant frames.
     * Returns only successful results; individual frame failures are skipped and
     * summarized in diagnostics. Cancellation or loss of the active view rejects the
     * operation. Results are not indexed by the original frame positions.
     */
    executeInAllFrames<T = unknown>(
        id: string,
        source: string,
        signal?: AbortSignal,
    ): Promise<readonly T[]>;
    /**
     * Subscribe to a page lifecycle signal and return an unsubscribe handle. Does not
     * replay earlier events or observe every SPA route transition. The host does not
     * await the callback before emitting later events; avoid assuming callbacks cannot
     * overlap.
     */
    on(phase: SitePagePhase, listener: () => void | Promise<void>): Disposable;
    /** Send one trusted keyboard press to the active page. */
    sendKeyPress(key: string): void;
    /** @internal Kawaikara owns the pipeline lifecycle. */
    dispose(): void;
}

/** Describes the site logger contract. */
export interface SiteLogger {
    /**
     * Record diagnostic details under this integration’s log scope at debug level.
     * Keep arguments small and omit credentials, cookies and full injected source.
     */
    debug(message: string, ...args: unknown[]): void;
    /**
     * Record a normal lifecycle or user-action milestone under this integration’s log
     * scope. Do not log every animation frame or repeated polling iteration.
     */
    info(message: string, ...args: unknown[]): void;
    /**
     * Record a recoverable failure or degraded feature with useful operation context.
     * Logging does not throw or retry the operation on the caller’s behalf.
     */
    warn(message: string, ...args: unknown[]): void;
    /**
     * Record a failed operation under this integration’s log scope. This does not
     * replace throwing or returning a failure when the caller needs that outcome.
     */
    error(message: string, ...args: unknown[]): void;
}

/** Describes the site locale context contract. */
export interface SiteLocaleContext {
    /** Resolved app locale, or system when Electron should use the OS locale. */
    readonly app: string;
    /** Resolved locale for the Bundle that owns the current Provider. */
    readonly plugin: string;
    /** Resolved locale for the current site. */
    readonly site: string;
}

/** Describes the site context contract. */
export interface SiteContext {
    /** Optional technically supported video-effect host, independent of site identity. */
    readonly videoEffects?: VideoEffectsAPI;
    /** Versioned services shared with attached Plugins, scoped to this activation. */
    readonly capabilities?: CapabilityRegistry;
    /** The viewer value. */
    readonly viewer: SiteViewer;
    /** Available only with the network-interception permission. */
    readonly browser?: SiteBrowser;
    /** Available only to Providers that declare the script-injection permission. */
    readonly page?: SitePagePipeline;
    /** The logger value. */
    readonly logger: SiteLogger;
    /** The actions value. */
    readonly actions: SiteActions;
    /** The external browser value. */
    readonly externalBrowser: SiteExternalBrowser;
    /** Available only to Providers that declare the cookies permission. */
    readonly cookies?: SiteCookieStore;
    /** Optional in Site API v1 for source compatibility. */
    readonly locale?: SiteLocaleContext;
    /**
     * Ask the host to open a permitted URL in the system browser. This transfers
     * navigation out of the embedded viewer; it does not share the Provider session or
     * complete an external login flow.
     */
    openExternal(url: string): Promise<void>;
}
