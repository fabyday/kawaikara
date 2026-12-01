import { isBundleIdentifier } from '../../../Common/TextValidation';
import {
    isFiniteNumber,
    isRecord,
    isNonBlankString,
    isBoundedString,
} from '../../../Common/Validation';
import {
    isAppLocale as isStrictAppLocale,
    isDevToolsMode as isStrictDevToolsMode,
    isAppTheme,
    isGraphicsMode,
} from '../../../Common/PreferenceValidation';
import { validateProviderSettings } from './ProviderPreferences';
import { clamp } from '../../Math/Scalar';
import {
    DEFAULT_APP_WINDOW,
    validateAppWindow,
    validateAppWindowLastPosition,
} from '../../../Common/AppWindow';
import { readFileSync } from 'node:fs';
import type { ReleaseChannel } from '../../../Common/BuildConfig';
import type {
    AppLocale,
    GraphicsMode,
    LogLevelPreference,
    LogSourcePreference,
    PreferenceState,
    ScopedLocale,
} from '../../../Common/IPC';
import { APPLICATION_LOG_SOURCE_IDS } from '../../../Common/Logging';
import {
    DEFAULT_KAWAI_SHORTCUT_DELAY_SECONDS,
    validateKawaiShortcutDelaySeconds,
} from '../../../Common/KawaiShortcut';
import {
    DEFAULT_PICTURE_IN_PICTURE_PLACEMENT,
    DEFAULT_PICTURE_IN_PICTURE_PORTRAIT_SIZE,
    DEFAULT_PICTURE_IN_PICTURE_SIZE,
    DEFAULT_PICTURE_IN_PICTURE_SUBTITLE_SCALE,
    validatePictureInPictureSubtitleScale,
    validatePictureInPicturePlacement,
    validatePictureInPicturePortraitSize,
    validatePictureInPictureSize,
} from '../../../Common/PictureInPicture';
import {
    DEFAULT_VIDEO_SEEK_SECONDS,
    MAX_VIDEO_SEEK_SECONDS,
    MIN_VIDEO_SEEK_SECONDS,
} from '../../../Common/VideoControls';
import { validateDevelopmentInspectorPort } from '../Bundle/DevelopmentValidation';

const SCOPED_LOCALE_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const LOG_LEVELS: ReadonlySet<unknown> = new Set<LogLevelPreference>([
    'error',
    'warn',
    'info',
    'verbose',
    'debug',
    'all',
    'none',
]);
const LOG_SOURCES = new Set<string>(APPLICATION_LOG_SOURCE_IDS);

/** Startup defaults used when stored preferences are absent or invalid. */
export const DEFAULT_PREFERENCES: PreferenceState = {
    appWindow: DEFAULT_APP_WINDOW,
    alwaysOnTop: false,
    kawaiShortcutEnabled: true,
    kawaiShortcutDelaySeconds: DEFAULT_KAWAI_SHORTCUT_DELAY_SECONDS,
    // Unlimited selection is opt-in; preserve the existing timed default.
    kawaiShortcutUnlimitedWait: false,
    graphicsMode: 'capture',
    openMenuOnStartup: false,
    closeMenuOnEscape: true,
    closeMenuOnOutsideClick: true,
    automaticUpdates: false,
    updateChannel: __KAWAIKARA_BUILD_CHANNEL__,
    defaultSiteId: 'kawaikara.youtube',
    devToolsMode: 'detach',
    openDevToolsAutomatically: false,
    developmentMode: false,
    developmentInspectorEnabled: false,
    developmentInspectorPort: 9230,
    appLocale: 'system',
    appTheme: 'dark',
    pictureInPicturePlacement: DEFAULT_PICTURE_IN_PICTURE_PLACEMENT,
    pictureInPicturePortraitSize: DEFAULT_PICTURE_IN_PICTURE_PORTRAIT_SIZE,
    pictureInPictureSize: DEFAULT_PICTURE_IN_PICTURE_SIZE,
    pictureInPictureSubtitleScale: DEFAULT_PICTURE_IN_PICTURE_SUBTITLE_SCALE,
    pluginLocales: {},
    siteLocales: {},
    browserProfiles: [],
    siteBrowserProfiles: {},
    providerSettings: {},
    menuCategoryOrder: [],
    menuSiteOrder: [],
    videoSeekSeconds: DEFAULT_VIDEO_SEEK_SECONDS,
    videoOverlayHideSeconds: 1.8,
    videoControlsLayout: 'inline',
    videoVolume: 100,
    logLevel: 'info',
    logSources: 'all',
    shortcuts: {},
};

