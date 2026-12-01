import {
    containsLineBreak,
    hasUrlScheme,
} from '../../../../Common/TextValidation';
import { isNonBlankString } from '../../../../Common/Validation';
import {
    getPluginMetadata,
    validateWebExtensionDescriptor,
    validateWebExtensionProviders,
    type BundleDefinition,
    type PluginConstructor,
    type PluginViewPanelDescriptor,
    type ProviderConstructor,
    type ProviderLocalizedText,
    type ProviderMetadata,
    type SiteContext,
} from '@kawaikara/site-api';
import type { BrowserProfileInfo } from '../../../../Common/IPC';
import { validateFileDropDescriptor } from './FileDropDescriptors';
import { validateExternalAppManifests } from './ExternalAppDescriptors';

/** Checks that a Provider has supplied a nonempty UA that fits in one header. */
export function isValidBrowserUserAgent(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        Boolean(value.trim()) &&
        value.length <= 1_000 &&
        !containsLineBreak(value)
    );
}

/** Validates literal HTTP fields and rejects duplicate names with different casing. */
export function isValidRequestHeaderOverrides(value: unknown): boolean {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        return false;
    const fields = Object.entries(value);
    const names = new Set(fields.map(([name]) => name.toLowerCase()));
    return (
        fields.length > 0 &&
        names.size === fields.length &&
        fields.every(
            ([name, header]) =>
                isHttpHeaderName(name) &&
                typeof header === 'string' &&
                !containsInvalidHttpHeaderValue(header),
        )
    );
}

