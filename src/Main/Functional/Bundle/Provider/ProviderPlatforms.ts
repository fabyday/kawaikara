import type { ProviderPlatforms } from '@kawaikara/site-api';

/**
 * Evaluates the author's platform declaration without probing executable code.
 * @param platforms - Manifest restriction; omission and all allow every platform.
 * @param platform - Runtime operating-system identifier.
 * @returns Whether the Provider may appear in selection and be activated.
 */
export function supportsProviderPlatform(
    platforms: ProviderPlatforms | undefined,
    platform: string = process.platform,
): boolean {
    return (
        platforms === undefined ||
        platforms === 'all' ||
        platforms.some((supported) => supported === platform)
    );
}

/**
 * Validates manifest platform metadata before any Provider code is loaded.
 * @param value - Untrusted JSON field from a Provider manifest.
 * @returns Validated restriction, preserving omission for older bundles.
 * @throws When the field contains an unknown platform or an empty/duplicate list.
 */
export function validateProviderPlatforms(
    value: unknown,
): ProviderPlatforms | undefined {
    if (value === undefined || value === 'all') return value;
    if (
        !Array.isArray(value) ||
        value.length === 0 ||
        value.some((item) => !['darwin', 'linux', 'win32'].includes(item)) ||
        new Set(value).size !== value.length
    ) {
        throw new TypeError(
            'Provider platforms must be all or a non-empty unique list of darwin, linux, win32.',
        );
    }
    return Object.freeze([...value]) as ProviderPlatforms;
}
