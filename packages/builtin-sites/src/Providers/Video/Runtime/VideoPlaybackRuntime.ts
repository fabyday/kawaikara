import type {
    ProviderNativeContext,
    ProviderNativeRuntime,
    ProviderNativeDeclaration,
} from '@kawaikara/site-api';
import type { MpvMain } from 'electron-mpv-video';
import { existsSync } from 'node:fs';
import type { VideoPlaybackCapabilities } from '../Shared/Contracts';
import { hasNativeVideoBackend } from './Platforms';

/** Provider-owned module declaration; the host grants attachment and resolves its preload. */
export const VIDEO_NATIVE_RUNTIME: ProviderNativeDeclaration = {
    modules: ['electron-mpv-video'],
    preload: { module: 'electron-mpv-video/preload', export: 'exposeMpvApi' },
    create: (context) => new VideoPlaybackRuntime(context),
};

/** Bound on native decoder initialization before falling back to software rendering. */
const VIDEO_RENDERER_INITIALIZATION_TIMEOUT_MS = 5_000;

/** Owns native playback attachment and renderer recovery, not window presentation. */
export class VideoPlaybackRuntime implements ProviderNativeRuntime {
    /** Scoped release functions, never Electron surface references. */
    private readonly attachments = new Map<number, () => Promise<void>>();
    /** Vendor implementation belongs to this Provider's declared native module. */
    private readonly mpv: MpvMain;
    /** Resolved dependency asset; no package layout is known by Kawaikara. */
    private readonly addonPath: string;
    /** Sticky fallback after the shared-texture renderer fails. */
    private videoSoftwareRenderer = false;
    /** Suppresses late renderer load callbacks after application shutdown. */
    private disposed = false;
    /** Coalesces simultaneous timeout and renderer recovery requests. */
    private videoRendererRecovery?: Promise<boolean>;
    /** Initialization watchdog for the current surface. */
    private videoRendererInitializationTimer?: ReturnType<typeof setTimeout>;
    /** Identifies the renderer protected by the watchdog. */
    private videoRendererInitializationWebContentsId?: number;
    /** Identifies the renderer which completed initialization. */
    private readyVideoRendererWebContentsId?: number;

    /** Creates the declared module using only granted host facilities. */
    constructor(
        /** Scoped native capabilities, never application managers. */ private readonly host: ProviderNativeContext,
    ) {
        this.addonPath = host.resolveAsset(
            'electron-mpv-video',
            'native/mpv-addon/build/Release/mpv_addon.node',
            'mpv/mpv_addon.node',
        );
        const { createMpvMain } = host.loadModule<typeof import('electron-mpv-video')>('electron-mpv-video');
        this.mpv = createMpvMain({ addonPath: this.addonPath });
    }

    /** Chromium preferences required by the selected playback renderer. */
    get rendererPreferences(): {
        /** WebGPU is disabled only after native renderer initialization fails. */
        disableBlinkFeatures?: string;
    } {
        return this.videoSoftwareRenderer
            ? {
                  /** Force the fallback renderer to use its WebGL path. */
                  disableBlinkFeatures: 'WebGPU',
              }
            : {};
    }

    /** Forgets only the destroyed renderer, leaving a replacement's watchdog intact. */
    forget(webContentsId: number): void {
        this.clearWatchdog(webContentsId);
        if (this.readyVideoRendererWebContentsId === webContentsId)
            this.readyVideoRendererWebContentsId = undefined;
    }

    /** Clears asynchronous initialization work before releasing the native service. */
    async dispose(): Promise<void> {
        this.disposed = true;
        this.clearWatchdog();
        try {
            await Promise.allSettled(
                [...this.attachments.values()].map((release) => release()),
            );
            await this.mpv.dispose();
        } finally {
            this.attachments.clear();
        }
    }

