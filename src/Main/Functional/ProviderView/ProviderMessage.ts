import { Buffer } from 'node:buffer';

/**
 * Rejects executable, cyclic or oversized data before it crosses a Provider boundary.
 * @param value - Structured message arguments or operation result.
 * @param maximumBytes - Approximate UTF-8 JSON size cap chosen by the host.
 * @throws When the payload is not bounded, JSON-compatible application data.
 */
export function validateProviderMessage(
    value: unknown,
    maximumBytes = 1_048_576,
): void {
    let nodes = 0;
    const visited = new Set<object>();
    /** Visits at most a bounded number of scalar/object nodes. */
    const visit = (item: unknown, depth: number): void => {
        if (++nodes > 100_000 || depth > 32)
            throw new TypeError('Provider message is too complex.');
        if (
            item == null ||
            typeof item === 'string' ||
            typeof item === 'boolean'
        )
            return;
        if (typeof item === 'number' && Number.isFinite(item)) return;
        if (
            typeof item !== 'object' ||
            (!Array.isArray(item) &&
                Object.prototype.toString.call(item) !== '[object Object]') ||
            visited.has(item)
        )
            throw new TypeError(
                'Provider messages must contain serializable data.',
            );
        visited.add(item);
        for (const child of Object.values(item)) visit(child, depth + 1);
        visited.delete(item);
    };
    visit(value, 0);
    if (Buffer.byteLength(JSON.stringify(value) ?? '', 'utf8') > maximumBytes)
        throw new TypeError('Provider message is too large.');
}
