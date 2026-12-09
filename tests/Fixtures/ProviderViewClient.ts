import type { ProviderViewClient } from '../../packages/site-api/src/ProviderViewRegistration';
import type { VideoClient, VideoLibraryApi } from '../../packages/builtin-sites/src/Providers/Video/Shared/Contracts';

/** Maps existing fixture data to the shared public transport without Electron. */
export function createFixtureProviderClient(api: VideoClient): ProviderViewClient {
    const operations: Record<string, (...args: any[]) => unknown> = {
        ...(api.source ?? {}),
        'host.messages': api.application.getMessages,
        'host.locale': async () => (await api.application.getMessages()).locale,
        'host.isFullScreen': api.application.isFullScreen,
        'host.exitFullScreen': api.application.exitFullScreen,
        'host.togglePictureInPicture': api.application.togglePictureInPicture,
        preferences: api.preferences?.get,
        setVolumePreference: api.preferences?.setVideoVolume,
        presentationChanged: api.presentation?.update,
        playbackRendererReady: api.application.notifyPlaybackRendererReady,
        recoverPlaybackRenderer: api.application.recoverPlaybackRenderer,
        librarySnapshot: api.videoLibrary.getSnapshot,
        ...api.videoLibrary,
        thumbnail: api.videoLibrary.getThumbnail,
        pinFolder: api.videoLibrary.setFolderPinned,
        openLibraryItem: api.videoLibrary.openItem,
    };
    const events: Record<string, ((handler: (...args: any[]) => void) => () => void) | undefined> = {
        fullScreenChanged: api.application.onFullScreenChanged,
        pictureInPictureChanged: api.application.onPictureInPictureChanged,
        pictureInPicturePointerChanged: api.application.onPictureInPicturePointerChanged,
        visibilityChanged: api.application.onVisibilityChanged,
        playbackToggleRequested: api.application.onPlaybackToggleRequested,
        directoryNavigationRequested: api.application.onDirectoryNavigationRequested,
        openRequestChanged: api.source?.onOpenRequest,
    };
    return {
        platform: 'darwin',
        request: async <T>(method: string, ...args: unknown[]): Promise<T> => {
            if (!operations[method]) throw new Error(`Unknown fixture method: ${method}`);
            return await operations[method](...args) as T;
        },
        on: (name, listener) => events[name]?.(listener) ?? (() => {}),
    };
}

/** Application library panels use the same operation names with an explicit owner. */
export function createFixtureLibraryRequest(library: VideoLibraryApi) {
    const aliases: Record<string, keyof VideoLibraryApi> = { librarySnapshot: 'getSnapshot', thumbnail: 'getThumbnail', pinFolder: 'setFolderPinned', openLibraryItem: 'openItem' };
    return async <T>(_providerId: string, method: string, ...args: unknown[]): Promise<T> => {
        const fn = library[aliases[method] ?? method as keyof VideoLibraryApi];
        if (!fn) throw new Error(`Unknown library operation: ${method}`);
        return await Reflect.apply(fn, library, args) as T;
    };
}
