const SCRIPT_SYNTAX_PATTERN =
    /(?:\bfunction\b|\bvar\b|\bconst\b|\blet\b|=>|;|\}\))/g;

/** Identifies dense source lines without interpreting strings inside code as errors. */
function isEmbeddedSource(line: string): boolean {
    if (line.length < 2000) return false;
    const statements = line.match(SCRIPT_SYNTAX_PATTERN);
    return (statements?.length ?? 0) >= 20;
}

/** Bounds individual source lines while preserving surrounding error messages and stack frames.
 * Plain diagnostic text is retained. Source excerpts are explicitly labelled, never
 * promoted to runtime errors; no raw source sidecar is written by default.
 */
export function summarizeLogText(value: string): string {
    return value
        .split('\n')
        .map((line) => {
            if (!isEmbeddedSource(line)) return line;
            return `${line.slice(0, 240)} [source excerpt: ${line.length - 480} characters omitted] ${line.slice(-240)}`;
        })
        .join('\n');
}
