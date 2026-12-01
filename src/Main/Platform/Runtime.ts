const CHROME_PLATFORM_TOKENS = new Map<NodeJS.Platform, string>([
    ['win32', 'Windows NT 10.0; Win64; x64'],
    ['darwin', 'Macintosh; Intel Mac OS X 10_15_7'],
]);

/** Operating systems supported by Kawaikara's native integration layer. */
export type SupportedPlatform = 'darwin' | 'win32' | 'linux';

/** Select an implementation without exposing OS dispatch to application callers. */
export function selectPlatform<T>(
    implementations: Record<SupportedPlatform, T>,
): T {
    switch (process.platform) {
        case 'darwin':
            return implementations.darwin;
        case 'win32':
            return implementations.win32;
        case 'linux':
            return implementations.linux;
        default:
            throw new Error(
                `Unsupported operating system: ${process.platform}`,
            );
    }
}

/**
 * Creates a reduced Chrome user agent for the platform Electron actually runs on.
 *
 * @param chromeVersion - Electron's Chromium version, such as `process.versions.chrome`.
 * @param platform - The Node.js platform identifier.
 * @returns A Chrome-style UA without Electron or application product tokens.
 */
export function createPlatformChromeUserAgent(
    chromeVersion: string,
    platform: NodeJS.Platform,
): string {
    const major = chromeVersion.split('.')[0];
    const platformToken =
        CHROME_PLATFORM_TOKENS.get(platform) ?? 'X11; Linux x86_64';
    return `Mozilla/5.0 (${platformToken}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
}
