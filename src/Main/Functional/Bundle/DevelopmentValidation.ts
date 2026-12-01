import { isIntegerInRange, isNonBlankString } from '../../../Common/Validation';
/** Performs the require development project ID operation. */
export function requireDevelopmentProjectId(value: unknown): string {
    if (!isNonBlankString(value, 128)) {
        throw new TypeError('Development project id must be a valid string.');
    }
    return value;
}

/** Validates the development inspector port. */
export function validateDevelopmentInspectorPort(
    value: unknown,
    fallback: number,
): number {
    if (!isIntegerInRange(value, 1_024, 65_535)) {
        return fallback;
    }
    return value;
}
