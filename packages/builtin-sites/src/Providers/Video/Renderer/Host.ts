import { getVideoMessages } from '../Shared/Messages';
import type { VideoClient } from '../Shared/Contracts';
import { subscribeDirectoryNavigation } from './VideoDirectoryNavigation';

/** Calls a named operation on this document's Provider without choosing transport or owner. */
const request = <T>(method: string, ...args: unknown[]): Promise<T> =>
    window.kawaikaraProvider.request<T>(method, ...args);

/** Subscribes to typed player events; the host never exposes Electron event objects. */
const on = <Args extends unknown[]>(
    name: string,
    handler: (...args: Args) => void,
): (() => void) =>
    window.kawaikaraProvider.on(name, (...args) => handler(...(args as Args)));

/** Player-facing facade composed exclusively from Kawaikara's public local-view client. */
export const videoHost: VideoClient = {
    application: {
        getMessages: async (locale) =>
            getVideoMessages(
                locale && locale !== 'system'
                    ? locale
                    : await request<string>('host.locale'),
            ),
        isFullScreen: () => request('host.isFullScreen'),
        exitFullScreen: () => request('host.exitFullScreen'),
        togglePictureInPicture: () => request('host.togglePictureInPicture'),
        recoverPlaybackRenderer: () => request('recoverPlaybackRenderer'),
        notifyPlaybackRendererReady: () => {
            void request('playbackRendererReady').catch(console.error);
        },
        onFullScreenChanged: (handler) => on('fullScreenChanged', handler),
        onPictureInPictureChanged: (handler) =>
            on('pictureInPictureChanged', handler),
        onPictureInPicturePointerChanged: (handler) =>
            on('pictureInPicturePointerChanged', handler),
        onVisibilityChanged: (handler) => on('visibilityChanged', handler),
        onPlaybackToggleRequested: (handler) =>
            on('playbackToggleRequested', handler),
        onDirectoryNavigationRequested: (handler) =>
            subscribeDirectoryNavigation(
                handler,
                window.kawaikaraProvider.platform,
                (callback) =>
                    on('navigationRequested', (direction: unknown) => {
                        if (direction === 'back' || direction === 'forward')
                            callback(direction);
                    }),
            ),
    },
    source: {
        selectLocalFile: () => request('selectLocalFile'),
        getPlaybackCapabilities: () => request('getPlaybackCapabilities'),
        getOpenRequest: () => request('getOpenRequest'),
        activateLocalFile: (path) => request('activateLocalFile', path),
        onOpenRequest: (handler) => on('openRequestChanged', handler),
    },
    preferences: {
        get: () => request('preferences'),
        setVideoVolume: (value) => request('setVolumePreference', value),
    },
    presentation: {
        update: (state) => {
            void request('presentationChanged', state).catch(console.error);
        },
    },
    videoLibrary: {
        getSnapshot: () => request('librarySnapshot'),
        listDirectory: (path) => request('listDirectory', path),
        openPath: (path) => request('openPath', path),
        searchDirectory: (directory, query) =>
            request('searchDirectory', directory, query),
        setFolderPinned: (directory, pinned) =>
            request('pinFolder', directory, pinned),
        removeFolder: (path) => request('removeFolder', path),
        openItem: (path) => request('openLibraryItem', path),
        getThumbnail: (path) => request('thumbnail', path),
    },
};