    /** Returns the video playback capabilities. */
    getCapabilities(): VideoPlaybackCapabilities {
        const nativePlatform = hasNativeVideoBackend();
        return {
            platform: this.host.platform,
            arch: this.host.arch,
            nativeBackendAvailable:
                nativePlatform && existsSync(this.addonPath),
            electronGpuAccelerationEnabled: this.host.gpuAccelerationEnabled,
            hardwareAccelerationDisabled:
                this.host.environment('MPV_HWDEC') === 'no',
            nativeRenderMode: this.videoSoftwareRenderer
                ? 'software'
                : 'shared-texture',
        };
    }

    /** Performs the recover video playback renderer operation. */
    recover(webContentsId: number): Promise<boolean> {
        if (this.disposed) return Promise.resolve(false);
        if (this.videoRendererRecovery) return this.videoRendererRecovery;
        if (this.videoSoftwareRenderer) return Promise.resolve(false);
        const video = this.host.currentViewId();
        if (
            this.host.isPictureInPicture() ||
            !video ||
            video !== webContentsId
        ) {
            return Promise.resolve(false);
        }

        this.host.logger.warn(
            'The shared-texture Video renderer did not initialize; retrying with the libmpv WebGL renderer.',
        );
        this.clearWatchdog(webContentsId);
        this.videoSoftwareRenderer = true;
        const recovery = this.host.replaceView(video).finally(() => {
            if (this.videoRendererRecovery === recovery) {
                this.videoRendererRecovery = undefined;
            }
        });
        this.videoRendererRecovery = recovery;
        return recovery;
    }

    /** Records that a Video playback renderer completed initialization. */
    markReady(webContentsId: number): void {
        const video = this.host.currentViewId();
        if (!video || video !== webContentsId) {
            return;
        }
        this.readyVideoRendererWebContentsId = webContentsId;
        this.clearWatchdog(webContentsId);
    }

    /** Attaches the vendor service only to the current host-authorized document. */
    attach(viewId: number): void {
        this.readyVideoRendererWebContentsId = undefined;
        this.attachments.set(viewId, this.host.attachService(viewId, this.mpv));
    }

    /** Releases one renderer without disturbing a replacement's attachment. */
    async detach(viewId: number): Promise<void> {
        const release = this.attachments.get(viewId);
        if (!release) return;
        this.attachments.delete(viewId);
        await release();
    }

    /** Starts a Main-process watchdog for a potentially frozen WebGPU renderer. */
    watch(video: number): void {
        const webContentsId = video;
        this.clearWatchdog();
        if (
            this.disposed ||
            this.videoSoftwareRenderer ||
            !this.getCapabilities().nativeBackendAvailable ||
            this.readyVideoRendererWebContentsId === webContentsId
        ) {
            return;
        }
        this.videoRendererInitializationWebContentsId = webContentsId;
        this.videoRendererInitializationTimer = setTimeout(() => {
            this.videoRendererInitializationTimer = undefined;
            this.videoRendererInitializationWebContentsId = undefined;
            if (
                this.host.currentViewId() !== video ||
                this.readyVideoRendererWebContentsId === webContentsId
            ) {
                return;
            }
            this.host.logger.warn(
                'The Video renderer stopped responding during shared-texture initialization; switching to the libmpv WebGL renderer.',
            );
            void this.recover(webContentsId).catch((error: unknown) => {
                this.host.logger.error(
                    'Failed to recover the Video playback renderer.',
                    error,
                );
            });
        }, VIDEO_RENDERER_INITIALIZATION_TIMEOUT_MS);
    }

    /** Clears the Main-process Video renderer initialization watchdog. */
    clearWatchdog(webContentsId?: number): void {
        if (
            webContentsId !== undefined &&
            this.videoRendererInitializationWebContentsId !== webContentsId
        ) {
            return;
        }
        if (this.videoRendererInitializationTimer !== undefined) {
            clearTimeout(this.videoRendererInitializationTimer);
            this.videoRendererInitializationTimer = undefined;
        }
        this.videoRendererInitializationWebContentsId = undefined;
    }
}
