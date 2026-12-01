import {
    isRecord,
    isBoundedString,
    isFiniteNumber,
} from '../../../Common/Validation';
import { isLogRuntime } from './LogValidation';
import type {
    ApplicationLogEntry,
    ApplicationLogImportFailureReason,
    ApplicationLogLevel,
    ApplicationLogMetadata,
    ApplicationLogSourceDefinition,
} from '../../../Common/IPC';
import { APPLICATION_LOG_SOURCES } from '../../../Common/Logging';
import { KawaiLogArchiveError } from './LogArchive';

import {
    ANSI_ESCAPE_PATTERN,
    IMPORTED_LOG_MAX_LINE_COUNT,
    IMPORTED_LOG_MAX_LINE_LENGTH,
    IMPORTED_LOG_MAX_SIZE_BYTES,
    IMPORTED_LOG_OUTPUT_MAX_COUNT,
    IMPORTED_LOG_TOTAL_SIZE_BYTES,
    LOG_ENTRY_PATTERN,
    LOG_METADATA_PREFIX,
    LOG_VIEWER_ENTRY_LIMIT,
    LOG_VIEWER_MESSAGE_MAX_LENGTH,
    UNSAFE_CONTROL_CHARACTER_PATTERN,
} from './LogConstants';

const RELEASE_CHANNELS: ReadonlySet<unknown> = new Set<
    ApplicationLogMetadata['channel']
>(['stable', 'staging', 'nightly']);
const LOG_LEVELS = new Map<string, ApplicationLogLevel>(
    (['error', 'warn', 'info', 'verbose', 'debug', 'silly'] as const).map(
        (level) => [level, level],
    ),
);
const METADATA_TEXT_FIELDS = [
    'sessionId',
    'createdAt',
    'applicationName',
    'version',
    'platform',
    'arch',
] as const;
const SOURCE_TEXT_FIELDS = ['id', 'scope', 'label'] as const;

/** Parses electron-log output and joins structured continuation lines. */
export function parseLogEntries(value: string): {
    /** Retained entries in file order, including continuation lines. */
    readonly entries: readonly ApplicationLogEntry[];
    /** Validated session metadata, absent for missing or rejected headers. */
    readonly metadata?: ApplicationLogMetadata;
    /** Whether a present metadata header was invalid. */
    readonly invalidMetadata: boolean;
    /** Whether the result was truncated. */
    readonly truncated: boolean;
} {
    const entries: ApplicationLogEntry[] = [];
    const lines = value.split(/\r?\n/);
    const metadataHeader = parseLogMetadataHeader(lines[0] ?? '');
    const sourceDefinitions = [
        ...(metadataHeader.metadata?.sources ??
            Object.values(APPLICATION_LOG_SOURCES)),
    ].sort((left, right) => right.scope.length - left.scope.length);
    const firstLogLine = metadataHeader.present ? 1 : 0;
    const firstRetainedLine = findFirstRetainedLine(lines, firstLogLine);
    for (let index = firstRetainedLine; index < lines.length; index += 1) {
        const line = lines[index];
        const match = LOG_ENTRY_PATTERN.exec(line);
        if (match) {
            const resolvedSource = resolveLogSource(
                match[3]?.trim() || 'application',
                sourceDefinitions,
            );
            entries.push({
                id: `${String(index + 1)}:${match[1]}`,
                timestamp: match[1],
                level: normalizeLogLevel(match[2]),
                source: resolvedSource.source,
                location: resolvedSource.location,
                message: match[4].slice(0, LOG_VIEWER_MESSAGE_MAX_LENGTH),
            });
            continue;
        }
        if (!line && index === lines.length - 1) continue;
        const previous = entries.at(-1);
        if (previous) {
            const continuation = `\n${line}`;
            const availableLength = Math.max(
                0,
                LOG_VIEWER_MESSAGE_MAX_LENGTH - previous.message.length,
            );
            if (availableLength === 0) continue;
            entries[entries.length - 1] = {
                ...previous,
                message: `${previous.message}${continuation.slice(0, availableLength)}`,
            };
        } else if (line) {
            entries.push({
                id: `${String(index + 1)}:unstructured`,
                level: 'unknown',
                source: 'application',
                location: 'Application',
                message: line.slice(0, LOG_VIEWER_MESSAGE_MAX_LENGTH),
            });
        }
    }
    return {
        entries,
        metadata: metadataHeader.metadata,
        invalidMetadata: metadataHeader.present && !metadataHeader.metadata,
        truncated: firstRetainedLine > firstLogLine,
    };
}

