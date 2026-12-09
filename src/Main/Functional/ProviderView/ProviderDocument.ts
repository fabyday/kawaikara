import path from 'node:path';
import { realpath, stat } from 'node:fs/promises';

/**
 * Resolves a local HTML entry without permitting traversal, URL schemes or symlink escapes.
 * @param root - Host-resolved directory of the installed Provider entry module.
 * @param relativeUrl - Provider-declared relative HTML filename.
 * @returns Canonical HTML path contained within the Provider directory.
 */
export async function resolveProviderDocument(
    root: string | undefined,
    relativeUrl: string,
): Promise<string> {
    if (
        !root ||
        !relativeUrl ||
        relativeUrl.length > 2048 ||
        path.isAbsolute(relativeUrl) ||
        /[\\\u0000?#:]/.test(relativeUrl) ||
        !/\.html?$/i.test(relativeUrl)
    )
        throw new Error('A Provider-relative HTML document is required.');
    const base = await realpath(root);
    const document = await realpath(path.resolve(base, relativeUrl));
    const relative = path.relative(base, document);
    if (
        !relative ||
        relative.startsWith('..' + path.sep) ||
        relative === '..' ||
        path.isAbsolute(relative) ||
        !(await stat(document)).isFile()
    )
        throw new Error(
            'The document must remain inside its Provider directory.',
        );
    return document;
}
