import type {
    ProviderRuntime,
    ProviderRuntimeContext,
} from './ProviderRuntime';
import type {
    ExternalAppIntegration,
    ExternalApps,
    ExternalAppResult,
} from './ExternalApps';
import type {
    WebExtensionDescriptor,
    WebExtensionInvocation,
    WebExtensionResult,
} from './WebExtension';
import { DisposableStore } from './Disposable';
import type { ProviderFileDropDescriptor } from './DragDrop';
import type {
    PictureInPictureSubtitleController,
    ProviderPictureInPictureSession,
} from './PictureInPictureSubtitles';
import { webPopupPolicy } from './SiteUtilities';
import type {
    NewWindowPolicy,
    SiteBrowserIdentityOptions,
    SiteContext,
} from './SiteContext';
import type {
    ShortFormVideoDescriptor,
    ShortFormVideoPublisher,
} from './ShortFormVideo';

/** Defines the site permission type. */
export type SitePermission =
    | 'navigation'
    | 'internal-view'
    | 'node-modules'
    | 'native-modules'
    | 'plugin-view'
    | 'script-injection'
    | 'cookies'
    | 'network-interception'
    | 'external-browser'
    | 'web-extension';

/** Describes the site menu descriptor contract. */
export interface SiteMenuDescriptor {
    /** The category value. */
    readonly category: string;
    /** The order value. */
    readonly order?: number;
    /** The icon value. */
    readonly icon?: string;
    /** Panels displayed in the shared PluginView area while this Provider is selected. */
    readonly panels?: readonly PluginViewPanelDescriptor[];
}

/** Defines the plugin view panel content type. */
export type PluginViewPanelContent =
    | {
          /** Provider-owned HTML loaded in an isolated menu frame with a scoped Site API client. */
          readonly kind: 'document';
          /** HTML path relative to this Provider directory; absolute URLs and traversal are rejected. */
          readonly url: string;
      }
    | {
          /** A sandboxed document with no Kawaikara IPC or parent-origin access. */
          readonly kind: 'html';
          /** The HTML value. */
          readonly html: string;
      };

/** Describes the plugin view panel descriptor contract. */
export interface PluginViewPanelDescriptor {
    /** Stable id scoped to the owning Provider or Plugin. */
    readonly id: string;
    /** Display title. Duplicate titles are allowed because selection uses the scoped id. */
    readonly title: ProviderLocalizedText;
    /** The order value. */
    readonly order?: number;
    /** The content value. */
    readonly content: PluginViewPanelContent;
}

/** Describes the site shortcut descriptor contract. */
export interface SiteShortcutDescriptor {
    /** Electron accelerator used until the user supplies an override. */
    readonly defaultKey?: string;
    /** Provider-local actions added to the shared Shortcut preference page. */
    readonly actions?: readonly SiteActionShortcutDescriptor[];
}

/** Describes the site action shortcut descriptor contract. */
export interface SiteActionShortcutDescriptor {
    /** Provider code or its local renderer handles this action. */
    readonly target?: 'provider' | 'renderer';
    /** Extra modifiers the renderer may interpret as precision variants. */
    readonly modifierVariants?: readonly ('control' | 'alt')[];
    /** Globally unique preference id, conventionally provider:<provider-id>:<action>. */
    readonly id: string;
    /** The title value. */
    readonly title: ProviderLocalizedText;
    /** The description value. */
    readonly description?: ProviderLocalizedText;
    /** The default key value. */
    readonly defaultKey: string;
    /** Value delivered to AbstractProvider.onAction while this Provider is active. */
    readonly action: string;
}

/** Defines the provider localized text type. */
export type ProviderLocalizedText = string | Readonly<Record<string, string>>;

/** Describes the provider setting list item contract. */
export interface ProviderSettingListItem {
    /** The ID value. */
    readonly id: string;
    /** The label value. */
    readonly label: string;
    /** The description value. */
    readonly description?: string;
    /** The image URL value. */
    readonly imageUrl?: string;
}

