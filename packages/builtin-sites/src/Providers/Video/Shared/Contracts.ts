import type {
    AppLocale,
    RendererMessages,
    PreferenceState,
    PictureInPictureResult,
} from './Environment';
import type { DirectoryNavigationDirection } from './VideoDirectoryHistory';

/** Describes the video presentation state contract. */
export interface VideoPresentationState {
    /** Whether the ready option is enabled. */
    readonly ready: boolean;
    /** The width value. */
    readonly width: number;
    /** The height value. */
    readonly height: number;
}

/** Defines the video open request type. */
export type VideoOpenRequest =
    | {
          /** The kind value. */
          readonly kind: 'local';
          /** The display name value. */
          readonly displayName: string;
          /** The path value. */
          readonly path: string;
          /** The directory value. */
          readonly directory: string;
          /** The URL value. */
          readonly url: string;
      }
    | {
          /** The kind value. */
          readonly kind: 'folder';
          /** The display name value. */
          readonly displayName: string;
          /** The path value. */
          readonly path: string;
      };

/** Describes the video library location contract. */
export interface VideoLibraryLocation {
    /** The kind value. */
    readonly kind: 'drive' | 'system' | 'pinned';
    /** The name value. */
    readonly name: string;
    /** The path value. */
    readonly path: string;
}

/** Describes the video library folder contract. */
export interface VideoLibraryFolder {
    /** The name value. */
    readonly name: string;
    /** The path value. */
    readonly path: string;
    /** Whether the pinned option is enabled. */
    readonly pinned: boolean;
    /** The last opened at value. */
    readonly lastOpenedAt: string;
}

/** Describes the video library video contract. */
export interface VideoLibraryVideo {
    /** The name value. */
    readonly name: string;
    /** The path value. */
    readonly path: string;
    /** The directory value. */
    readonly directory: string;
    /** The last opened at value. */
    readonly lastOpenedAt: string;
}

/** Describes the video library snapshot contract. */
export interface VideoLibrarySnapshot {
    /** The last directory value. */
    readonly lastDirectory?: string;
    /** The locations value. */
    readonly locations: readonly VideoLibraryLocation[];
    /** The favorite folders value. */
    readonly favoriteFolders: readonly VideoLibraryFolder[];
    /** The recent folders value. */
    readonly recentFolders: readonly VideoLibraryFolder[];
    /** The recent videos value. */
    readonly recentVideos: readonly VideoLibraryVideo[];
}

/** Describes the video directory entry contract. */
export interface VideoDirectoryEntry {
    /** The kind value. */
    readonly kind: 'directory' | 'video';
    /** The name value. */
    readonly name: string;
    /** The path value. */
    readonly path: string;
    /** The size value. */
    readonly size?: number;
    /** The modified at value. */
    readonly modifiedAt?: string;
}

/** Describes the video directory listing contract. */
export interface VideoDirectoryListing {
    /** The directory value. */
    readonly directory: string;
    /** The display name value. */
    readonly displayName: string;
    /** The parent value. */
    readonly parent?: string;
    /** The entries value. */
    readonly entries: readonly VideoDirectoryEntry[];
}

/** Defines the video path open result type. */
export type VideoPathOpenResult =
    | {
          /** The kind value. */
          readonly kind: 'directory';
          /** The listing value. */
          readonly listing: VideoDirectoryListing;
      }
    | {
          /** The kind value. */
          readonly kind: 'video';
          /** The directory value. */
          readonly directory: string;
          /** The request value. */
          readonly request: Extract<
              VideoOpenRequest,
              {
                  /** The kind value. */
                  readonly kind: 'local';
              }
          >;
      };

