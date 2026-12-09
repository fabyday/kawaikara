import {
    isCredentialFreeHttpsUrl,
    hasUrlCredentials,
    hasSingleOpenTarget,
} from '../../../Common/UrlValidation';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Defines the shared Kawaikara protocol constant. */
export const KAWAIKARA_PROTOCOL = 'kawaikara';

/** Defines the shared max deep link length constant. */
const MAX_DEEP_LINK_LENGTH = 16_384;
/** Defines the shared max target URL length constant. */
const MAX_TARGET_URL_LENGTH = 8_192;

/** Describes the external open request contract. */
export interface ExternalOpenRequest {
    /** The target URL value. */
    readonly targetUrl: string;
    /** Starts or focuses the bridge host without opening content or granting permissions. */
    readonly bridgeWake?: boolean;
    /** Absolute local file supplied by the operating system, never by a deep link. */
    readonly localFilePath?: string;
}

/** Parses the external open URL. */
export function parseExternalOpenUrl(
    value: string,
): ExternalOpenRequest | undefined {
    if (!value || value.length > MAX_DEEP_LINK_LENGTH) {
        return undefined;
    }

    try {
        const deepLink = new URL(value);
        if (value === 'kawaikara://bridge/wake')
            return {
                targetUrl: value,
                bridgeWake: true,
            };
        if (
            deepLink.protocol !== `${KAWAIKARA_PROTOCOL}:` ||
            !hasSingleOpenTarget(deepLink)
        )
            return undefined;
        if (hasUrlCredentials(deepLink) || deepLink.port) return undefined;

        const targetValue = deepLink.searchParams.get('url');
        if (!targetValue || targetValue.length > MAX_TARGET_URL_LENGTH) {
            return undefined;
        }

        const target = new URL(targetValue);
        if (!isCredentialFreeHttpsUrl(target)) {
            return undefined;
        }

        // Provider availability is intentionally resolved after Bundle discovery.
        // ExternalOpen is used before Electron is ready, when installed and
        // development Bundle manifests have not been loaded yet. ProviderManager later
        // matches this URL against each live Provider's descriptors.address.hosts.
        return {
            targetUrl: target.href,
        };
    } catch {
        return undefined;
    }
}

/**
 * Parses OS file and protocol requests after the process launch arguments.
 * @param args - Full process argv, including its executable.
 * @param defaultApp - Electron's development launcher includes a separate app entry to skip.
 * @returns Requests whose supported file types are decided by installed Providers later.
 */
export function parseExternalOpenArguments(
    args: readonly string[],
    defaultApp = false,
): ExternalOpenRequest[] {
    return args.flatMap((value, index) => {
        const request =
            parseExternalOpenUrl(value) ??
            (index >= (defaultApp ? 2 : 1)
                ? parseExternalFile(value)
                : undefined);
        return request ? [request] : [];
    });
}

/** Accepts absolute file arguments without granting local access to protocol URLs. */
export function parseExternalFile(
    value: string,
): ExternalOpenRequest | undefined {
    if (!value || value.length > 4096 || value.includes('\0')) return undefined;
    try {
        const filename = value.startsWith('file:')
            ? fileURLToPath(value)
            : value;
        if (!path.isAbsolute(filename) || isWindowsDevicePath(filename))
            return undefined;
        return {
            /** Canonical file URL used in diagnostics. */
            targetUrl: pathToFileURL(filename).href,
            /** OS-provided path resolved against installed Provider declarations after startup. */
            localFilePath: filename,
        };
    } catch {
        return undefined;
    }
}

/** Detects Windows device namespace paths excluded from external file opening. */
function isWindowsDevicePath(value: string): boolean {
    return /^\\\\[?.]\\/.test(value);
}