/** Merges the validated preferences. */
export function mergeValidatedPreferences(value: unknown): PreferenceState {
    if (!isRecord(value)) {
        return { ...DEFAULT_PREFERENCES };
    }
    const candidate = value;
    return {
        appWindow: validateAppWindow(candidate.appWindow),
        appWindowLastPosition: validateAppWindowLastPosition(
            candidate.appWindowLastPosition,
        ),
        alwaysOnTop:
            typeof candidate.alwaysOnTop === 'boolean'
                ? candidate.alwaysOnTop
                : DEFAULT_PREFERENCES.alwaysOnTop,
        kawaiShortcutEnabled:
            typeof candidate.kawaiShortcutEnabled === 'boolean'
                ? candidate.kawaiShortcutEnabled
                : DEFAULT_PREFERENCES.kawaiShortcutEnabled,
        kawaiShortcutDelaySeconds: validateKawaiShortcutDelaySeconds(
            candidate.kawaiShortcutDelaySeconds,
        ),
        kawaiShortcutUnlimitedWait:
            candidate.kawaiShortcutUnlimitedWait === true,
        graphicsMode: resolveGraphicsMode(candidate.graphicsMode, value),
        openMenuOnStartup:
            typeof candidate.openMenuOnStartup === 'boolean'
                ? candidate.openMenuOnStartup
                : DEFAULT_PREFERENCES.openMenuOnStartup,
        // Menu dismissal is a built-in behavior, including migrated profiles.
        closeMenuOnEscape: true,
        closeMenuOnOutsideClick: true,
        automaticUpdates:
            typeof candidate.automaticUpdates === 'boolean'
                ? candidate.automaticUpdates
                : DEFAULT_PREFERENCES.automaticUpdates,
        updateChannel: resolveUpdateChannel(candidate.updateChannel),
        defaultSiteId:
            typeof candidate.defaultSiteId === 'string' &&
            candidate.defaultSiteId.trim()
                ? candidate.defaultSiteId
                : DEFAULT_PREFERENCES.defaultSiteId,
        devToolsMode: isDevToolsMode(candidate.devToolsMode)
            ? candidate.devToolsMode
            : DEFAULT_PREFERENCES.devToolsMode,
        openDevToolsAutomatically:
            typeof candidate.openDevToolsAutomatically === 'boolean'
                ? candidate.openDevToolsAutomatically
                : DEFAULT_PREFERENCES.openDevToolsAutomatically,
        developmentMode:
            typeof candidate.developmentMode === 'boolean'
                ? candidate.developmentMode
                : DEFAULT_PREFERENCES.developmentMode,
        developmentInspectorEnabled:
            typeof candidate.developmentInspectorEnabled === 'boolean'
                ? candidate.developmentInspectorEnabled
                : DEFAULT_PREFERENCES.developmentInspectorEnabled,
        developmentInspectorPort: validateDevelopmentInspectorPort(
            candidate.developmentInspectorPort,
            DEFAULT_PREFERENCES.developmentInspectorPort,
        ),
        appLocale: isAppLocale(candidate.appLocale)
            ? candidate.appLocale
            : DEFAULT_PREFERENCES.appLocale,
        appTheme: isAppTheme(candidate.appTheme)
            ? candidate.appTheme
            : DEFAULT_PREFERENCES.appTheme,
        pictureInPicturePlacement: validatePictureInPicturePlacement(
            candidate.pictureInPicturePlacement,
        ),
        pictureInPicturePortraitSize: validatePictureInPicturePortraitSize(
            candidate.pictureInPicturePortraitSize,
        ),
        pictureInPictureSize: validatePictureInPictureSize(
            candidate.pictureInPictureSize,
        ),
        pictureInPictureSubtitleScale: validatePictureInPictureSubtitleScale(
            candidate.pictureInPictureSubtitleScale,
        ),
        pluginLocales: validateLocaleRecord(candidate.pluginLocales),
        siteLocales: validateLocaleRecord(candidate.siteLocales),
        browserProfiles: validateBrowserProfiles(candidate.browserProfiles),
        siteBrowserProfiles: validateBrowserProfileAssignments(
            candidate.siteBrowserProfiles,
        ),
        providerSettings: validateProviderSettings(candidate.providerSettings),
        menuCategoryOrder: validateOrderedIds(candidate.menuCategoryOrder, 160),
        menuSiteOrder: validateOrderedIds(candidate.menuSiteOrder, 320),
        videoSeekSeconds: validateVideoSeekSeconds(candidate.videoSeekSeconds),
        videoOverlayHideSeconds: validateVideoOverlayHideSeconds(
            candidate.videoOverlayHideSeconds,
        ),
        videoControlsLayout:
            candidate.videoControlsLayout === 'overlay' ? 'overlay' : 'inline',
        videoVolume: validateVideoVolume(candidate.videoVolume),
        logLevel: isLogLevel(candidate.logLevel)
            ? candidate.logLevel
            : DEFAULT_PREFERENCES.logLevel,
        logSources: validateLogSources(candidate.logSources),
        shortcuts: validateShortcutRecord(candidate.shortcuts),
    };
}

