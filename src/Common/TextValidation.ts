const BUNDLE_IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const PROVIDER_IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/;
const RESOURCE_IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$/;
const INJECTION_IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,511}$/;
const PROVIDER_ACTION_IDENTIFIER_PATTERN =
    /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/;

/** Recognizes the bounded Bundle/profile identifier syntax; colons are excluded. */
export function isBundleIdentifier(value: string): boolean {
    return BUNDLE_IDENTIFIER_PATTERN.test(value);
}

/** Recognizes Provider and setting identifiers, including colon-separated namespaces. */
export function isProviderIdentifier(value: string): boolean {
    return PROVIDER_IDENTIFIER_PATTERN.test(value);
}

/** Detects the HTTPS prefix case-insensitively; does not validate the remainder of the URL. */
export function hasHttpsScheme(value: string): boolean {
    return /^https:\/\//i.test(value);
}

/** Detects a Windows drive prefix, including drive-relative paths. */
export function hasWindowsDrivePrefix(value: string): boolean {
    return /^[A-Za-z]:/.test(value);
}

/** Recognizes the bounded identity used for Bundle resource declarations. */
export function isResourceIdentifier(value: string): boolean {
    return RESOURCE_IDENTIFIER_PATTERN.test(value);
}

/** Recognizes the bounded identity used to register page injections. */
export function isInjectionIdentifier(value: string): boolean {
    return INJECTION_IDENTIFIER_PATTERN.test(value);
}

/** Recognizes a dot followed by one to sixteen lowercase alphanumeric extension characters. */
export function isLiteralFileExtension(value: string): boolean {
    return /^\.[a-z0-9]{1,16}$/.test(value);
}

/** Recognizes bounded Provider action names, including colon-separated namespaces. */
export function isProviderActionIdentifier(value: string): boolean {
    return PROVIDER_ACTION_IDENTIFIER_PATTERN.test(value);
}

/** Detects CR or LF characters that cannot appear in a single HTTP header. */
export function containsLineBreak(value: string): boolean {
    return /[\r\n]/.test(value);
}

/** Detects a leading URI scheme; does not validate the destination or URL policy. */
export function hasUrlScheme(value: string): boolean {
    return /^[A-Za-z][A-Za-z\d+.-]*:/.test(value);
}

/** Recognizes the protocol's 36-character hex/hyphen instance IDs; this is not strict UUID validation. */
export function isConnectionInstanceId(value: string): boolean {
    return /^[a-f0-9-]{36}$/.test(value);
}

/** Recognizes a 64-character lowercase hex token or SHA-256 digest without coercion policies. */
export function isLowercaseHex256(value: string): boolean {
    return /^[a-f0-9]{64}$/.test(value);
}

/** Recognizes lowercase dot/dash-separated distribution app identifiers. */
export function isDistributionAppId(value: string): boolean {
    return /^[a-z0-9]+(?:[.-][a-z0-9-]+)+$/.test(value);
}

/** Recognizes DOM keyboard codes for the top-row digits. */
export function isDigitKeyCode(value: string): boolean {
    return /^Digit[0-9]$/.test(value);
}

/** Detects an HTTP or HTTPS prefix; destination validation remains the caller's responsibility. */
export function hasHttpScheme(value: string): boolean {
    return /^https?:\/\//i.test(value);
}

/** Detects a drive letter followed by a backslash; does not check path containment. */
export function isWindowsDriveAbsolutePath(value: string): boolean {
    return /^[a-z]:\\/i.test(value);
}

/** Recognizes Apple desktop and mobile platform labels used for shortcut presentation. */
export function isApplePlatformName(value: string): boolean {
    return /Mac|iPhone|iPad|iPod/i.test(value);
}
