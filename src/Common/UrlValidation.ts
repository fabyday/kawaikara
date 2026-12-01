/** Matches explicit IPv4 loopback HTTP endpoints without URL credentials.
 * Paths, ports, query parameters and fragments remain the caller's policy.
 */
export function isCredentialFreeLoopbackHttpUrl(url: URL): boolean {
    if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1') return false;
    return !hasUrlCredentials(url);
}

/** Detects embedded user information independently of protocol and destination policy. */
export function hasUrlCredentials(url: URL): boolean {
    return Boolean(url.username || url.password);
}

/** Accepts HTTPS without embedded credentials or a non-default port; does not authorize hosts. */
export function isCredentialFreeHttpsUrl(url: URL): boolean {
    return url.protocol === 'https:' && !hasUrlCredentials(url) && !url.port;
}

/** Recognizes the open route and its unique target parameter; scheme and credentials remain caller policy. */
export function hasSingleOpenTarget(url: URL): boolean {
    if (url.hostname !== 'open') return false;
    if (url.pathname !== '' && url.pathname !== '/') return false;
    return url.searchParams.getAll('url').length === 1;
}
