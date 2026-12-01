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

/** Narrows non-null objects without rejecting arrays or requiring a plain prototype. */
export function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

/** Checks finite, strictly positive measurements without accepting numeric strings. */
export function isPositiveFiniteNumber(value: unknown): value is number {
    return isFiniteNumber(value) && value > 0;
}

/** Checks inclusive integer bounds without coercing external values. */
export function isIntegerInRange(
    value: unknown,
    minimum: number,
    maximum: number,
): value is number {
    if (typeof value !== 'number') return false;
    return Number.isInteger(value) && value >= minimum && value <= maximum;
}

/** Checks array cardinality without inspecting or copying its elements. */
export function isBoundedArray(
    value: unknown,
    maximumItems: number,
    minimumItems = 0,
): value is readonly unknown[] {
    return (
        Array.isArray(value) &&
        value.length >= minimumItems &&
        value.length <= maximumItems
    );
}

/** Accepts arrays of strings, including empty arrays and empty strings. */
export function isStringArray(value: unknown): value is string[] {
    return (
        Array.isArray(value) && value.every((item) => typeof item === 'string')
    );
}