/** Describes the provider setting descriptor base contract. */
interface ProviderSettingDescriptorBase {
    /** Enables the control only when another setting has this effective value. */
    readonly enabledWhen?: {
        /** Key in the same Provider settings record. */
        readonly key: string;
        /** Required scalar value. */
        readonly equals: boolean | number | string;
    };
    /** The key value. */
    readonly key: string;
    /** The title value. */
    readonly title: ProviderLocalizedText;
    /** The description value. */
    readonly description?: ProviderLocalizedText;
}

/** Describes the provider boolean setting descriptor contract. */
export interface ProviderBooleanSettingDescriptor
    extends ProviderSettingDescriptorBase {
    /** The type value. */
    readonly type: 'boolean';
    /** Whether the default value option is enabled. */
    readonly defaultValue: boolean;
    /** Recreate the Provider and reload its page when this value changes. */
    readonly reloadOnChange?: boolean;
}

/** Describes the provider item list setting descriptor contract. */
export interface ProviderItemListSettingDescriptor
    extends ProviderSettingDescriptorBase {
    /** The type value. */
    readonly type: 'item-list';
    /** The empty text value. */
    readonly emptyText?: ProviderLocalizedText;
}

/** Defines the provider setting descriptor type. */
export interface ProviderSelectSettingDescriptor
    extends ProviderSettingDescriptorBase {
    /** Single-choice control rendered by the App. */
    readonly type: 'select';
    /** Optional radio cards retain a descriptive choice layout. */
    readonly presentation?: 'select' | 'radio';
    /** Value used when persisted data is absent or invalid. */
    readonly defaultValue: string;
    /** Stable values and Bundle-localized display names. */
    readonly options: readonly {
        /** Persisted identifier, not translated. */
        readonly value: string;
        /** Localized display name. */
        readonly label: ProviderLocalizedText;
        /** Help text shown alongside a radio choice. */
        readonly description?: ProviderLocalizedText;
    }[];
    /** Optional compatibility behavior for document patches. */
    readonly reloadOnChange?: boolean;
}

/** Bounded number control rendered and stored by Kawaikara. */
export interface ProviderNumberSettingDescriptor
    extends ProviderSettingDescriptorBase {
    /** Numeric input discriminant. */
    readonly type: 'number';
    /** Value used before the user saves a setting. */
    readonly defaultValue: number;
    /** Inclusive lower bound. */
    readonly min: number;
    /** Inclusive upper bound. */
    readonly max: number;
    /** Positive increment for the input. */
    readonly step?: number;
    /** Localized unit displayed after the number. */
    readonly unit?: ProviderLocalizedText;
    /** Whether changing the value recreates the Provider. */
    readonly reloadOnChange?: boolean;
}

/** Supported Provider and Plugin preference controls. */
export type ProviderSettingDescriptor =
    | ProviderNumberSettingDescriptor
    | ProviderBooleanSettingDescriptor
    | ProviderSelectSettingDescriptor
    | ProviderItemListSettingDescriptor;

/** Describes the provider setting category descriptor contract. */
export interface ProviderSettingCategoryDescriptor {
    /** The ID value. */
    readonly id: string;
    /** The title value. */
    readonly title: ProviderLocalizedText;
    /** The description value. */
    readonly description?: ProviderLocalizedText;
    /** The settings value. */
    readonly settings: readonly ProviderSettingDescriptor[];
}

/** Describes the provider settings descriptor contract. */
export interface ProviderSettingsDescriptor {
    /** The categories value. */
    readonly categories: readonly ProviderSettingCategoryDescriptor[];
}

/** Describes the site locale descriptor contract. */
export interface SiteLocaleDescriptor {
    /** Provider-relative JSON resource containing locale -> message key -> text. */
    readonly resource?: string;
    /** Locales the site integration can receive through SiteContext.locale. */
    readonly supportedLocales?: readonly string[];
    /** Falls back to the containing plugin locale when omitted or set to inherit. */
    readonly defaultLocale?: string;
}

/** Describes the site isolation descriptor contract. */
export interface SiteIsolationDescriptor {
    /**
     * Plugin-local browser profile id used by default. Omit it to isolate the
     * site in its own persistent Session.
     */
    readonly defaultBrowserProfile?: string;
    /** Marks a DRM integration so the app can warn before sharing its Session. */
    readonly drm?: boolean;
}

