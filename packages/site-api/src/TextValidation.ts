/** Recognizes an owner/repository path without additional URL segments. */
export function isGitHubRepositoryPath(value: string): boolean {
    return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value);
}

/** Recognizes about:blank with an optional query or fragment. */
export function isBlankPopupUrl(value: string): boolean {
    return /^about:blank(?:[?#]|$)/i.test(value);
}

/** Detects an HTTP or HTTPS prefix without applying destination policy. */
export function hasHttpScheme(value: string): boolean {
    return /^https?:\/\//i.test(value);
}

/** Recognizes browser label locale keys; this is the adapter format, not full BCP 47 validation. */
export function isBrowserLocaleKey(value: string): boolean {
    return /^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/.test(value);
}

/** Recognizes the adapter's allowed CSS class-list characters. */
export function isBrowserClassList(value: string): boolean {
    return /^[a-zA-Z0-9_ -]*$/.test(value);
}

/** Recognizes bounded Provider identities in browser catalogs. */
export function isBrowserProviderId(value: string): boolean {
    return /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,159}$/.test(value);
}

/** Recognizes lowercase multi-label hosts accepted by browser catalogs. */
export function isBrowserProviderHost(value: string): boolean {
    return /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(value);
}

/** Recognizes the permitted HTTPS or image-data prefix; it does not decode images or fully validate URLs. */
export function hasSupportedProviderIconSource(value: string): boolean {
    return /^(?:https:\/\/[^\s]+|data:image\/(?:png|jpeg|webp|gif|svg\+xml|x-icon|vnd.microsoft.icon)[;,])/i.test(
        value,
    );
}

/** Accepts bounded Provider icon text with a supported source prefix; image decoding remains external. */
export function isProviderIcon(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        value.length <= 262144 &&
        hasSupportedProviderIconSource(value)
    );
}
