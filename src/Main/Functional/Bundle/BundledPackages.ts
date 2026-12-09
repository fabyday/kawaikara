import path from 'node:path';
import { createRequire } from 'node:module';
import type { BundleDefinition } from '@kawaikara/site-api';
import {
    inspectBundle,
    loadBundleDefinition,
    readBundleManifest,
} from './BundleRuntime';

/**
 * Discovers packaged Bundles through the same manifest and module loader as installed archives.
 * @param packageNames - Build-supplied dependency names; these are packaging metadata, not source imports.
 * @returns Validated definitions with loader-owned absolute resource roots.
 */
export async function loadBundledPackages(
    packageNames: readonly string[],
): Promise<BundleDefinition[]> {
    const requireFromApp = createRequire(__filename);
    const definitions: BundleDefinition[] = [];
    for (const name of packageNames) {
        if (!/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(name))
            throw new TypeError(
                'Bundled entries must be dependency package names.',
            );
        const directory = path.dirname(requireFromApp.resolve(name));
        definitions.push(
            loadBundleDefinition(
                await inspectBundle(
                    directory,
                    await readBundleManifest(directory),
                ),
            ),
        );
    }
    return definitions;
}
