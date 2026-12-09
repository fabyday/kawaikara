import { DisposableStore } from './Disposable';
import type { ProviderLocaleResource } from './Locale';
import type { SiteContext } from './SiteContext';
import type {
    PluginAppAPI,
    PluginPageAPI,
    PluginNetworkAPI,
    PluginActionsAPI,
    PluginSettingsAPI,
    PluginLifetime,
    CapabilityRegistry,
} from './PluginAPI';
import type {
    PluginViewPanelDescriptor,
    ProviderConstructor,
    ProviderDecoratorMetadata,
    ProviderMetadata,
    ProviderBooleanSettingDescriptor,
    ProviderSettingDescriptor,
    SitePermission,
} from './Provider';

/** Defines the shared Kawaikara site API version constant. */
export const KAWAIKARA_SITE_API_VERSION = 1 as const;
/** Defines the shared Kawaikara manifest version constant. */
export const KAWAIKARA_MANIFEST_VERSION = 1 as const;

/** Describes the bundle locale descriptor contract. */
export interface BundleLocaleDescriptor {
    /** The supported locales value. */
    readonly supportedLocales?: readonly string[];
    /** Falls back to the app locale when omitted or set to inherit. */
    readonly defaultLocale?: string;
}

/** A persistent browser profile declared by one Bundle. */
export interface BundleBrowserProfileDescriptor {
    /** Profile id scoped to the containing Bundle. */
    readonly id: string;
    /** The name value. */
    readonly name: string;
    /** The description value. */
    readonly description?: string;
    /** Persistent profiles retain login state across app restarts. Defaults to true. */
    readonly persistent?: boolean;
}

/** Defines the bundle release channel type. */
export type BundleReleaseChannel = 'stable' | 'staging' | 'nightly';

/** Values provided to a trusted Bundle update resolver when Update is clicked. */
export interface BundleUpdateContext {
    /** The current version value. */
    readonly currentVersion: string;
    /** The channel value. */
    readonly channel: BundleReleaseChannel;
    /** The platform value. */
    readonly platform: string;
    /** The arch value. */
    readonly arch: string;
}

/** Defines the bundle update resolver type. */
export type BundleUpdateResolver = (
    context: BundleUpdateContext,
) => string | Promise<string>;

/** Update metadata stored in the top-level Bundle manifest. */
export type BundleUpdateManifest =
    | {
          /** The type value. */
          readonly type: 'archive';
          /** Credential-free HTTPS URL returning a ZIP-compatible .kawai archive. */
          readonly url: string;
      }
    | {
          /** The type value. */
          readonly type: 'resolver';
          /** Compiled CommonJS resolver entry relative to the Bundle root. */
          readonly main: string;
      };

/** Validated runtime form of Bundle update metadata. */
export type BundleUpdateDefinition =
    | {
          /** The type value. */
          readonly type: 'archive';
          /** The URL value. */
          readonly url: string;
      }
    | {
          /** The type value. */
          readonly type: 'resolver';
          /** The resolve value. */
          readonly resolve: BundleUpdateResolver;
      };

/** Describes the plugin metadata contract. */
export interface PluginMetadata {
    /** Localized activation switch; omitted keys default to plugins.<id>.enabled. */
    readonly activation?: ProviderBooleanSettingDescriptor;
    /** Plugin-owned settings, scoped by Provider; keys must be unique. */
    readonly settings?: readonly ProviderSettingDescriptor[];
    /** The ID value. */
    readonly id: string;
    /** The name value. */
    readonly name?: string;
    /** The description value. */
    readonly description?: string;
    /** Omit to activate a Bundle-level Plugin for every Provider. */
    readonly providerIds?: readonly string[];
    /** Sandboxed panels added to the selected Provider's shared PluginView area. */
    readonly panels?: readonly PluginViewPanelDescriptor[];
}

