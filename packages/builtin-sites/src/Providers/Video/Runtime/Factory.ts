import path from 'node:path';
import type {
    ProviderRuntime,
    ProviderRuntimeContext,
} from '@kawaikara/site-api';
import { createVideoServices } from './Services';
import { VideoLibraryManager } from './VideoLibraryManager';
import { migrateVideoSettings } from '../Shared/Settings';
import type { PreferenceState, AppLocale } from '../Shared/Environment';

/**
 * Composes Video services through Site API without application managers or source imports.
 * @param context - Capabilities scoped to this installed Provider registration.
 * @returns Library operations and the Provider's declared playback backend.
 */
export async function createVideoRuntime(
    context: ProviderRuntimeContext,
): Promise<ProviderRuntime> {
    const legacy = context.storage.readLegacyPreferences([
        'videoControlsLayout',
        'videoSeekSeconds',
        'videoOverlayHideSeconds',
        'videoVolume',
    ]);
    const stored = context.settings.get();
    const volume =
        typeof legacy.videoVolume === 'number' &&
        Number.isFinite(legacy.videoVolume)
            ? Math.max(0, Math.min(100, legacy.videoVolume))
            : 100;
    const migrated = {
        ...migrateVideoSettings(legacy, stored),
        volume: stored.volume ?? volume,
    };
    if (JSON.stringify(migrated) !== JSON.stringify(stored))
        await context.settings.update(migrated);
    await context.storage.importLegacyFile('video-library.json');

    /** Converts generic settings into Video's private renderer contract. */
    const read = (): PreferenceState => {
        const app = context.application.get();
        const settings = migrateVideoSettings({}, context.settings.get());
        const volume = context.settings.get().volume;
        return {
            appTheme: app.theme,
            appLocale: app.locale as AppLocale,
            shortcuts: app.shortcuts,
            videoControlsLayout:
                settings.controlsLayout === 'overlay' ? 'overlay' : 'inline',
            videoSeekSeconds: Number(settings.seekSeconds),
            videoOverlayHideSeconds: Number(settings.overlayHideSeconds),
            videoVolume:
                typeof volume === 'number' && Number.isFinite(volume)
                    ? Math.max(0, Math.min(100, volume))
                    : 100,
            providerSettings: { [context.providerId]: settings },
        };
    };
    const library = new VideoLibraryManager(
        path.join(context.storage.directory, 'video-library.json'),
        context.files
            .standardDirectories()
            .map((item) => ({ name: '', nameKey: item.kind, path: item.path })),
        () => read().appLocale,
        {
            systemLocale: () => context.application.systemLocale(),
            thumbnail: (...args) => context.files.thumbnail(...args),
        },
    );
    await library.load();
    return createVideoServices({
        surface: context.localView,
        hideMenu: () => context.application.hideMenu(),
        sites: {
            isCurrentSite: (id) =>
                id === context.providerId && context.isActive(),
            load: async (id) => {
                if (id !== context.providerId)
                    throw new Error(
                        'Foreign Provider activation is not allowed.',
                    );
                await context.activate();
            },
        },
        preferences: {
            get: read,
            update: async (patch) => {
                await context.settings.update({
                    volume: Math.max(0, Math.min(100, patch.videoVolume)),
                });
                return read();
            },
        },
        videoLibrary: library,
        systemLocale: () => context.application.systemLocale(),
    });
}