/** Describes the site picture in picture descriptor contract. */
export interface SitePictureInPictureDescriptor {
    /**
     * Exposes Kawaikara's unified PiP action for this provider. Disable it for
     * integrations that never present video (for example, books or music-only
     * services). Route-level eligibility still belongs in
     * allowPictureInPicture().
     */
    readonly enabled?: boolean;
    /**
     * Hides and disables the Provider page's own PiP controls so every PiP
     * transition stays inside Kawaikara's unified window lifecycle. Defaults to
     * true independently of whether the Provider exposes Kawaikara PiP.
     */
    readonly suppressPageControls?: boolean;
    /**
     * Controls page-originated HTML video PiP requests while page controls are
     * suppressed. `block` is the default. `transient` lets a site's automatic
     * request enter briefly and then closes it, preserving SPA enter/leave
     * cleanup hooks without exposing a second user-controlled PiP lifecycle.
     */
    readonly pageRequestPolicy?: 'block' | 'transient' | 'allow';
    /** Provider-specific selectors added to Kawaikara's generic PiP controls. */
    readonly pageControlSelectors?: readonly string[];
    /**
     * Page-rendered overlays that remain visible above the video in unified PiP.
     * @deprecated Implement createPictureInPictureSubtitleController instead.
     * Retained for existing external bundles; built-in Providers use the method API.
     */
    readonly contentOverlaySelectors?: readonly string[];
}

/** Describes the site address descriptor contract. */
export interface SiteAddressDescriptor {
    /** Host names accepted by the shared Kawaikara address bar. Subdomains match too. */
    readonly hosts: readonly string[];
}

/** Describes the provider metadata contract. */
export interface ProviderMetadata {
    /** External app identities this Provider may discover and invoke. */
    readonly externalApps?: readonly string[];
    /**
     * Public distribution manifests keyed by a declared external app ID; data only,
     * never executable adapters.
     */
    readonly externalAppManifests?: Readonly<Record<string, string>>;
    /** Manifest-owned browser descriptors, separate from in-app script injection. */
    readonly webExtension?: WebExtensionDescriptor;
    /** Manifest-owned OS file-drop registration, available before activation. */
    readonly fileDrop?: ProviderFileDropDescriptor;
    /** The ID value. */
    readonly id: string;
    /** The title value. */
    readonly title: string;
    /** The description value. */
    readonly description?: string;
    /** The menu value. */
    readonly menu: SiteMenuDescriptor;
    /** The shortcut value. */
    readonly shortcut?: SiteShortcutDescriptor;
    /** The settings value. */
    readonly settings?: ProviderSettingsDescriptor;
    /** The short form video value. */
    readonly shortFormVideo?: ShortFormVideoDescriptor;
    /** The locale value. */
    readonly locale?: SiteLocaleDescriptor;
    /** Whether the isolation option is enabled. */
    readonly isolation?: SiteIsolationDescriptor;
    /** The picture in picture value. */
    readonly pictureInPicture?: SitePictureInPictureDescriptor;
    /** The address value. */
    readonly address?: SiteAddressDescriptor;
    /** Browser identity applied by the app before Provider.load(). */
    readonly browserIdentity?: SiteBrowserIdentityOptions;
    /** The permissions value. */
    readonly permissions?: readonly SitePermission[];
}

/**
 * Code-owned Provider descriptors. Keep installation/discovery metadata in
 * the manifest; settings and site-specific runtime policy belong here, with
 * translated copy imported from the Provider's locale resource.
 */
export type ProviderDecoratorMetadata = Partial<
    Omit<
        ProviderMetadata,
        | 'id'
        | 'title'
        | 'description'
        | 'permissions'
        | 'menu'
        | 'shortcut'
        | 'settings'
        | 'fileDrop'
        | 'webExtension'
        | 'externalApps'
        | 'externalAppManifests'
    >