/** Describes the plugin context contract. */
export interface PluginContext {
    /** App services, excluding Electron and application managers. */
    readonly app: PluginAppAPI;
    /**
     * Page operations require script-injection in both the Plugin-owning Bundle and target Provider. Authority is revoked independently when this Plugin stops.
     */
    readonly page?: PluginPageAPI;
    /** Requires network-interception in both the Plugin-owning Bundle and target Provider. */
    readonly network?: PluginNetworkAPI;
    /** App-owned action routing. */
    readonly actions: PluginActionsAPI;
    /** Only settings declared by this Plugin are exposed. */
    readonly settings: PluginSettingsAPI;
    /** Versioned services within this Provider lifetime. */
    readonly capabilities: CapabilityRegistry;
    /** Automatically cleaned registration and cancellation scope. */
    readonly lifetime: PluginLifetime;
    /** The provider value. */
    readonly provider: SiteContext & {
        /** The metadata value. */
        readonly metadata: ProviderMetadata;
    };
}

/**
 * Base class for an optional feature attached to an active Provider. Kawaikara
 * constructs the Plugin with a scoped context, invokes activate(), and revokes its
 * authority before cleanup on disable or Provider retirement.
 */
export abstract class AbstractPlugin {
    /** The subscriptions value. */
    protected readonly subscriptions = new DisposableStore();

    /** Creates an instance of AbstractPlugin. */
    constructor(
        /** The context value. */
        protected readonly context: PluginContext,
    ) {}

    /**
     * Install this feature for the current activation. Read initial settings with
     * context.settings.get(); onChanged only observes later saves. Track registrations
     * with context.lifetime.track or subscriptions. Returning a rejected promise marks
     * activation as failed; do not leave untracked listeners or timers behind.
     */
    abstract activate(): Promise<void> | void;

    /** Fail clearly when a Plugin requires a capability its Provider did not request. */
    protected requirePage(): PluginPageAPI {
        if (!this.context.page)
            throw new Error(
                'This Plugin requires script-injection permission.',
            );
        return this.context.page;
    }

    /**
     * Dispose registrations stored in subscriptions. Kawaikara has already revoked
     * Plugin authority when cleanup begins, so do not initiate new privileged work
     * here. Overrides must preserve super.deactivate() and release their own
     * resources.
     */
    async deactivate(): Promise<void> {
        this.subscriptions.dispose();
    }
}

/**
 * Constructor used by the Plugin loader for each activation; receives only that
 * activation’s scoped PluginContext.
 */
export type PluginConstructor = new (context: PluginContext) => AbstractPlugin;

/** Filesystem metadata owned by one Plugin directory. */
export interface PluginManifest {
    /** The schema version value. */
    readonly schemaVersion: typeof KAWAIKARA_MANIFEST_VERSION;
    /** The ID value. */
    readonly id: string;
    /** The name value. */
    readonly name: string;
    /** The version value. */
    readonly version: string;
    /** The API version value. */
    readonly apiVersion: typeof KAWAIKARA_SITE_API_VERSION;
    /** Compiled JavaScript entry relative to the Plugin directory. */
    readonly main: string;
    /** Omit for a Bundle-global Plugin. */
    readonly providerIds?: readonly string[];
}

/** Describes the plugin definition contract. */
export interface PluginDefinition {
    /** The manifest value. */
    readonly manifest: PluginManifest;
    /** The plugin value. */
    readonly plugin: PluginConstructor;
}

/** Filesystem metadata owned by one Provider directory. */
export interface ProviderManifest {
    /** Host modules requested by this Provider; node-modules permission is also required. */
    readonly modules?: readonly string[];
    /** Supported operating systems; omitted means all. */
    readonly platforms?: ProviderPlatforms;
    /** The schema version value. */
    readonly schemaVersion: typeof KAWAIKARA_MANIFEST_VERSION;
    /** The ID value. */
    readonly id: string;
    /** The name value. */
    readonly name: string;
    /** The description value. */
    readonly description?: string;
    /** The version value. */
    readonly version: string;
    /** The API version value. */
    readonly apiVersion: typeof KAWAIKARA_SITE_API_VERSION;
    /** Compiled JavaScript entry relative to the Provider directory. */
    readonly main: string;
    /** Provider capabilities; each entry must also be granted by the Bundle. */
    readonly permissions: readonly SitePermission[];
    /** Static Provider metadata kept out of the executable class. */
    readonly descriptors: ProviderManifestDescriptors;
    /** Plugin directories relative to this Provider directory. */
    readonly plugins?: readonly string[];
}

