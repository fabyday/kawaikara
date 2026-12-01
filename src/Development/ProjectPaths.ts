import path from 'node:path';

/** Tests a native relative path for a parent traversal or an unrelated absolute volume. */
export function escapesProject(relativePath: string): boolean {
    return (
        relativePath === '..' ||
        relativePath.startsWith(`..${path.sep}`) ||
        path.isAbsolute(relativePath)
    );
}

/** Requires a distinct descendant for build output; project-root output would overwrite sources. */
export function requireProjectOutputPath(
    projectPath: string,
    outputPath: string,
): void {
    const relativePath = path.relative(projectPath, outputPath);
    if (!relativePath || escapesProject(relativePath)) {
        throw new Error(
            'Development output must stay inside the Bundle project.',
        );
    }
}