> & {
    /** The menu value. */
    readonly menu?: Omit<SiteMenuDescriptor, 'panels'> & {
        /** The panels value. */
        readonly panels?: readonly (Omit<PluginViewPanelDescriptor, 'title'> & {
            /** The title value. */
            readonly title?: ProviderLocalizedText;
        })[];
    };
    /** The shortcut value. */
    readonly shortcut?: Omit<SiteShortcutDescriptor, 'actions'> & {
        /** The actions value. */
        readonly actions?: readonly (Omit<
            SiteActionShortcutDescriptor,
            'title'
        > & {
            /** The title value. */
            readonly title?: ProviderLocalizedText;
        })[];
    };
    /** The settings value. */
    readonly settings?: {
        /** The categories value. */
        readonly categories: readonly (Omit<
            ProviderSettingCategoryDescriptor,
            'title' | 'settings'
        > & {
            /** The title value. */
            readonly title?: ProviderLocalizedText;
            /** The settings value. */
            readonly settings: readonly (
                | (Omit<ProviderNumberSettingDescriptor, 'title'> & {
                      /** Localized number label. */ readonly title?: ProviderLocalizedText;
                  })
                | (Omit<ProviderSelectSettingDescriptor, 'title'> & {
                      /** Localized choice label. */ readonly title?: ProviderLocalizedText;
                  })
                | (Omit<ProviderBooleanSettingDescriptor, 'title'> & {
                      /** The title value. */
                      readonly title?: ProviderLocalizedText;
                  })
                | (Omit<ProviderItemListSettingDescriptor, 'title'> & {
                      /** The title value. */
                      readonly title?: ProviderLocalizedText;
                  })
            )[];
        })[];
    };
};

/** Describes the site request details contract. */
export interface SiteRequestDetails {
    /** The URL value. */
    readonly url: string;
    /** The method value. */
    readonly method: string;
    /** The request headers value. */
    readonly requestHeaders: Readonly<Record<string, string>>;
}

/** Describes the site request redirect contract. */
export interface SiteRequestRedirect {
    /** Whether the cancel option is enabled. */
    readonly cancel?: boolean;
    /** The redirect URL value. */
    readonly redirectURL?: string;
}

/** Defines the site request headers type. */
export type SiteRequestHeaders = Record<string, string>;

/** Defines the provider setting value type. */
export type ProviderSettingValue =
    | boolean
    | number
    | string
    | null
    | readonly ProviderSettingListItem[];
/** Defines the provider settings type. */
export type ProviderSettings = Readonly<Record<string, ProviderSettingValue>>;

/**
 * Base lifecycle and policies for every Provider, independent of its loading strategy.
 * Implement load() to open a bundle-local document or orchestrate custom navigation
 * through SiteContext. Concrete subclasses need a public SiteContext constructor.
 * Kawaikara applies initial settings before load() and calls unload() on retirement;
 * the inherited unload() disposes subscriptions. This class does not navigate or
 * register page lifecycle hooks automatically. AbstractUrlProvider adds that
 * convenience, with the same permission checks and host-owned capabilities.
 */
export abstract class AbstractProvider {
    /** The subscriptions value. */
    protected readonly subscriptions = new DisposableStore();

    /** Creates an instance of AbstractProvider. */
    protected constructor(
        /** The context value. */
        protected readonly context: SiteContext,
    ) {}

    /**
     * Start this Provider after initial settings have been applied. Implementations
     * must await required setup and navigation so failures reach the host. The base
     * AbstractProvider supplies no loading behavior.
     */
    abstract load(): Promise<void>;

    /** Decide how a target=_blank/window.open navigation should be handled. */
    onNewWindow(url: string): NewWindowPolicy {
        // Preserve normal browser popup/opener semantics by default. OAuth
        // providers commonly begin on the site's own callback URL before moving
        // to Apple, Google, Kakao, or another identity host, so host allowlists
        // cannot reliably recognize authentication from the first URL alone.
        return webPopupPolicy(url);
    }

    /** Handle an action URL created with context.actions.createUrl(). */
    async onAction(_action: string): Promise<boolean> {
        return false;
    }

