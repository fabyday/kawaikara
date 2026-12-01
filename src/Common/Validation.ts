/** Accepts finite numeric data without coercing strings, null, NaN or infinities. */
export function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

/** Accepts strings up to the inclusive size limit; empty and whitespace strings are allowed. */
export function isBoundedString(
    value: unknown,
    maximumLength: number,
): value is string {
    return typeof value === 'string' && value.length <= maximumLength;
}

/** Requires visible text while applying the size limit to the original, untrimmed string. */
export function isNonBlankString(
    value: unknown,
    maximumLength = Infinity,
): value is string {
    return isBoundedString(value, maximumLength) && Boolean(value.trim());
}

/** Accepts non-null objects other than arrays; does not require a plain prototype. */
export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
