import type {
    ApplicationLinkId,
    AppLocale,
    AppTheme,
} from '../../../Common/IPC';
import {
    isAppLocale,
    isAppTheme,
    isGraphicsMode,
} from '../../../Common/PreferenceValidation';
import { isRecord, isBoundedString } from '../../../Common/Validation';

export { isDevToolsMode } from '../../../Common/PreferenceValidation';

const APPLICATION_LINK_IDS: ReadonlySet<unknown> = new Set<ApplicationLinkId>([
    'website',
    'github',
    'discord',
    'developerYouTube',
]);

/** Determines whether the application link ID condition applies. */
export function isApplicationLinkId(
    value: unknown,
): value is ApplicationLinkId {
    return APPLICATION_LINK_IDS.has(value);
}

/** Performs the require path string operation. */
export function requirePathString(value: unknown): string {
    if (typeof value !== 'string') {
        throw new TypeError('A local path is required.');
    }
    return value;
}

/** Performs the require search query operation. */
export function requireSearchQuery(value: unknown): string {
    if (!isBoundedString(value, 260)) {
        throw new TypeError('A valid search query is required.');
    }
    return value;
}

/** Performs the require identifier operation. */
export function requireIdentifier(value: unknown, label: string): string {
    if (!isBoundedString(value, 260) || !value) {
        throw new TypeError(`${label} id must be a valid string.`);
    }
    return value;
}

/** Performs the require app locale operation. */
export function requireAppLocale(value: unknown): AppLocale {
    if (!isAppLocale(value)) {
        throw new TypeError('A supported app locale is required.');
    }
    return value;
}

/** Performs the require app theme operation. */
export function requireAppTheme(value: unknown): AppTheme {
    if (!isAppTheme(value)) {
        throw new TypeError('A supported app theme is required.');
    }
    return value;
}

/** Reads the requested graphics mode. */
export function readRequestedGraphicsMode(
    patch: unknown,
): 'native' | 'capture' | 'software' | undefined {
    if (!isRecord(patch)) {
        return undefined;
    }
    const value = patch.graphicsMode;
    if (!Object.prototype.hasOwnProperty.call(patch, 'graphicsMode'))
        return undefined;
    if (!isGraphicsMode(value)) {
        throw new TypeError('A supported graphics mode is required.');
    }
    return value;
}

/** Determines whether the graphics restart confirmed condition applies. */
export function isGraphicsRestartConfirmed(options: unknown): boolean {
    return isRecord(options) && options.restartForGraphicsChange === true;
}