    /**
     * Handles a message from this Provider's own local renderer.
     * Kawaikara validates the sender and bounds the serialized message before dispatch.
     * Unknown operations should reject; do not interpret method names as code or paths.
     */
    async onViewRequest(
        _method: string,
        _args: readonly unknown[],
    ): Promise<unknown> {
        throw new Error('Unsupported Provider operation.');
    }

    /**
     * Receive this Provider's namespaced settings before load and whenever the
     * user saves a change. Providers should treat missing keys as defaults.
     */
    async onSettingsChanged(_settings: ProviderSettings): Promise<void> {}

    /** Resolve the active short video's publisher for the standard quick-ban action. */
    async getShortFormVideoPublisher(): Promise<
        ShortFormVideoPublisher | undefined
    > {
        return undefined;
    }

    /** Block a main-frame navigation before Electron commits it. */
    allowNavigation(_url: string): boolean {
        return true;
    }

    /** Optionally cancel or redirect a network request before it is sent. */
    onBeforeRequest(
        _details: SiteRequestDetails,
    ): SiteRequestRedirect | undefined {
        return undefined;
    }

    /**
     * Selects Tab ownership for the current URL. Controls preserves ordinary page traversal;
     * the App still releases non-editable controls over visible media to its menu shortcut.
     * Menu gives that shortcut priority over all non-editable controls on the route,
     * including player controls outside the media box. Text editing and explicit Escape
     * release remain App-owned rules. Called synchronously on input: keep this pure and
     * inexpensive. Older bundles default to controls.
     */
    getTabNavigationPolicy(_url: string): 'controls' | 'menu' {
        return 'controls';
    }

    /**
     * Optional action dispatched by the App for plain Space on this URL, including PiP.
     * Return undefined to keep page-native behavior outside PiP. The action is sent
     * directly to this Provider's onAction. Composition and modifiers are excluded;
     * text editors retain Space outside PiP.
     * Keep this synchronous and side-effect free. Resolve the current player inside onAction,
     * since PiP exit or SPA navigation may replace the media element.
     */
    getSpaceKeyAction(_url: string): string | undefined {
        return undefined;
    }

    /** Decide whether PiP may start for the current page URL. */
    allowPictureInPicture(_url: string): boolean {
        return true;
    }

    /**
     * Override for site-specific caption targets or arbitrary subtitle logic.
     * The App applies the common preference and disposes this adapter on exit,
     * failed entry, navigation, or player replacement. Returning undefined opts out.
     */
    createPictureInPictureSubtitleController(
        session: ProviderPictureInPictureSession,
    ):
        | PictureInPictureSubtitleController
        | undefined
        | Promise<PictureInPictureSubtitleController | undefined> {
        return session.createDomSubtitleController();
    }

    /** Optionally replace request headers for the current site. */
    onBeforeSendHeaders(
        _details: SiteRequestDetails,
    ): SiteRequestHeaders | undefined {
        return undefined;
    }

    /**
     * Release registrations owned by this Provider instance. The default disposes
     * subscriptions; overrides must call super.unload(), preferably in finally so
     * custom cleanup failures cannot skip it. Do not retain this context for the next
     * activation.
     */
    async unload(): Promise<void> {
        this.subscriptions.dispose();
    }

    /**
     * Return the permission-filtered page pipeline. Throws when script-injection is
     * unavailable; use context.page directly when page enhancement is optional. This
     * does not create or load a document.
     */
    protected requirePage(): NonNullable<SiteContext['page']> {
        if (!this.context.page) {
            throw new Error(
                'This Provider requires the script-injection permission.',
            );
        }
        return this.context.page;
    }
}

/** Convenience Provider for a declared starting URL and repeatable page hooks.
 * Supply url instead of implementing load(): the inherited implementation awaits
 * beforeLoad(), registers page lifecycle listeners, then calls viewer.loadURL().
 * With a permitted page pipeline, afterLoad() may run several times per navigation.
 * Use AbstractProvider when the Provider should own that orchestration, including
 * local documents that do not need page hooks. Both classes use the same scoped
 * SiteContext; this subclass grants no additional permissions or native access. */
