import type { ProviderViewRegistration } from '@kawaikara/site-api';
import type { VideoLibraryManager } from './VideoLibraryManager';
import type { PreferenceState } from '../Shared/Environment';
import type {
    VideoOpenRequest,
    VideoPlaybackCapabilities,
} from '../Shared/Contracts';

/** Narrow capabilities injected by the host; no Electron objects or manager instances are part of the contract. */
export interface VideoViewServicesOptions {
    /** Playback and visibility operations scoped to this Provider. */
    readonly viewerRuntime: {
        /** Application panel visibility. */ readonly viewer: {
            /** Dismisses the application menu before playback. */ hideOverlay(): void;
        };
        /** Host-owned player surface operations. */ readonly video: {
            /** Delivers the queued source to an existing player. */ presentQueuedVideoOpenRequest(): boolean;
            /** Validates and queues the first supported dropped file. */ queueDroppedVideoFiles(
                paths: readonly string[],
            ): Promise<boolean>;
            /** Returns the currently selected source. */ getCurrentVideoOpenRequest(): VideoOpenRequest | null;
            /** Asks the host to show a native file picker. */ selectLocalVideo(): Promise<VideoOpenRequest | null>;
            /** Returns the approved decoder capabilities for this view. */ getVideoPlaybackCapabilities(): VideoPlaybackCapabilities;
            /** Requests recovery of this view after decoder failure. */ recoverVideoPlaybackRenderer(
                viewId: number,
            ): Promise<boolean>;
            /** Activates a validated source for the matching view. */ activateVideoOpenRequest(
                viewId: number,
                request: ReturnType<VideoLibraryManager['createLocalRequest']>,
            ): boolean;
            /** Reports bounded video dimensions and readiness. */ setInternalVideoPresentation(
                viewId: number,
                state: unknown,
            ): boolean;
            /** Ends the host initialization watchdog for this view. */ notifyVideoPlaybackRendererReady(
                viewId: number,
            ): void;
            /** Queues a library folder or playable source. */ queueVideoOpenRequest(
                request: VideoOpenRequest,
            ): void;
        };
    };
    /** Activation functions, not a ProviderManager reference. */
    readonly sites: {
        /** Checks whether this Provider is active. */ isCurrentSite(
            id: string,
        ): boolean;
        /** Activates this Provider. */ load(id: string): Promise<void>;
    };
    /** Provider-owned library implementation. */ readonly videoLibrary: VideoLibraryManager;
    /** Minimal persistence facade. */ readonly preferences: {
        /** Reads only player-owned preferences. */ get(): PreferenceState;
        /** Persists only the player volume. */ update(patch: {
            /** Player volume in percent. */ readonly videoVolume: number;
        }): Promise<PreferenceState>;
    };
}
/** Validates a bounded file path before filesystem access. */
function requirePathString(value: unknown): string {
    if (
        typeof value !== 'string' ||
        !value.trim() ||
        value.length > 4096 ||
        value.includes('\0')
    )
        throw new TypeError('Invalid path.');
    return value;
}
/** Bounds search text before a recursive library search. */
function requireSearchQuery(value: unknown): string {
    if (typeof value !== 'string' || value.length > 256)
        throw new TypeError('Invalid search query.');
    return value;
}

/**
 * Supplies Video domain operations without registering or importing Electron IPC.
 * The host broker checks caller ownership and the declared audience before invoking them.
 * @param options - Host capabilities bound during application composition.
 * @returns Operations for the built-in Video document and its application library panel.
 */
