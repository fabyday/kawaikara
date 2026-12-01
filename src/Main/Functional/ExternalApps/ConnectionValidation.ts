const BROWSER_EXTENSION_ORIGIN_PATTERN =
    /^(chrome-extension:\/\/[a-p]{32}|moz-extension:\/\/[a-zA-Z0-9-]{1,80})$/;
const INLINE_PNG_ICON_PATTERN = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;

/** Recognizes digest-named JSON cache entries. */
export function isDistributionCacheFileName(value: string): boolean {
    return /^[a-f0-9]{64}\.json$/.test(value);
}

/** Recognizes base64 icon syntax; decoded size and canonical encoding are checked separately. */
export function isBase64IconPayload(value: string): boolean {
    return /^[A-Za-z0-9+/]+={0,2}$/.test(value);
}

/** Recognizes filenames owned by the connection-record store. */
export function isConnectionRecordFileName(value: string): boolean {
    return /^[a-f0-9-]{36}\.json$/.test(value);
}

/** Recognizes the restricted external integration protocol name syntax. */
export function isIntegrationProtocol(value: string): boolean {
    return /^[a-z][a-z0-9.-]{2,79}$/.test(value);
}

/** Recognizes supported Chrome/Firefox extension origins for pairing. */
export function isBrowserExtensionOrigin(value: string): boolean {
    return BROWSER_EXTENSION_ORIGIN_PATTERN.test(value);
}

/** Recognizes the bridge's inline PNG base64 syntax; decoding and size limits are separate. */
export function isInlinePngIcon(value: string): boolean {
    return INLINE_PNG_ICON_PATTERN.test(value);
}

/** Recognizes bounded browser request IDs used for replay tracking. */
export function isBridgeRequestId(value: string): boolean {
    return /^[a-zA-Z0-9-]{16,80}$/.test(value);
}

/** Requires an exact loopback authority, rejecting aliases and alternate ports. */
export function isLoopbackRequestHost(
    host: string | undefined,
    port: number | undefined,
): boolean {
    if (port === undefined) return false;
    return host === `127.0.0.1:${port}`;
}

/** Accepts each declared action exactly once, regardless of order. */
export function hasExactDeclaredActions<T>(
    value: unknown,
    declared: readonly T[],
): value is T[] {
    if (!Array.isArray(value)) return false;
    if (value.length !== declared.length) return false;
    if (new Set(value).size !== value.length) return false;
    return value.every((action) => declared.includes(action));
}