export abstract class AbstractUrlProvider extends AbstractProvider {
    /** Starting address passed to viewer.loadURL(); manifest permissions still apply. */
    protected abstract readonly url: string;

    /** Creates an instance of AbstractUrlProvider. */
    constructor(context: SiteContext) {
        super(context);
    }

    /**
     * Await beforeLoad(), register page lifecycle callbacks, then navigate to url.
     * With a page pipeline, afterLoad() also runs after successful navigation.
     * ERR_ABORTED ends this call without that final callback; other navigation errors
     * propagate. Event callbacks may already have run. Repeated calls on one instance
     * would add listeners again; normal reuse belongs to a new activation.
     */
    async load(): Promise<void> {
        await this.beforeLoad();
        const page = this.context.page;
        if (page) {
            this.subscriptions.add(
                page.on('dom-ready', () => this.afterLoad()),
            );
            this.subscriptions.add(
                page.on('did-finish-load', () => this.afterLoad()),
            );
        }
        try {
            await this.context.viewer.loadURL(this.url);
        } catch (error) {
            if (!isNavigationAborted(error)) throw error;
            return;
        }
        if (page) await this.afterLoad();
    }

    /**
     * Prepare this instance before navigation starts. AbstractUrlProvider.load()
     * awaits this hook before registering afterLoad listeners or calling
     * viewer.loadURL(). Register disposable injections here; the destination DOM is
     * not ready yet. A rejection prevents that navigation.
     * @see AbstractUrlProvider.load
     */
    protected async beforeLoad(): Promise<void> {}

    /**
     * Reconcile the current document after a page lifecycle signal. With a page
     * pipeline, load() registers this hook for both dom-ready and did-finish-load and
     * invokes it again after loadURL resolves. It can run several times for one
     * navigation; make changes idempotent and avoid accumulating listeners. It is not
     * a signal for every SPA route change, nor proof that a player has appeared.
     * Without script-injection, this base class does not invoke the hook.
     * @see AbstractUrlProvider.load
     */
    protected async afterLoad(): Promise<void> {}
}

/** Determines whether the navigation aborted condition applies. */
function isNavigationAborted(error: unknown): boolean {
    return (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: unknown }).code === 'ERR_ABORTED'
    );
}

/**
 * Constructor accepted by the Provider loader, plus optional static integrations
 * that can run without opening a viewer. Instance creation receives the host-owned
 * SiteContext.
 */
export type ProviderConstructor = {
    /** Creates the viewer instance only when Kawaikara opens the Provider. */
    new (context: SiteContext): AbstractProvider;
    /** App integrations owned by this Provider; IDs must also appear in its manifest. */
    readonly externalAppIntegrations?: readonly ExternalAppIntegration[];
    /**
     * Creates optional services once per installed registration, independently of viewer load().
     * @param context - Revocable, owner-scoped capabilities supplied by Kawaikara.
     * @returns Domain operations and optional native lifecycle; errors reach the requesting surface.
     */
    readonly createRuntime?: (
        context: ProviderRuntimeContext,
    ) => ProviderRuntime | Promise<ProviderRuntime>;

    /**
     * Handles a declared download action without constructing a viewer instance.
     * @param url - HTTPS source validated against this Provider's declared hosts.
     * @param context - External-app discovery and dispatch only; no native launch authority.
     * @returns The app selected by this Provider and its handoff outcome.
     */
    onDownload?(
        url: string,
        context: ProviderDownloadContext,
    ): Promise<ProviderDownloadResult>;
    /** Optional desktop handler for browser actions, callable without loading a viewer. */
    onWebExtensionAction?(
        request: WebExtensionInvocation,
    ): Promise<WebExtensionResult | void>;
};

/** Services supplied to static download handlers without activating a viewer. */
export interface ProviderDownloadContext {
    /** Application discovery and action dispatch only. */
    readonly externalApps: ExternalApps;
}

/** Provider-selected application and the outcome used by the desktop's setup UI. */
export interface ProviderDownloadResult {
    /** Selected application, including when not installed. */
    readonly appId: string;
    /** Handoff or action dispatch outcome. */
    readonly result: ExternalAppResult;
}