/** Reads the startup graphics mode. */
export function readStartupGraphicsMode(filePath: string): GraphicsMode {
    try {
        const value: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
        if (!isRecord(value)) {
            return DEFAULT_PREFERENCES.graphicsMode;
        }
        return resolveGraphicsMode(value.graphicsMode, value);
    } catch {
        return DEFAULT_PREFERENCES.graphicsMode;
    }
}

function resolveGraphicsMode(value: unknown, source?: unknown): GraphicsMode {
    if (isGraphicsMode(value)) {
        return value;
    }
    if (isRecord(source)) {
        const legacy = source.enableGpuAcceleration;
        if (legacy === true) return 'native';
        if (legacy === false) return 'capture';
    }
    return DEFAULT_PREFERENCES.graphicsMode;
}

function validateVideoOverlayHideSeconds(value: unknown): number {
    if (!isFiniteNumber(value)) {
        return DEFAULT_PREFERENCES.videoOverlayHideSeconds;
    }
    return clamp(Math.round(value * 10) / 10, 0.5, 30);
}

function validateVideoVolume(value: unknown): number {
    if (!isFiniteNumber(value)) {
        return DEFAULT_PREFERENCES.videoVolume;
    }
    return clamp(Math.round(value), 0, 100);
}

function isLogLevel(value: unknown): value is LogLevelPreference {
    return LOG_LEVELS.has(value);
}

function validateLogSources(value: unknown): LogSourcePreference {
    if (value === 'all') return value;
    if (!Array.isArray(value)) return DEFAULT_PREFERENCES.logSources;
    return [
        ...new Set(
            value.filter(
                (entry): entry is string =>
                    typeof entry === 'string' && LOG_SOURCES.has(entry),
            ),
        ),
    ].slice(0, APPLICATION_LOG_SOURCE_IDS.length);
}

function validateVideoSeekSeconds(value: unknown): number {
    if (!isFiniteNumber(value)) {
        return DEFAULT_VIDEO_SEEK_SECONDS;
    }
    return Math.min(
        MAX_VIDEO_SEEK_SECONDS,
        Math.max(MIN_VIDEO_SEEK_SECONDS, Math.round(value)),
    );
}

function validateOrderedIds(value: unknown, maximumItems: number): string[] {
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of value) {
        if (typeof item !== 'string') continue;
        const id = item.trim();
        if (!id || id.length > 160 || seen.has(id)) continue;
        seen.add(id);
        result.push(id);
        if (result.length >= maximumItems) break;
    }
    return result;
}

function validateBrowserProfiles(
    value: unknown,
): PreferenceState['browserProfiles'] {
    if (!Array.isArray(value)) return [];
    const ids = new Set<string>();
    return value.flatMap((item) => {
        if (!isRecord(item)) return [];
        const candidate = item;
        const id = typeof candidate.id === 'string' ? candidate.id.trim() : '';
        const name =
            typeof candidate.name === 'string' ? candidate.name.trim() : '';
        if (!id || ids.has(id) || !isBundleIdentifier(id)) return [];
        if (!isNonBlankString(name, 80)) return [];
        ids.add(id);
        return [{ id, name, persistent: candidate.persistent !== false }];
    });
}

function validateBrowserProfileAssignments(
    value: unknown,
): Record<string, string> {
    if (!isRecord(value)) return {};
    return Object.fromEntries(
        Object.entries(value).filter((entry): entry is [string, string] => {
            const [siteId, profileId] = entry;
            if (!isNonBlankString(siteId, 160)) return false;
            if (!isBoundedString(profileId, 320)) return false;
            return (
                profileId === 'isolated' ||
                profileId.startsWith('user:') ||
                profileId.startsWith('plugin:')
            );
        }),
    );
}

function resolveUpdateChannel(storedChannel: unknown): ReleaseChannel {
    // Reading the stored field is retained; only the build determines update compatibility.
    void storedChannel;
    return __KAWAIKARA_BUILD_CHANNEL__;
}

function isAppLocale(value: unknown): value is AppLocale {
    // Stored preferences historically accept values through string coercion.
    return isStrictAppLocale(String(value));
}

function isDevToolsMode(
    value: unknown,
): value is PreferenceState['devToolsMode'] {
    return isStrictDevToolsMode(String(value));
}

function isScopedLocale(value: unknown): value is ScopedLocale {
    if (value === 'inherit' || isAppLocale(value)) return true;
    return typeof value === 'string' && SCOPED_LOCALE_PATTERN.test(value);
}

function validateLocaleRecord(value: unknown): Record<string, ScopedLocale> {
    if (!isRecord(value)) return {};
    return Object.fromEntries(
        Object.entries(value).filter(
            (entry): entry is [string, ScopedLocale] =>
                Boolean(entry[0].trim()) && isScopedLocale(entry[1]),
        ),
    );
}

function validateShortcutRecord(value: unknown): Record<string, string> {
    if (!isRecord(value)) return {};
    return Object.fromEntries(
        Object.entries(value).filter(
            (entry): entry is [string, string] =>
                Boolean(entry[0].trim()) && isBoundedString(entry[1], 128),
        ),
    );
}