export function createVideoViewServices({
    viewerRuntime,
    sites,
    videoLibrary,
    preferences,
}: VideoViewServicesOptions): ProviderViewRegistration {
    const video = viewerRuntime.video;
    /** Presents a queued source without discarding an already active player. */
    const present = async (): Promise<void> => {
        viewerRuntime.viewer.hideOverlay();
        if (
            sites.isCurrentSite('kawaikara.video') &&
            video.presentQueuedVideoOpenRequest()
        )
            return;
        await sites.load('kawaikara.video');
    };
    return {
        providerId: 'kawaikara.video',
        openFiles: async (action, paths) => {
            if (
                action !== 'open-local-video' ||
                !(await video.queueDroppedVideoFiles(paths))
            )
                return false;
            await present();
            const request = video.getCurrentVideoOpenRequest();
            if (request?.kind === 'local')
                await videoLibrary.recordVideo(request);
            return true;
        },
        methods: {
            preferences: {
                run: () => {
                    const value = preferences.get();
                    return {
                        appTheme: value.appTheme,
                        appLocale: value.appLocale,
                        shortcuts: value.shortcuts,
                        videoControlsLayout: value.videoControlsLayout,
                        videoSeekSeconds: value.videoSeekSeconds,
                        videoOverlayHideSeconds: value.videoOverlayHideSeconds,
                        videoVolume: value.videoVolume,
                        providerSettings: {
                            'kawaikara.video':
                                value.providerSettings['kawaikara.video'] ?? {},
                        },
                    };
                },
            },
            selectLocalFile: {
                run: async () => {
                    const request = await video.selectLocalVideo();
                    if (request?.kind === 'local')
                        await videoLibrary.recordVideo(request);
                    return request;
                },
            },
            getPlaybackCapabilities: {
                run: () => video.getVideoPlaybackCapabilities(),
            },
            getOpenRequest: { run: () => video.getCurrentVideoOpenRequest() },
            recoverPlaybackRenderer: {
                run: ({ viewId }) => video.recoverVideoPlaybackRenderer(viewId),
            },
            activateLocalFile: {
                run: async ({ viewId }, value) => {
                    const result = await videoLibrary.openPath(
                        requirePathString(value),
                    );
                    if (result.kind !== 'video')
                        throw new TypeError('A local video file is required.');
                    if (!video.activateVideoOpenRequest(viewId, result.request))
                        throw new Error(
                            'The Provider view is no longer active.',
                        );
                    return result.request;
                },
            },
            presentationChanged: {
                run: ({ viewId }, state) =>
                    video.setInternalVideoPresentation(viewId, state),
            },
            playbackRendererReady: {
                run: ({ viewId }) =>
                    video.notifyVideoPlaybackRendererReady(viewId),
            },
            librarySnapshot: {
                audience: 'both',
                run: () => videoLibrary.getSnapshot(),
            },
            listDirectory: {
                audience: 'both',
                run: (_caller, value) =>
                    videoLibrary.listDirectory(requirePathString(value)),
            },
            openPath: {
                audience: 'both',
                run: (_caller, value) =>
                    videoLibrary.openPath(requirePathString(value)),
            },
            searchDirectory: {
                audience: 'both',
                run: (_caller, directory, query) =>
                    videoLibrary.searchDirectory(
                        requirePathString(directory),
                        requireSearchQuery(query),
                    ),
            },
            pinFolder: {
                audience: 'both',
                run: (_caller, value, pinned) => {
                    if (typeof pinned !== 'boolean')
                        throw new TypeError('Pinned state must be a boolean.');
                    return videoLibrary.setFolderPinned(
                        requirePathString(value),
                        pinned,
                    );
                },
            },
            removeFolder: {
                audience: 'both',
                run: (_caller, value) =>
                    videoLibrary.removeFolder(requirePathString(value)),
            },
            openLibraryItem: {
                audience: 'both',
                run: async (_caller, value) => {
                    const result = await videoLibrary.openPath(
                        requirePathString(value),
                    );
                    video.queueVideoOpenRequest(
                        result.kind === 'directory'
                            ? videoLibrary.createFolderRequest(
                                  result.listing.directory,
                              )
                            : result.request,
                    );
                    await present();
                },
            },
            thumbnail: {
                audience: 'both',
                run: (_caller, value) =>
                    videoLibrary.getThumbnail(requirePathString(value)),
            },
            setVolumePreference: {
                run: async (_caller, value) => {
                    if (typeof value !== 'number' || !Number.isFinite(value))
                        throw new TypeError('Invalid volume.');
                    return (await preferences.update({ videoVolume: value }))
                        .videoVolume;
                },
            },
        },
    };
}