function findFirstRetainedLine(
    lines: readonly string[],
    firstLogLine: number,
): number {
    let remaining = LOG_VIEWER_ENTRY_LIMIT;
    let boundary = firstLogLine;
    for (let index = lines.length - 1; index >= firstLogLine; index -= 1) {
        if (!LOG_ENTRY_PATTERN.test(lines[index])) continue;
        // Truncate only when an older entry exists, preserving unstructured prefixes otherwise.
        if (remaining === 0) return boundary;
        boundary = index;
        remaining -= 1;
    }
    return firstLogLine;
}

function parseLogMetadataHeader(value: string): {
    /** Whether a metadata marker was present. */
    readonly present: boolean;
    /** Validated session metadata, absent for missing or rejected headers. */
    readonly metadata?: ApplicationLogMetadata;
} {
    if (!value.startsWith(LOG_METADATA_PREFIX)) {
        return {
            present: false,
        };
    }
    try {
        const parsed: unknown = JSON.parse(
            value.slice(LOG_METADATA_PREFIX.length),
        );
        if (!isRecord(parsed) || !isLogMetadataFields(parsed)) {
            return {
                present: true,
            };
        }
        const sources = parsed.sources.filter(isLogSourceDefinition);
        if (sources.length !== parsed.sources.length) {
            return {
                present: true,
            };
        }
        return {
            present: true,
            metadata: {
                schemaVersion: 1,
                sessionId: parsed.sessionId,
                applicationName: parsed.applicationName,
                version: parsed.version,
                channel: parsed.channel,
                platform: parsed.platform,
                arch: parsed.arch,
                siteApiVersion: parsed.siteApiVersion,
                createdAt: parsed.createdAt,
                deviceId: parsed.deviceId,
                runtime: {
                    electron: parsed.runtime.electron,
                    chrome: parsed.runtime.chrome,
                    node: parsed.runtime.node,
                    v8: parsed.runtime.v8,
                },
                sources,
            },
        };
    } catch {
        return {
            present: true,
        };
    }
}

function resolveLogSource(
    scope: string,
    definitions: readonly ApplicationLogSourceDefinition[],
): {
    /** Registered source ID or sanitized unregistered scope. */
    readonly source: string;
    /** Human-readable source and optional call location. */
    readonly location: string;
} {
    const definition = definitions.find(
        (candidate) =>
            scope === candidate.scope ||
            scope.startsWith(`${candidate.scope}/`) ||
            scope.startsWith(`${candidate.scope}:`),
    );
    if (!definition) {
        const fallback = normalizeVisibleLogText(scope, 160) || 'Unregistered';
        return {
            source: fallback,
            location: fallback,
        };
    }
    const suffix = scope.slice(definition.scope.length).replace(/^[:/]+/, '');
    return {
        source: definition.id,
        location: suffix
            ? `${definition.label}.${normalizeVisibleLogText(suffix, 120)}`
            : definition.label,
    };
}

/** Decodes and sanitizes one bounded imported log buffer. */
export function sanitizeImportedLogBuffer(buffer: Buffer): string {
    if (buffer.byteLength > IMPORTED_LOG_MAX_SIZE_BYTES) {
        throw new LogImportError('too-large');
    }
    let decoded: string;
    try {
        decoded = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    } catch {
        throw new LogImportError('invalid-encoding');
    }
    let lineCount = 1;
    for (let index = 0; index < decoded.length; index += 1) {
        if (decoded.charCodeAt(index) !== 10) continue;
        lineCount += 1;
        if (lineCount > IMPORTED_LOG_MAX_LINE_COUNT) {
            throw new LogImportError('too-large');
        }
    }
    return decoded
        .replace(/^\uFEFF/, '')
        .replace(ANSI_ESCAPE_PATTERN, '')
        .replace(UNSAFE_CONTROL_CHARACTER_PATTERN, '')
        .split(/\r?\n/)
        .map((line) => line.slice(0, IMPORTED_LOG_MAX_LINE_LENGTH))
        .join('\n');
}