/** Manifest-owned PiP switch. Site-specific behavior belongs in @provider(). */
export interface ProviderManifestPictureInPictureDescriptor {
    /** Whether the enabled option is enabled. */
    readonly enabled?: boolean;
}

/** Defines the provider manifest descriptors type. */
export type ProviderManifestDescriptors = Partial<
    Omit<
        ProviderMetadata,
        | 'id'
        | 'title'
        | 'description'
        | 'permissions'
        | 'menu'
        | 'shortcut'
        | 'pictureInPicture'
        | 'settings'
    >
> & {
    /** The menu value. */
    readonly menu: NonNullable<ProviderDecoratorMetadata['menu']>;
    /** The shortcut value. */
    readonly shortcut?: ProviderDecoratorMetadata['shortcut'];
    /** Enables the shared PiP action; selectors and policies are code-owned. */
    readonly pictureInPicture?: ProviderManifestPictureInPictureDescriptor;
};

/** Operating-system identifiers accepted by Provider manifests. */
export type ProviderPlatform = 'darwin' | 'linux' | 'win32';

/** Omission or all means the author declares no operating-system restriction. */
export type ProviderPlatforms = 'all' | readonly ProviderPlatform[];

/** One Provider directory and the code loaded from its manifest entry. */
export interface ProviderDefinition {
    /** Host-resolved directory containing the installed Provider entry module. */
    readonly resourceRoot?: string;
    /** The manifest value. */
    readonly manifest: ProviderManifest;
    /** The provider value. */
    readonly provider: ProviderConstructor;
    /** Validated locale messages loaded from descriptors.locale.resource. */
    readonly localization?: ProviderLocaleResource;
    /** Plugins physically owned by this Provider and scoped to it. */
    readonly plugins: readonly PluginDefinition[];
}

/** Filesystem metadata stored at the root of an installable Bundle. */
export interface BundleManifest {
    /** The schema version value. */
    readonly schemaVersion: typeof KAWAIKARA_MANIFEST_VERSION;
    /** The ID value. */
    readonly id: string;
    /** The name value. */
    readonly name: string;
    /** The description value. */
    readonly description?: string;
    /** The version value. */
    readonly version: string;
    /** Preferred top-level update declaration. */
    readonly update?: BundleUpdateManifest;
    /** @deprecated Use update: { type: 'archive', url } instead. */
    readonly updateUrl?: string;
    /** The API version value. */
    readonly apiVersion: typeof KAWAIKARA_SITE_API_VERSION;
    /** The permissions value. */
    readonly permissions?: readonly SitePermission[];
    /** Provider directories relative to the Bundle root. */
    readonly providers: readonly string[];
    /** Bundle-level Plugin directories relative to the Bundle root. */
    readonly plugins?: readonly string[];
    /** The locale value. */
    readonly locale?: BundleLocaleDescriptor;
    /** The browser profiles value. */
    readonly browserProfiles?: readonly BundleBrowserProfileDescriptor[];
}

/**
 * The installable extension unit. Contains Providers, root Plugins, or both;
 * at least one is required. Root Plugins can extend Providers from other Bundles
 * through providerIds, or apply to all Providers when no targets are declared.
 */
export interface BundleDefinition {
    /** The kind value. */
    readonly kind: 'bundle';
    /** The ID value. */
    readonly id: string;
    /** The name value. */
    readonly name?: string;
    /** The description value. */
    readonly description?: string;
    /** The version value. */
    readonly version: string;
    /** The update value. */
    readonly update?: BundleUpdateDefinition;
    /** @deprecated Use update instead. */
    readonly updateUrl?: string;
    /** The API version value. */
    readonly apiVersion: typeof KAWAIKARA_SITE_API_VERSION;
    /** The permissions value. */
    readonly permissions: readonly SitePermission[];
    /** The locale value. */
    readonly locale?: BundleLocaleDescriptor;
    /** The browser profiles value. */
    readonly browserProfiles?: readonly BundleBrowserProfileDescriptor[];
    /** The providers value. */
    readonly providers: readonly ProviderDefinition[];
    /** The plugins value. */
    readonly plugins: readonly PluginDefinition[];
}

