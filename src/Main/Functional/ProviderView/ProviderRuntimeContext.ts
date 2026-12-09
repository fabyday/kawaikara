import { app, nativeImage } from 'electron';
import path from 'node:path';
import { constants } from 'node:fs';
import { copyFile, mkdir, realpath } from 'node:fs/promises';
import type { ProviderRuntimeContext } from '@kawaikara/site-api';
import type { ProviderRuntimeSource } from './ProviderRuntimes';
import type { ProviderManager } from '../../Manager/ProviderManager';
import type { PreferenceManager } from '../../Manager/PreferenceManager';
import type { ViewerRuntime } from '../Viewer/ViewerRuntime';
import { createProviderLocalViewHost } from './LocalViewHost';

/** Host facilities used to produce revocable Site API runtime capabilities. */
export interface ProviderRuntimeHosts {
    /** Shared root used only to resolve scoped storage and legacy migration. */ readonly dataDirectory: string;
    /** Preference authority; never passed to Provider code. */ readonly preferences: PreferenceManager;
    /** Installed Provider authority. */ readonly sites: ProviderManager;
    /** Window/document owners. */ readonly viewer: ViewerRuntime;
}

/**
 * Creates the generic runtime context for one installed Provider.
 * @param source - Host-validated identity and permission ceiling.
 * @param hosts - Application services hidden behind narrow Site API facades.
 * @param assertLive - Rejects use after removal/replacement, including pending initialization.
 * @param assertReady - Prevents a factory from recursively activating its own viewer.
 * @returns Revocable owner-scoped settings, files, storage and local-view capabilities.
 */
export async function createProviderRuntimeContext(
    source: ProviderRuntimeSource,
    hosts: ProviderRuntimeHosts,
    assertLive: () => void,
    assertReady: () => void,
): Promise<ProviderRuntimeContext> {
    const id = source.providerId;
    /** Checks grants at call time so retained functions cannot outlive their owner. */
    const requirePermission = (permission: string) => {
        assertLive();
        if (!source.permissions.some((grant) => grant === permission))
            throw new Error(
                'Provider runtime permission is not granted: ' + permission,
            );
    };
    const directory = path.join(hosts.dataDirectory, 'Providers', id);
    if (source.permissions.includes('node-modules'))
        await mkdir(directory, { recursive: true });
    assertLive();
    const local = createProviderLocalViewHost(id, hosts.viewer);
    /** Wraps the public surface methods without granting direct window access. */
    const localView = Object.fromEntries(
        Object.entries(local).map(([key, fn]) => [
            key,
            (...args: unknown[]) => {
                requirePermission('internal-view');
                return Reflect.apply(fn, local, args);
            },
        ]),
    ) as unknown as ProviderRuntimeContext['localView'];
    return {
        providerId: id,
        application: {
            get: () => {
                assertLive();
                const value = hosts.preferences.get();
                return {
                    locale: value.appLocale,
                    theme: value.appTheme,
                    shortcuts: { ...value.shortcuts },
                };
            },
            systemLocale: () => {
                assertLive();
                return app.getLocale();
            },
            hideMenu: () => {
                assertLive();
                hosts.viewer.viewer.hideOverlay();
            },
        },
        settings: {
            get: () => {
                assertLive();
                return hosts.preferences.get().providerSettings[id] ?? {};
            },
            update: async (patch) => {
                assertLive();
                const current = hosts.preferences.get().providerSettings;
                await hosts.preferences.update({
                    providerSettings: {
                        ...current,
                        [id]: { ...current[id], ...patch },
                    },
                });
                assertLive();
            },
        },
        storage: {
            get directory() {
                requirePermission('node-modules');
                return directory;
            },
            readLegacyPreferences: (keys) => {
                requirePermission('node-modules');
                return hosts.preferences.readLegacyValues(keys);
            },
            importLegacyFile: async (filename) => {
                requirePermission('node-modules');
                if (
                    !filename ||
                    filename !== path.basename(filename) ||
                    /[\\/:?*\u0000]/.test(filename) ||
                    filename === '.' ||
                    filename === '..'
                )
                    throw new TypeError('A legacy filename is required.');
                try {
                    const root = await realpath(hosts.dataDirectory);
                    const sourceFile = await realpath(
                        path.join(root, filename),
                    );
                    if (path.dirname(sourceFile) !== root)
                        throw new Error('Legacy file escapes its data root.');
                    assertLive();
                    await copyFile(
                        sourceFile,
                        path.join(directory, filename),
                        constants.COPYFILE_EXCL,
                    );
                    assertLive();
                } catch (error) {
                    const code = (error as NodeJS.ErrnoException).code;
                    if (code !== 'ENOENT' && code !== 'EEXIST') throw error;
                }
            },
        },
        files: {
            standardDirectories: () => {
                requirePermission('node-modules');
                return (
                    [
                        'home',
                        'desktop',
                        'downloads',
                        'videos',
                        'documents',
                    ] as const
                ).map((kind) => ({ kind, path: app.getPath(kind) }));
            },
            thumbnail: async (filename, width, height) => {
                requirePermission('node-modules');
                if (
                    !path.isAbsolute(filename) ||
                    filename.includes('\0') ||
                    !Number.isInteger(width) ||
                    !Number.isInteger(height) ||
                    width < 1 ||
                    height < 1 ||
                    width > 2048 ||
                    height > 2048
                )
                    throw new TypeError('Invalid thumbnail request.');
                const image = await nativeImage.createThumbnailFromPath(
                    filename,
                    { width, height },
                );
                assertLive();
                return image.isEmpty() ? undefined : image.toDataURL();
            },
        },
        localView,
        isActive: () => {
            assertLive();
            return hosts.sites.isCurrentSite(id);
        },
        activate: async () => {
            assertReady();
            await hosts.sites.load(id);
            assertLive();
        },
    };
}