/** Describes the registered provider contract. */
export interface RegisteredProvider {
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

/** Defines the shared descriptor ID pattern constant. */
const DESCRIPTOR_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/;

/** Validates the provider descriptors. */
export function validateProviderDescriptors(metadata: ProviderMetadata): void {
    validateFileDropDescriptor(metadata);
    if (
        metadata.externalApps !== undefined &&
        (!Array.isArray(metadata.externalApps) ||
            metadata.externalApps.length > 64 ||
            metadata.externalApps.some(
                (id) =>
                    typeof id !== 'string' || !DESCRIPTOR_ID_PATTERN.test(id),
            ) ||
            new Set(metadata.externalApps).size !==
                metadata.externalApps.length)
    )
        throw new Error('Invalid Provider external app declarations.');
    validateExternalAppManifests(metadata);
    if (metadata.webExtension) {
        if (!metadata.permissions?.includes('web-extension'))
            throw new Error(
                'Browser descriptors require web-extension permission.',
            );
        validateWebExtensionDescriptor(metadata.webExtension);
        validateWebExtensionProviders([
            {
                ...metadata.webExtension,
                id: metadata.id,
                title: metadata.title,
                domains: metadata.address?.hosts ?? [],
            },
        ]);
    }
    if (
        !metadata.menu ||
        !isNonBlankString(metadata.menu.category, 80) ||
        (metadata.menu.order !== undefined &&
            !Number.isFinite(metadata.menu.order)) ||
        (metadata.menu.icon !== undefined &&
            (typeof metadata.menu.icon !== 'string' ||
                metadata.menu.icon.length > 262_144))
    ) {
        throw new Error(`Provider ${metadata.id} has invalid menu metadata.`);
    }
    if (
        metadata.menu.panels !== undefined &&
        !Array.isArray(metadata.menu.panels)
    ) {
        throw new Error(
            `Provider ${metadata.id} has invalid PluginView panels.`,
        );
    }
    validatePanelDescriptors(
        metadata.menu.panels ?? [],
        `Provider ${metadata.id}`,
    );
    if (
        metadata.menu.panels?.length &&
        !metadata.permissions?.includes('plugin-view')
    ) {
        throw new Error(
            `Provider ${metadata.id} must declare plugin-view permission.`,
        );
    }
    if (
        metadata.address &&
        (!Array.isArray(metadata.address.hosts) ||
            metadata.address.hosts.length === 0 ||
            metadata.address.hosts.length > 40 ||
            metadata.address.hosts.some(
                (host) =>
                    typeof host !== 'string' ||
                    !hasProviderHostCharacters(host) ||
                    host.startsWith('.') ||
                    host.endsWith('.'),
            ))
    ) {
        throw new Error(`Provider ${metadata.id} has invalid address hosts.`);
    }
    if (
        metadata.shortcut?.defaultKey !== undefined &&
        (typeof metadata.shortcut.defaultKey !== 'string' ||
            metadata.shortcut.defaultKey.length > 100)
    ) {
        throw new Error(
            `Provider ${metadata.id} has an invalid default shortcut.`,
        );
    }
    if (
        metadata.shortcut?.actions !== undefined &&
        !Array.isArray(metadata.shortcut.actions)
    ) {
        throw new Error(
            `Provider ${metadata.id} has invalid action shortcuts.`,
        );
    }
    if (
        metadata.locale &&
        ((metadata.locale.supportedLocales !== undefined &&
            (!Array.isArray(metadata.locale.supportedLocales) ||
                metadata.locale.supportedLocales.length > 40 ||
                metadata.locale.supportedLocales.some(
                    (locale) => !isNonBlankString(locale, 40),
                ))) ||
            (metadata.locale.defaultLocale !== undefined &&
                !isNonBlankString(metadata.locale.defaultLocale, 40)))
    ) {
        throw new Error(`Provider ${metadata.id} has invalid locale metadata.`);
    }
    if (
        metadata.isolation &&
        ((metadata.isolation.drm !== undefined &&
            typeof metadata.isolation.drm !== 'boolean') ||
            (metadata.isolation.defaultBrowserProfile !== undefined &&
                !isNonBlankString(metadata.isolation.defaultBrowserProfile)))
    ) {
        throw new Error(
            `Provider ${metadata.id} has invalid isolation metadata.`,
        );
    }
    validateBrowserIdentityMetadata(metadata);
    validatePictureInPictureMetadata(metadata);

    const settingTypes = new Map<string, 'boolean' | 'item-list' | 'select'>();
    if (
        metadata.settings?.categories !== undefined &&
        !Array.isArray(metadata.settings.categories)
    ) {
        throw new Error(
            `Provider ${metadata.id} has invalid setting categories.`,
        );
    }
    const categories = metadata.settings?.categories ?? [];
    if (categories.length > 32) {
        throw new Error(
            `Provider ${metadata.id} declares too many setting categories.`,
        );
    }
    const categoryIds = new Set<string>();
    for (const category of categories) {
        if (
            !category ||
            typeof category !== 'object' ||
            typeof category.id !== 'string' ||
            !Array.isArray(category.settings) ||
            category.settings.length > 64
        ) {
            throw new Error(
                `Provider ${metadata.id} has an invalid setting category.`,
            );
        }
        requireDescriptorId(category.id, `${metadata.id} setting category`);
        if (categoryIds.has(category.id)) {
            throw new Error(
                `Provider ${metadata.id} repeats setting category ${category.id}.`,
            );
        }
        categoryIds.add(category.id);
        validateLocalizedText(
            category.title,
            `${metadata.id} setting category title`,
        );
        if (category.description) {
            validateLocalizedText(
                category.description,
                `${metadata.id} setting category description`,
            );
        }
        for (const setting of category.settings) {
            if (
                !setting ||
                typeof setting !== 'object' ||
                typeof setting.key !== 'string'
            ) {
                throw new Error(
                    `Provider ${metadata.id} has an invalid setting.`,
                );
            }
            requireDescriptorId(setting.key, `${metadata.id} setting`);
            if (settingTypes.has(setting.key)) {
                throw new Error(
                    `Provider ${metadata.id} repeats setting key ${setting.key}.`,
                );
            }
            if (
                setting.type !== 'boolean' &&
                setting.type !== 'item-list' &&
                setting.type !== 'select'
            ) {
                throw new Error(
                    `Provider ${metadata.id} uses an unsupported setting control.`,
                );
            }
            if (
                setting.type === 'boolean' &&
                typeof setting.defaultValue !== 'boolean'
            ) {
                throw new Error(
                    `Provider ${metadata.id} setting ${setting.key} needs a boolean default.`,
                );
            }
            if (
                setting.type !== 'item-list' &&
                setting.reloadOnChange !== undefined &&
                typeof setting.reloadOnChange !== 'boolean'
            ) {
                throw new Error(
                    `Provider ${metadata.id} setting ${setting.key} needs a boolean reloadOnChange.`,
                );
            }
            validateLocalizedText(
                setting.title,
                `${metadata.id} setting title`,
            );
            if (setting.type === 'select') {
                if (
                    !Array.isArray(setting.options) ||
                    !setting.options.length ||
                    setting.options.length > 64 ||
                    !setting.options.some(
                        (option: {
                            /** The value value. */
                            value: string;
                        }) => option.value === setting.defaultValue,
                    ) ||
                    new Set(
                        setting.options.map(
                            (option: {
                                /** The value value. */
                                value: string;
                            }) => option.value,
                        ),
                    ).size !== setting.options.length
                ) {
                    throw new Error(
                        `Provider ${metadata.id} has an invalid select setting.`,
                    );
                }
                for (const option of setting.options) {
                    requireDescriptorId(
                        option.value,
                        `${metadata.id} select option`,
                    );
                    validateLocalizedText(
                        option.label,
                        `${metadata.id} select option label`,
                    );
                }
            }
            if (setting.description) {
                validateLocalizedText(
                    setting.description,
                    `${metadata.id} setting description`,
                );
            }
            if (setting.type === 'item-list' && setting.emptyText) {
                validateLocalizedText(
                    setting.emptyText,
                    `${metadata.id} empty-list text`,
                );
            }
            settingTypes.set(setting.key, setting.type);
        }
    }

    const shortForm = metadata.shortFormVideo;
    validateShortFormMetadata(metadata);
    if (shortForm?.autoAdvance) {
        requireSettingType(
            metadata.id,
            shortForm.autoAdvance.settingKey,
            'boolean',
            settingTypes,
        );
    }
    if (shortForm?.publisherBan) {
        requireSettingType(
            metadata.id,
            shortForm.publisherBan.settingKey,
            'item-list',
            settingTypes,
        );
    }

    const localShortcutIds = new Set<string>();
    for (const shortcut of metadata.shortcut?.actions ?? []) {
        if (
            !shortcut ||
            typeof shortcut !== 'object' ||
            typeof shortcut.id !== 'string' ||
            typeof shortcut.defaultKey !== 'string' ||
            typeof shortcut.action !== 'string'
        ) {
            throw new Error(
                `Provider ${metadata.id} has an invalid action shortcut.`,
            );
        }
        requireDescriptorId(shortcut.id, `${metadata.id} action shortcut`);
        if (localShortcutIds.has(shortcut.id)) {
            throw new Error(
                `Provider ${metadata.id} repeats action shortcut ${shortcut.id}.`,
            );
        }
        localShortcutIds.add(shortcut.id);
        validateLocalizedText(
            shortcut.title,
            `${metadata.id} action shortcut title`,
        );
        if (shortcut.description) {
            validateLocalizedText(
                shortcut.description,
                `${metadata.id} action shortcut description`,
            );
        }
        if (!shortcut.defaultKey.trim() || !shortcut.action.trim()) {
            throw new Error(
                `Provider ${metadata.id} has an incomplete action shortcut.`,
            );
        }
    }
}

/** Determines whether the optional bounded string array condition applies. */
function isOptionalBoundedStringArray(
    value: readonly string[] | undefined,
    maximumItems: number,
    maximumItemLength: number,
): boolean {
    return (
        value === undefined ||
        (Array.isArray(value) &&
            value.length <= maximumItems &&
            value.every(
                (item) =>
                    typeof item === 'string' &&
                    item.length > 0 &&
                    item.length <= maximumItemLength,
            ))
    );
}

/** Validates the panel descriptors. */
export function validatePanelDescriptors(
    panels: readonly PluginViewPanelDescriptor[],
    owner: string,
): void {
    if (panels.length > 16)
        throw new Error(`${owner} declares too many PluginView panels.`);
    const ids = new Set<string>();
    for (const panel of panels) {
        if (
            !panel ||
            typeof panel !== 'object' ||
            typeof panel.id !== 'string' ||
            !panel.content ||
            typeof panel.content !== 'object'
        ) {
            throw new Error(`${owner} has an invalid PluginView panel.`);
        }
        requireDescriptorId(panel.id, `${owner} PluginView panel`);
        if (ids.has(panel.id))
            throw new Error(`${owner} repeats PluginView panel ${panel.id}.`);
        ids.add(panel.id);
        validateLocalizedText(panel.title, `${owner} PluginView panel title`);
        if (
            panel.content.kind === 'internal' &&
            typeof panel.content.viewId === 'string'
        ) {
            requireDescriptorId(panel.content.viewId, `${owner} internal view`);
        } else if (
            panel.content.kind !== 'html' ||
            !isNonBlankString(panel.content.html, 262_144)
        ) {
            throw new Error(
                `${owner} has an invalid sandboxed PluginView document.`,
            );
        }
    }
}

/** Performs the require setting type operation. */
function requireSettingType(
    providerId: string,
    key: string,
    expected: 'boolean' | 'item-list',
    settingTypes: ReadonlyMap<string, 'boolean' | 'item-list' | 'select'>,
): void {
    if (settingTypes.get(key) !== expected) {
        throw new Error(
            `Provider ${providerId} short-form capability requires ${expected} setting ${key}.`,
        );
    }
}

/** Performs the require descriptor ID operation. */
function requireDescriptorId(value: string, label: string): void {
    if (typeof value !== 'string' || !DESCRIPTOR_ID_PATTERN.test(value)) {
        throw new Error(`${label} has invalid id ${value}.`);
    }
}

/** Validates the localized text. */
function validateLocalizedText(
    value: ProviderLocalizedText,
    label: string,
): void {
    if (typeof value === 'string') {
        if (!value.trim() || value.length > 500)
            throw new Error(`${label} is invalid.`);
        return;
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error(`${label} is invalid.`);
    }
    const entries = Object.entries(value);
    if (
        entries.length === 0 ||
        entries.length > 20 ||
        entries.some(
            ([locale, text]) => !locale.trim() || !isNonBlankString(text, 500),
        )
    ) {
        throw new Error(`${label} is invalid.`);
    }
}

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
        /** The ID value. */
        id: `isolated:${siteId}`,
        /** The name value. */
        name: siteId,
        /** The partition value. */
        partition: createPartition(`site.${siteId}`, true),
        /** The persistent value. */
        persistent: true,
        /** The site ID value. */
        siteId,
    };
}

