/** Matches explicit IPv4 loopback HTTP endpoints without URL credentials.
 * Paths, ports, query parameters and fragments remain the caller's policy.
 */
export function isCredentialFreeLoopbackHttpUrl(url: URL): boolean {
    return (
        url.protocol === 'http:' &&
        url.hostname === '127.0.0.1' &&
        !url.username &&
        !url.password
    );
}
