import type {
    ProviderLocalViewHost,
    ProviderViewRegistration,
    ProviderNativeDeclaration,
} from '@kawaikara/site-api';
import type { PreferenceState } from '../Shared/Environment';
import { VideoSources } from './VideoSources';
import { VIDEO_NATIVE_RUNTIME } from './VideoPlaybackRuntime';
import {
    createVideoViewServices,
    type VideoViewServicesOptions,
} from './ViewServices';

/** Video runtime dependencies expressed entirely through capabilities and its own library. */
export interface VideoServicesOptions {
    /** Owner-scoped local document facilities. */ readonly surface: ProviderLocalViewHost;
    /** Dismisses the application menu. */ readonly hideMenu: () => void;
    /** Provider activation operations. */ readonly sites: VideoViewServicesOptions['sites'];
    /** Only player-relevant persisted values. */ readonly preferences: VideoViewServicesOptions['preferences'];
    /** Resolves inherited language for the native file picker. */ readonly systemLocale?: () => string;
    /** Video-owned library. */ readonly videoLibrary: VideoViewServicesOptions['videoLibrary'];
}
/** Installs the Video domain independently from application managers or Electron. */
export function createVideoServices({
    surface,
    hideMenu,
    sites,
    preferences,
    videoLibrary,
    systemLocale = () => 'en-US',
}: VideoServicesOptions): ProviderViewRegistration & {
    /** Provider-selected decoder implementation. */ native: ProviderNativeDeclaration;
    /** Preserves or consumes the Provider's pending source. */ onPresent(
        existing: boolean,
    ): void;
} {
    /** Projects only player preferences before crossing into Provider code. */
    const read = (): PreferenceState => {
        const value = preferences.get();
        return {
            appTheme: value.appTheme,
            appLocale: value.appLocale,
            shortcuts: { ...value.shortcuts },
            videoControlsLayout: value.videoControlsLayout,
            videoSeekSeconds: value.videoSeekSeconds,
            videoOverlayHideSeconds: value.videoOverlayHideSeconds,
            videoVolume: value.videoVolume,
            providerSettings: {
                'kawaikara.video': {
                    ...value.providerSettings['kawaikara.video'],
                },
            },
        };
    };
    const sources = new VideoSources(surface, () => {
        const locale = read().appLocale;
        return locale === 'system' ? systemLocale() : locale;
    });
    const capabilities: VideoViewServicesOptions = {
        videoLibrary,
        sites,
        preferences: {
            get: read,
            update: async (patch) => {
                await preferences.update(patch);
                return read();
            },
        },
        viewerRuntime: {
            viewer: { hideOverlay: hideMenu },
            video: {
                presentQueuedVideoOpenRequest: () =>
                    sources.presentQueuedVideoOpenRequest(),
                queueDroppedVideoFiles: (paths) =>
                    sources.queueDroppedVideoFiles(paths),
                getCurrentVideoOpenRequest: () =>
                    sources.getCurrentVideoOpenRequest(),
                selectLocalVideo: () => sources.selectLocalVideo(),
                activateVideoOpenRequest: (id, request) =>
                    sources.activateVideoOpenRequest(id, request),
                queueVideoOpenRequest: (request) =>
                    sources.queueVideoOpenRequest(request),
                getVideoPlaybackCapabilities: () =>
                    surface.capabilities() as ReturnType<
                        VideoViewServicesOptions['viewerRuntime']['video']['getVideoPlaybackCapabilities']
                    >,
                recoverVideoPlaybackRenderer: (id) => surface.recover(id),
                setInternalVideoPresentation: (id, state) =>
                    surface.present(id, state),
                notifyVideoPlaybackRendererReady: (id) => surface.ready(id),
            },
        },
    };
    return {
        ...createVideoViewServices(capabilities),
        native: VIDEO_NATIVE_RUNTIME,
        onPresent: (existing) => sources.presented(existing),
    };
}
