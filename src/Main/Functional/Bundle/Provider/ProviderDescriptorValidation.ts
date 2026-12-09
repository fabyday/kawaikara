import type { ProviderMetadata } from '@kawaikara/site-api';
import {
    validateWebExtensionDescriptor,
    validateWebExtensionProviders,
} from '@kawaikara/site-api';
import {
    isNonBlankString,
    isBoundedString,
    isBoundedArray,
    isObject,
} from '../../../../Common/Validation';
import { validateFileDropDescriptor } from './FileDropDescriptors';
import { validateExternalAppManifests } from './ExternalAppDescriptors';
import { requireDescriptorId, validateLocalizedText } from './DescriptorText';
import { validateProviderSettingDescriptors } from './ProviderSettingDescriptors';
import {
    isValidBrowserUserAgent,
    isValidRequestHeaderOverrides,
} from './BrowserIdentityValidation';
import { validatePanelDescriptors } from './PanelDescriptors';

const PROVIDER_HOST_PATTERN = /^[A-Za-z0-9.-]+$/;

const DESCRIPTOR_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/;

/** Validates the provider descriptors. */
export function validateProviderDescriptors(metadata: ProviderMetadata): void {
    validateFileDropDescriptor(metadata);
    validateExternalAppDeclarations(metadata);
    validateExternalAppManifests(metadata);
    validateBrowserDescriptor(metadata);
    validateMenuMetadata(metadata);
    validateAddressMetadata(metadata);
    validateShortcutShape(metadata);
    validateLocaleMetadata(metadata);
    validateIsolationMetadata(metadata);
    validateBrowserIdentityMetadata(metadata);
    validatePictureInPictureMetadata(metadata);

    const settingTypes = validateProviderSettingDescriptors(metadata);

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

    validateActionShortcuts(metadata);
}

function isOptionalBoundedStringArray(
    value: readonly string[] | undefined,
    maximumItems: number,
    maximumItemLength: number,
): boolean {
    if (value === undefined) return true;
    if (!isBoundedArray(value, maximumItems)) return false;
    return value.every(
        (item) => isBoundedString(item, maximumItemLength) && item.length > 0,
    );
}

function requireSettingType(
    providerId: string,
    key: string,
    expected: 'boolean' | 'item-list',
    settingTypes: ReadonlyMap<
        string,
        'boolean' | 'item-list' | 'select' | 'number'
    >,
): void {
    if (settingTypes.get(key) !== expected) {
        throw new Error(
            `Provider ${providerId} short-form capability requires ${expected} setting ${key}.`,
        );
    }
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
    if (!hasIdentityOverride || !hasValidUserAgent || !hasValidHeaders) {
        throw new Error(
            `Provider ${metadata.id} has invalid browser identity metadata.`,
        );
    }
    if (!hasValidClientHints || !hasValidHosts) {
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

/** Recognizes the Provider address host character set; boundary dots are checked separately. */
function isProviderAddressHost(value: unknown): boolean {
    if (typeof value !== 'string' || !PROVIDER_HOST_PATTERN.test(value))
        return false;
    return !value.startsWith('.') && !value.endsWith('.');
}

function validateExternalAppDeclarations(metadata: ProviderMetadata): void {
    const ids = metadata.externalApps;
    if (ids === undefined) return;
    if (!isBoundedArray(ids, 64))
        throw new Error('Invalid Provider external app declarations.');
    if (
        ids.some(
            (id) => typeof id !== 'string' || !DESCRIPTOR_ID_PATTERN.test(id),
        )
    ) {
        throw new Error('Invalid Provider external app declarations.');
    }
    if (new Set(ids).size !== ids.length)
        throw new Error('Invalid Provider external app declarations.');
}

function validateBrowserDescriptor(metadata: ProviderMetadata): void {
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
}

function validateMenuMetadata(metadata: ProviderMetadata): void {
    const menu = metadata.menu;
    if (!menu || !isNonBlankString(menu.category, 80)) {
        throw new Error(`Provider ${metadata.id} has invalid menu metadata.`);
    }
    if (menu.order !== undefined && !Number.isFinite(menu.order)) {
        throw new Error(`Provider ${metadata.id} has invalid menu metadata.`);
    }
    if (menu.icon !== undefined && !isBoundedString(menu.icon, 262_144)) {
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
}

function validateAddressMetadata(metadata: ProviderMetadata): void {
    if (!metadata.address) return;
    const hosts = metadata.address.hosts;
    if (!isBoundedArray(hosts, 40, 1)) {
        throw new Error(`Provider ${metadata.id} has invalid address hosts.`);
    }
    if (!hosts.every(isProviderAddressHost)) {
        throw new Error(`Provider ${metadata.id} has invalid address hosts.`);
    }
}

function validateShortcutShape(metadata: ProviderMetadata): void {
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
}

function validateLocaleMetadata(metadata: ProviderMetadata): void {
    const locale = metadata.locale;
    if (!locale) return;
    if (locale.supportedLocales !== undefined) {
        if (!isBoundedArray(locale.supportedLocales, 40)) {
            throw new Error(
                `Provider ${metadata.id} has invalid locale metadata.`,
            );
        }
        if (
            !locale.supportedLocales.every((item) => isNonBlankString(item, 40))
        ) {
            throw new Error(
                `Provider ${metadata.id} has invalid locale metadata.`,
            );
        }
    }
    if (
        locale.defaultLocale !== undefined &&
        !isNonBlankString(locale.defaultLocale, 40)
    ) {
        throw new Error(`Provider ${metadata.id} has invalid locale metadata.`);
    }
}

function validateIsolationMetadata(metadata: ProviderMetadata): void {
    const isolation = metadata.isolation;
    if (!isolation) return;
    if (isolation.drm !== undefined && typeof isolation.drm !== 'boolean') {
        throw new Error(
            `Provider ${metadata.id} has invalid isolation metadata.`,
        );
    }
    if (
        isolation.defaultBrowserProfile !== undefined &&
        !isNonBlankString(isolation.defaultBrowserProfile)
    ) {
        throw new Error(
            `Provider ${metadata.id} has invalid isolation metadata.`,
        );
    }
}

function validateActionShortcuts(metadata: ProviderMetadata): void {
    const localShortcutIds = new Set<string>();
    for (const shortcut of metadata.shortcut?.actions ?? []) {
        if (!isObject(shortcut) || typeof shortcut.id !== 'string') {
            throw new Error(
                `Provider ${metadata.id} has an invalid action shortcut.`,
            );
        }
        if (
            typeof shortcut.defaultKey !== 'string' ||
            typeof shortcut.action !== 'string'
        ) {
            throw new Error(
                `Provider ${metadata.id} has an invalid action shortcut.`,
            );
        }
        if (
            shortcut.target !== undefined &&
            !['provider', 'renderer'].includes(shortcut.target)
        )
            throw new Error(
                `Provider ${metadata.id} has an invalid shortcut target.`,
            );
        if (
            shortcut.modifierVariants !== undefined &&
            (!Array.isArray(shortcut.modifierVariants) ||
                shortcut.modifierVariants.length > 2 ||
                shortcut.modifierVariants.some(
                    (value) => !['control', 'alt'].includes(value),
                ))
        )
            throw new Error(
                `Provider ${metadata.id} has invalid shortcut modifiers.`,
            );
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