/** Normalizes an optional source location into a bounded scope segment. */
export function normalizeLogLocation(value: string | undefined): string {
    return value
        ? value
              .trim()
              .replace(/[^a-zA-Z0-9._:-]+/g, '-')
              .slice(0, 120)
        : '';
}

function normalizeVisibleLogText(value: string, maxLength: number): string {
    return value
        .replace(UNSAFE_CONTROL_CHARACTER_PATTERN, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLength);
}

function isReleaseChannel(
    value: unknown,
): value is ApplicationLogMetadata['channel'] {
    return RELEASE_CHANNELS.has(value);
}

function isLogSourceDefinition(
    value: unknown,
): value is ApplicationLogSourceDefinition {
    if (!isRecord(value)) return false;
    return SOURCE_TEXT_FIELDS.every((field) => {
        const text = value[field];
        return isBoundedString(text, 512) && text.length > 0;
    });
}

/** Represents a deliberate external log import rejection. */
export class LogImportError extends Error {
    /** Creates an instance of LogImportError. */
    constructor(
        /** Stable rejection reason reported to the import UI. */
        readonly reason: ApplicationLogImportFailureReason,
    ) {
        super(reason);
    }
}

function normalizeLogLevel(value: string): ApplicationLogLevel {
    const normalized = value.trim().toLowerCase();
    return LOG_LEVELS.get(normalized) ?? 'unknown';
}

/** Requires one parsed imported log to use the bounded log schema. */
export function requireImportedLog(
    contents: string,
): ReturnType<typeof parseLogEntries> {
    const parsed = parseLogEntries(contents);
    if (parsed.invalidMetadata || parsed.entries.length === 0) {
        throw new LogImportError('invalid-format');
    }
    return parsed;
}

/** Requires one import batch to remain within its aggregate disk limits. */
export function requireImportCapacity(
    importedCount: number,
    importedByteCount: number,
    incomingLogs: readonly string[],
): number {
    const incomingByteCount = incomingLogs.reduce(
        (total, contents) => total + Buffer.byteLength(contents, 'utf8'),
        0,
    );
    if (
        importedCount + incomingLogs.length > IMPORTED_LOG_OUTPUT_MAX_COUNT ||
        importedByteCount + incomingByteCount > IMPORTED_LOG_TOTAL_SIZE_BYTES
    ) {
        throw new LogImportError('too-large');
    }
    return incomingByteCount;
}

/** Maps archive and raw-log validation failures to a public reason. */
export function resolveImportFailureReason(
    reason: unknown,
): ApplicationLogImportFailureReason {
    if (reason instanceof LogImportError) return reason.reason;
    if (reason instanceof KawaiLogArchiveError) return reason.code;
    return 'copy-failed';
}

/** Normalizes a user-assigned external group alias. */
export function normalizeGroupAlias(value: string): string {
    return value
        .normalize('NFKC')
        .replace(/[\u0000-\u001f\u007f]/g, '')
        .trim()
        .slice(0, 120);
}

/** Creates a portable archive file stem from a visible alias. */
export function createPortableArchiveStem(alias: string): string {
    return (
        alias
            .normalize('NFKC')
            .replace(/[^\p{L}\p{N}._-]+/gu, '-')
            .replace(/^[.-]+|[.-]+$/g, '')
            .slice(0, 80) || 'kawaikara-logs'
    );
}

export { isRecord } from '../../../Common/Validation';

function isLogMetadataFields(value: Record<string, unknown>): value is Record<
    string,
    unknown
> &
    Omit<ApplicationLogMetadata, 'sources'> & {
        /** Source entries validated separately after the metadata envelope. */
        sources: unknown[];
    } {
    if (value.schemaVersion !== 1) return false;
    if (
        !METADATA_TEXT_FIELDS.every((field) =>
            isBoundedString(value[field], 512),
        )
    ) {
        return false;
    }
    if (value.deviceId !== undefined && !isBoundedString(value.deviceId, 512)) {
        return false;
    }
    if (!isReleaseChannel(value.channel)) return false;
    if (!isFiniteNumber(value.siteApiVersion)) return false;
    if (!isLogRuntime(value.runtime, 512)) return false;
    return Array.isArray(value.sources) && value.sources.length <= 100;
}