/** Creates the shared runtime. */
export function createSharedRuntime(
    siteId: string,
    profile: BrowserProfileInfo,
): SiteRuntimeProfile {
    return {
        /** The ID value. */
        id: profile.id,
        /** The name value. */
        name: profile.name,
        /** The partition value. */
        partition: createPartition(`profile.${profile.id}`, profile.persistent),
        /** The persistent value. */
        persistent: profile.persistent,
        /** The site ID value. */
        siteId,
    };
}

/** Creates the partition. */
function createPartition(key: string, persistent: boolean): string {
    const safeKey = key.replace(/[^A-Za-z0-9._-]+/g, '_');
    return `${persistent ? 'persist:' : ''}kawaikara.${safeKey}`;
}

/** Validates declared browser identity before authorizing network interception. */
function validateBrowserIdentityMetadata(metadata: ProviderMetadata): void {
    const identity = metadata.browserIdentity;
    if (!identity) return;
    const hasIdentityOverride =
        identity.userAgent !== undefined ||
        identity.requestHeaderOverrides !== undefined;
    const hasValidUserAgent =
        identity.userAgent === undefined ||
        isValidBrowserUserAgent(identity.userAgent);
    const hasValidHeaders =
        identity.requestHeaderOverrides === undefined ||
        isValidRequestHeaderOverrides(identity.requestHeaderOverrides);
    const hasValidClientHints =
        identity.clientHints === undefined ||
        isNonBlankString(identity.clientHints, 1_000);
    const hasValidHosts = isOptionalBoundedStringArray(
        identity.requestHosts,
        100,
        253,
    );
    if (
        !hasIdentityOverride ||
        !hasValidUserAgent ||
        !hasValidHeaders ||
        !hasValidClientHints ||
        !hasValidHosts
    ) {
        throw new Error(
            `Provider ${metadata.id} has invalid browser identity metadata.`,
        );
    }
    if (!metadata.permissions?.includes('network-interception')) {
        throw new Error(
            `Provider ${metadata.id} browserIdentity requires network-interception.`,
        );
    }
}