/**
 * Create a frozen Plugin definition for programmatic Bundle composition. Copies
 * the manifest and providerIds array; does not construct or activate the Plugin or
 * perform full manifest validation.
 */
export function definePlugin(definition: PluginDefinition): PluginDefinition {
    return Object.freeze({
        ...definition,
        /** The manifest value. */
        manifest: Object.freeze({
            ...definition.manifest,
            /** The provider IDs value. */
            providerIds: Object.freeze([
                ...(definition.manifest.providerIds ?? []),
            ]),
        }),
    });
}

/**
 * Compose a Provider constructor, manifest, locale resources and child Plugins
 * into a frozen definition. Copies owned arrays and locale dictionaries; does not
 * open the viewer or validate an installable archive.
 */
export function defineProvider(definition: {
    /** The manifest value. */
    readonly manifest: ProviderManifest;
    /** The provider value. */
    readonly provider: ProviderConstructor;
    /** Directory supplied by the Bundle loader for local HTML resources. */
    readonly resourceRoot?: string;
    /** The localization value. */
    readonly localization?: ProviderLocaleResource;
    /** The plugins value. */
    readonly plugins?: readonly PluginDefinition[];
}): ProviderDefinition {
    return Object.freeze({
        ...definition,
        /** The manifest value. */
        manifest: Object.freeze({
            ...definition.manifest,
            /** The permissions value. */
            permissions: Object.freeze([...definition.manifest.permissions]),
            /** The descriptors value. */
            descriptors: Object.freeze({ ...definition.manifest.descriptors }),
            /** The plugins value. */
            plugins: Object.freeze([...(definition.manifest.plugins ?? [])]),
        }),
        /** The plugins value. */
        plugins: Object.freeze([...(definition.plugins ?? [])]),
        resourceRoot: definition.resourceRoot,
        /** The localization value. */
        localization: definition.localization
            ? Object.freeze(
                  Object.fromEntries(
                      Object.entries(definition.localization).map(
                          ([locale, messages]) => [
                              locale,
                              Object.freeze({ ...messages }),
                          ],
                      ),
                  ),
              )
            : undefined,
    });
}

/**
 * Create the programmatic Bundle definition with kind set to bundle and omitted
 * Plugins defaulted to an empty array. Rejects a Bundle with neither Providers nor
 * Plugins. Copies and freezes owned collections; archive installation still
 * performs full manifest and permission validation.
 */
export function defineBundle(
    definition: Omit<BundleDefinition, 'kind' | 'plugins'> & {
        /** The plugins value. */
        readonly plugins?: readonly PluginDefinition[];
    },
): BundleDefinition {
    if (definition.providers.length === 0 && !definition.plugins?.length) {
        throw new Error(
            'A Bundle must contain at least one Provider or Plugin.',
        );
    }
    return Object.freeze({
        ...definition,
        /** The kind value. */
        kind: 'bundle' as const,
        /** The update value. */
        update: definition.update
            ? Object.freeze({ ...definition.update })
            : undefined,
        /** The permissions value. */
        permissions: Object.freeze([...(definition.permissions ?? [])]),
        /** The browser profiles value. */
        browserProfiles: Object.freeze([...(definition.browserProfiles ?? [])]),
        /** The providers value. */
        providers: Object.freeze([...definition.providers]),
        /** The plugins value. */
        plugins: Object.freeze([...(definition.plugins ?? [])]),
    });
}

/**
 * Shallow discriminator for programmatic Bundle definitions. Checks kind and
 * providers/plugins arrays with at least one entry between them. Does not validate
 * nested manifests, permissions, versions or executable entries; never use it as an
 * installation security check.
 */
export function isBundleDefinition(value: unknown): value is BundleDefinition {
    if (!value || typeof value !== 'object') return false;
    if (!('kind' in value) || value.kind !== 'bundle') return false;
    if (!('providers' in value) || !Array.isArray(value.providers))
        return false;
    if (!('plugins' in value) || !Array.isArray(value.plugins)) return false;
    return value.providers.length > 0 || value.plugins.length > 0;
}
