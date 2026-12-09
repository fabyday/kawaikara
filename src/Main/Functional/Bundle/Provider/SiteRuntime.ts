export { validateProviderDescriptors } from './ProviderDescriptorValidation';
export { validatePanelDescriptors } from './PanelDescriptors';
export {
    isValidBrowserUserAgent,
    isValidRequestHeaderOverrides,
} from './BrowserIdentityValidation';
import { hasUrlScheme } from '../../../../Common/TextValidation';
import {
    getPluginMetadata,
    type BundleDefinition,
    type PluginConstructor,
    type ProviderConstructor,
    type ProviderLocalizedText,
    type ProviderMetadata,
    type ProviderPlatforms,
    type SiteContext,
    type SitePermission,
} from '@kawaikara/site-api';
import type { BrowserProfileInfo } from '../../../../Common/IPC';

/** Describes the registered provider contract. */
export interface RegisteredProvider {
    /** Canonical package directory provided by the Bundle loader. */
    readonly resourceRoot?: string;
    /** Author-declared operating-system support. */
    readonly platforms?: ProviderPlatforms;
    /** The bundle ID value. */
    readonly bundleId: string;
    /** The function Object() { [native code] } value. */
    readonly constructor: ProviderConstructor;
    /** The metadata value. */
    readonly metadata: ProviderMetadata;
}

/** Describes the registered bundle contract. */
export interface RegisteredBundle {
    /** The definition value. */
    readonly definition: BundleDefinition;
    /** The browser profiles value. */
    readonly browserProfiles: readonly BrowserProfileInfo[];
    /** The provider count value. */
    readonly providerCount: number;
    /** The plugin count value. */
    readonly pluginCount: number;
}

/** Describes the registered runtime plugin contract. */
export interface RegisteredRuntimePlugin {
    /** Permission ceiling of the Bundle that owns this Plugin. */
    readonly permissions: readonly SitePermission[];
    /** The bundle ID value. */
    readonly bundleId: string;
    /** The function Object() { [native code] } value. */
    readonly constructor: PluginConstructor;
    /** The metadata value. */
    readonly metadata: NonNullable<ReturnType<typeof getPluginMetadata>>;
    /** The scoped provider ID value. */
    readonly scopedProviderId?: string;
}

/** Describes the site runtime profile contract. */
export interface SiteRuntimeProfile {
    /** Resource directory of the selected Provider. */
    readonly resourceRoot?: string;
    /** The ID value. */
    readonly id: string;
    /** The name value. */
    readonly name: string;
    /** The partition value. */
    readonly partition: string;
    /** Whether the persistent option is enabled. */
    readonly persistent: boolean;
    /** The site ID value. */
    readonly siteId: string;
}

/** Describes the browser data target contract. */
export interface BrowserDataTarget {
    /** The ID value. */
    readonly id: string;
    /** The name value. */
    readonly name: string;
    /** The partition value. */
    readonly partition: string;
}

/** Describes the resolved site address contract. */
export interface ResolvedSiteAddress {
    /** The site ID value. */
    readonly siteId: string;
    /** The URL value. */
    readonly url: string;
}

/** Defines the site context factory type. */
export type SiteContextFactory = (
    runtime: SiteRuntimeProfile,
    permissions: ReadonlySet<string>,
) => Promise<SiteContext>;

/** Performs the clone localized text operation. */
export function cloneLocalizedText(
    value: ProviderLocalizedText,
): ProviderLocalizedText {
    return typeof value === 'string' ? value : { ...value };
}

/** Creates the accept language. */
export function createAcceptLanguage(locale: string): string {
    const language = locale.split('-')[0];
    return language && language !== locale
        ? `${locale},${language};q=0.9`
        : locale;
}

/** Sets the header. */
export function setHeader(
    headers: Record<string, string>,
    name: string,
    value: string,
): void {
    const existing = Object.keys(headers).find(
        (header) => header.toLowerCase() === name.toLowerCase(),
    );
    headers[existing ?? name] = value;
}

/** Determines whether the navigation aborted condition applies. */
export function isNavigationAborted(error: unknown): boolean {
    return (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: unknown }).code === 'ERR_ABORTED'
    );
}

/** Normalizes the address input. */
export function normalizeAddressInput(value: string): string {
    if (hasUrlScheme(value)) return value;
    if (value.startsWith('//')) return `https:${value}`;
    return `https://${value}`;
}

/** Creates the plugin browser profile ID. */
export function createPluginBrowserProfileId(
    pluginId: string,
    profileId: string,
): string {
    return `plugin:${pluginId}:${profileId}`;
}

/** Creates the isolated runtime. */
export function createIsolatedRuntime(siteId: string): SiteRuntimeProfile {
    return {
        id: `isolated:${siteId}`,
        name: siteId,
        partition: createPartition(`site.${siteId}`, true),
        persistent: true,
        siteId,
    };
}

/** Creates the shared runtime. */
export function createSharedRuntime(
    siteId: string,
    profile: BrowserProfileInfo,
): SiteRuntimeProfile {
    return {
        id: profile.id,
        name: profile.name,
        partition: createPartition(`profile.${profile.id}`, profile.persistent),
        persistent: profile.persistent,
        siteId,
    };
}

/** Creates the partition. */
function createPartition(key: string, persistent: boolean): string {
    const safeKey = key.replace(/[^A-Za-z0-9._-]+/g, '_');
    return `${persistent ? 'persist:' : ''}kawaikara.${safeKey}`;
}