/** Validates PiP switches, page-request policy and bounded selector lists independently. */
function validatePictureInPictureMetadata(metadata: ProviderMetadata): void {
    const pip = metadata.pictureInPicture;
    if (!pip) return;
    const hasValidSwitches =
        (pip.enabled === undefined || typeof pip.enabled === 'boolean') &&
        (pip.suppressPageControls === undefined ||
            typeof pip.suppressPageControls === 'boolean');
    const hasValidPagePolicy =
        pip.pageRequestPolicy === undefined ||
        ['block', 'transient', 'allow'].includes(pip.pageRequestPolicy);
    const hasValidSelectors =
        isOptionalBoundedStringArray(pip.pageControlSelectors, 100, 1_000) &&
        isOptionalBoundedStringArray(pip.contentOverlaySelectors, 100, 1_000);
    if (!hasValidSwitches || !hasValidPagePolicy || !hasValidSelectors) {
        throw new Error(
            `Provider ${metadata.id} has invalid Picture in Picture metadata.`,
        );
    }
}

/** Validates short-form navigation and setting descriptors before setting-type resolution. */
function validateShortFormMetadata(metadata: ProviderMetadata): void {
    const shortForm = metadata.shortFormVideo;
    if (!shortForm) return;
    const hasValidNavigation =
        (shortForm.previous === undefined ||
            typeof shortForm.previous === 'boolean') &&
        (shortForm.next === undefined || typeof shortForm.next === 'boolean');
    const autoAdvance = shortForm.autoAdvance;
    const hasValidAutoAdvance =
        autoAdvance === undefined ||
        (autoAdvance !== null &&
            typeof autoAdvance === 'object' &&
            typeof autoAdvance.settingKey === 'string' &&
            typeof autoAdvance.defaultValue === 'boolean');
    const publisherBan = shortForm.publisherBan;
    const hasValidPublisherBan =
        publisherBan === undefined ||
        (publisherBan !== null &&
            typeof publisherBan === 'object' &&
            typeof publisherBan.settingKey === 'string');
    if (!hasValidNavigation || !hasValidAutoAdvance || !hasValidPublisherBan) {
        throw new Error(
            `Provider ${metadata.id} has invalid short-form metadata.`,
        );
    }
}

/** Recognizes HTTP field-name token characters. */
function isHttpHeaderName(value: string): boolean {
    return /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(value);
}

/** Detects characters outside the supported HTTP header byte range. */
function containsInvalidHttpHeaderValue(value: string): boolean {
    return /[^\t\x20-\x7e\x80-\xff]/.test(value);
}

/** Recognizes the Provider address host character set; boundary dots are checked separately. */
function hasProviderHostCharacters(value: string): boolean {
    return /^[A-Za-z0-9.-]+$/.test(value);
}
