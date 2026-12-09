import path from 'node:path';
import { stat } from 'node:fs/promises';
/** Compares paths using native filesystem casing rules. */
export function normalizeFilePathKey(value: string): string {
    const normalized = path.normalize(value);
    return process.platform === 'win32' ? normalized.toLowerCase() : normalized;
}
/** Formats a root label for the local browser. */
export function getFileSystemRootLabel(root: string): string {
    return process.platform === 'win32' ? root.replace(/[\\/]$/, '') : root;
}
/** Enumerates accessible drives on Windows and the filesystem root on Unix. */
export async function listFileSystemRoots(): Promise<string[]> {
    if (process.platform !== 'win32') return ['/'];
    const roots = await Promise.all(
        Array.from({ length: 26 }, async (_, index) => {
            const candidate = String.fromCharCode(65 + index) + ':\\';
            try {
                return (await stat(candidate)).isDirectory()
                    ? candidate
                    : undefined;
            } catch {
                return undefined;
            }
        }),
    );
    return roots.filter((root): root is string => root !== undefined);
}
