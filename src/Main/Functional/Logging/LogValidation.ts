import { isBoundedString, isRecord } from '../../../Common/Validation';
import type { ApplicationLogMetadata } from '../../../Common/IPC';

/** Validates all runtime version labels using the importing format's string limit. */
export function isLogRuntime(
    value: unknown,
    maximumLength: number,
): value is ApplicationLogMetadata['runtime'] {
    if (!isRecord(value)) return false;
    return (
        isBoundedString(value.electron, maximumLength) &&
        isBoundedString(value.chrome, maximumLength) &&
        isBoundedString(value.node, maximumLength) &&
        isBoundedString(value.v8, maximumLength)
    );
}

/** Recognizes persisted external log-group identities. */
export function isExternalLogGroupId(value: string): boolean {
    return /^LOGSET-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(value);
}

/** Recognizes one direct .log file inside an archive's logs directory. */
export function isArchiveLogPath(value: string): boolean {
    return /^logs\/[^/]+\.log$/i.test(value);
}

/** Recognizes persisted log installation identities. */
export function isLogDeviceId(value: string): boolean {
    return /^KAWA-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(value);
}
