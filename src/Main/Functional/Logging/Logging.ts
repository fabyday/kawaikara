import { summarizeLogText } from './LogMessageSummary';
import { app } from 'electron';
import type { LogLevelPreference } from '../../../Common/IPC';

const CERTIFICATE_OMITTED = '[Certificate omitted]';
const CERTIFICATE_PEM_PATTERN =
    /-----BEGIN CERTIFICATE-----[\s\S]*?(?:-----END CERTIFICATE-----|$)/g;
const CERTIFICATE_KEY = /^(?:certificate|issuerCert|peerCertificate)$/i;

const AUTHORIZATION_SECRET_PATTERN = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi;
const QUERY_SECRET_PATTERN =
    /([?&](?:access_token|refresh_token|id_token|token|code|password|secret|api_key)=)[^&#\s]+/gi;
const STRUCTURED_SECRET_PATTERN =
    /(["']?(?:authorization|cookie|set-cookie|password|secret|api[-_]?key|token|access[-_]?token|refresh[-_]?token)["']?\s*[:=]\s*)[^,;\s}\]]+/gi;

/** Defines the shared log levels constant. */
const LOG_LEVELS = [
    'error',
    'warn',
    'info',
    'verbose',
    'debug',
    'silly',
] as const;
/** Defines the log level type. */
type LogLevel = (typeof LOG_LEVELS)[number];
/** Defines the shared sensitive key constant. */
const SENSITIVE_KEY =
    /^(?:authorization|cookie|set-cookie|password|passwd|secret|api[-_]?key|token|access[-_]?token|refresh[-_]?token|id[-_]?token|session[-_]?token|credential)$/i;

/** Formats the console source. */
export function formatConsoleSource(
    sourceId: string,
    lineNumber: number,
): string {
    if (!sourceId) return '';
    try {
        const url = new URL(sourceId);
        if (['data:', 'javascript:'].includes(url.protocol))
            return `[inline script]:${String(lineNumber)}`;
        url.username = '';
        url.password = '';
        url.search = '';
        url.hash = '';
        return `${url.href}:${String(lineNumber)}`;
    } catch {
        return `${sanitizeString(sourceId)}:${String(lineNumber)}`;
    }
}

/** Performs the sanitize log value operation. */
export function sanitizeLogValue(
    value: unknown,
    seen = new WeakSet<object>(),
    depth = 0,
): unknown {
    if (typeof value === 'string') return sanitizeString(value);
    if (value === null || value === undefined) return value;
    switch (typeof value) {
        case 'number':
        case 'boolean':
        case 'bigint':
            return value;
    }
    if (value instanceof Error) {
        return {
            name: value.name,
            message: sanitizeString(value.message),
            stack: value.stack ? sanitizeString(value.stack) : undefined,
            cause:
                depth < 4
                    ? sanitizeLogValue(value.cause, seen, depth + 1)
                    : undefined,
        };
    }
    if (value instanceof URL) return sanitizeString(value.href);
    if (value instanceof Date) return value;
    if (typeof value !== 'object') return String(value);
    if (seen.has(value)) return '[Circular]';
    if (depth >= 5) return '[Truncated]';

    seen.add(value);
    if (Array.isArray(value)) {
        return value
            .slice(0, 80)
            .map((entry) => sanitizeLogValue(entry, seen, depth + 1));
    }

    if (
        'data' in value &&
        typeof value.data === 'string' &&
        value.data.includes('-----BEGIN CERTIFICATE-----')
    ) {
        return CERTIFICATE_OMITTED;
    }

    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return value;
    return Object.fromEntries(
        Object.entries(value).map(([key, entry]) => [
            key,
            CERTIFICATE_KEY.test(key)
                ? CERTIFICATE_OMITTED
                : SENSITIVE_KEY.test(key)
                  ? '[REDACTED]'
                  : sanitizeLogValue(entry, seen, depth + 1),
        ]),
    );
}

/** Resolves the log level. */
export function resolveLogLevel(): LogLevel {
    const configured = resolveEnvironmentLogLevel();
    return configured || (app.isPackaged ? 'info' : 'debug');
}

/** Resolves the environment log level. */
export function resolveEnvironmentLogLevel(): LogLevel | undefined {
    const configured = process.env.KAWAIKARA_LOG_LEVEL?.toLowerCase();
    return LOG_LEVELS.find((level) => level === configured);
}

/** Maps the hierarchical preference onto electron-log's transport threshold. */
export function resolvePreferenceLogLevel(
    value: LogLevelPreference,
): LogLevel | false {
    if (value === 'none') return false;
    return value === 'all' ? 'silly' : value;
}

function sanitizeString(value: string): string {
    return summarizeLogText(
        value.replace(CERTIFICATE_PEM_PATTERN, CERTIFICATE_OMITTED),
    )
        .replace(/\bhttps?:\/\/[^\s"'<>]+/gi, sanitizeUrlText)
        .replace(AUTHORIZATION_SECRET_PATTERN, '$1 [REDACTED]')
        .replace(QUERY_SECRET_PATTERN, '$1[REDACTED]')
        .replace(STRUCTURED_SECRET_PATTERN, '$1[REDACTED]')
        .replace(/(https?:\/\/)[^/@\s]+@/gi, '$1[REDACTED]@');
}

function sanitizeUrlText(value: string): string {
    try {
        const url = new URL(value);
        const hadSearch = Boolean(url.search);
        url.username = '';
        url.password = '';
        url.search = '';
        url.hash = '';
        return `${url.href}${hadSearch ? '?[REDACTED]' : ''}`;
    } catch {
        return value;
    }
}
