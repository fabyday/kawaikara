import { isRecord } from '../../../../Common/Validation';
import { containsLineBreak } from '../../../../Common/TextValidation';

/** Checks that a Provider has supplied a nonempty UA that fits in one header. */
export function isValidBrowserUserAgent(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        Boolean(value.trim()) &&
        value.length <= 1_000 &&
        !containsLineBreak(value)
    );
}

/** Validates literal HTTP fields and rejects duplicate names with different casing. */
export function isValidRequestHeaderOverrides(value: unknown): boolean {
    if (!isRecord(value)) return false;
    const fields = Object.entries(value);
    const names = new Set(fields.map(([name]) => name.toLowerCase()));
    return (
        fields.length > 0 &&
        names.size === fields.length &&
        fields.every(
            ([name, header]) =>
                isHttpHeaderName(name) &&
                typeof header === 'string' &&
                !containsInvalidHttpHeaderValue(header),
        )
    );
}

/** Recognizes HTTP field-name token characters. */
function isHttpHeaderName(value: string): boolean {
    return /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(value);
}

/** Detects characters outside the supported HTTP header byte range. */
function containsInvalidHttpHeaderValue(value: string): boolean {
    return /[^\t\x20-\x7e\x80-\xff]/.test(value);
}
