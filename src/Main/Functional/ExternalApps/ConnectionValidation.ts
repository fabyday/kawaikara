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
    return /^(chrome-extension:\/\/[a-p]{32}|moz-extension:\/\/[a-zA-Z0-9-]{1,80})$/.test(value);
}

/** Recognizes the bridge's inline PNG base64 syntax; decoding and size limits are separate. */
export function isInlinePngIcon(value: string): boolean {
    return /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(value);
}

/** Recognizes bounded browser request IDs used for replay tracking. */
export function isBridgeRequestId(value: string): boolean {
    return /^[a-zA-Z0-9-]{16,80}$/.test(value);
}