/** Describes the video library API contract. */
export interface VideoLibraryApi {
    /** Returns the snapshot. */
    getSnapshot(): Promise<VideoLibrarySnapshot>;
    /** Lists the directory. */
    listDirectory(path: string): Promise<VideoDirectoryListing>;
    /** Opens the path. */
    openPath(path: string): Promise<VideoPathOpenResult>;
    /** Performs the search directory operation. */
    searchDirectory(
        path: string,
        query: string,
    ): Promise<VideoDirectoryEntry[]>;
    /** Sets the folder pinned. */
    setFolderPinned(
        path: string,
        pinned: boolean,
    ): Promise<VideoLibrarySnapshot>;
    /** Removes the folder. */
    removeFolder(path: string): Promise<VideoLibrarySnapshot>;
    /** Opens the item. */
    openItem(path: string): Promise<void>;
    /** Returns the thumbnail. */
    getThumbnail(path: string): Promise<string | undefined>;
}

/** Describes the video playback capabilities contract. */
export interface VideoPlaybackCapabilities {
    /** The platform value. */
    readonly platform: NodeJS.Platform;
    /** The arch value. */
    readonly arch: string;
    /** Whether the native backend available option is enabled. */
    readonly nativeBackendAvailable: boolean;
    /** False when app.disableHardwareAcceleration() selected software presentation. */
    readonly electronGpuAccelerationEnabled: boolean;
    /** True only when MPV_HWDEC explicitly disables native hardware decoding. */
    readonly hardwareAccelerationDisabled: boolean;
    /** The libmpv presentation pipeline selected for this Video window. */
    readonly nativeRenderMode: 'shared-texture' | 'software';
}

/** Describes the Kawaikara video API contract. */
export interface VideoClient {
    /** The application value. */
    application: {
        /** Returns the messages. */
        getMessages(locale?: AppLocale): Promise<RendererMessages>;
        /** Determines whether the full screen condition applies. */
        isFullScreen(): Promise<boolean>;
        /** Performs the exit full screen operation. */
        exitFullScreen(): Promise<void>;
        /** Toggles the picture in picture. */
        togglePictureInPicture(): Promise<PictureInPictureResult>;
        /** Performs the recover playback renderer operation. */
        recoverPlaybackRenderer(): Promise<boolean>;
        /** Notifies Main that the Video playback renderer is ready. */
        notifyPlaybackRendererReady(): void;
        /** Handles the full screen changed. */
        onFullScreenChanged(handler: (fullScreen: boolean) => void): () => void;
        /** Handles the picture in picture changed. */
        onPictureInPictureChanged(
            handler: (active: boolean) => void,
        ): () => void;
        /** Handles pointer presence across the native Video PiP surface. */
        onPictureInPicturePointerChanged(
            handler: (inside: boolean) => void,
        ): () => void;
        /** Handles the visibility changed. */
        onVisibilityChanged(handler: (visible: boolean) => void): () => void;
        /** Handles an app-routed playback toggle shortcut. */
        onPlaybackToggleRequested(handler: () => void): () => void;
        /** Subscribes to physical mouse/browser navigation while browsing folders. */
        onDirectoryNavigationRequested(
            handler: (direction: DirectoryNavigationDirection) => void,
        ): () => void;
    };
    /** The source value. */
    source: {
        /** Selects the local file. */
        selectLocalFile(): Promise<VideoOpenRequest | null>;
        /** Returns the playback capabilities. */
        getPlaybackCapabilities(): Promise<VideoPlaybackCapabilities>;
        /** Returns the open request. */
        getOpenRequest(): Promise<VideoOpenRequest | null>;
        /** Performs the activate local file operation. */
        activateLocalFile(path: string): Promise<
            Extract<
                VideoOpenRequest,
                {
                    /** The kind value. */
                    readonly kind: 'local';
                }
            >
        >;
        /** Handles the open request. */
        onOpenRequest(handler: (request: VideoOpenRequest) => void): () => void;
    };
    /** The preferences value. */
    preferences: {
        /** Returns the operation. */
        get(): Promise<PreferenceState>;
        /** Sets the video volume. */
        setVideoVolume(value: number): Promise<number>;
    };
    /** The presentation value. */
    presentation: {
        /** Updates the operation. */
        update(state: VideoPresentationState): void;
    };
    /** The video library value. */
    videoLibrary: VideoLibraryApi;
}
