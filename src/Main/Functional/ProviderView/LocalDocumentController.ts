import type { ProviderNativeRuntime } from '@kawaikara/site-api';
import type { ProviderViewServices } from './ProviderViewServices';
import {
    approvedNativeDeclaration,
    createNativeRuntimeContext,
    createDocumentRuntime,
    resolveNativePreload,
} from './NativeRuntimeHost';
import { PROVIDER_VIEW_CHANNELS } from '../../../Common/ProviderViewChannels';
import { isObject } from '../../../Common/Validation';
import { BrowserWindow, WebContentsView, type WebContents } from 'electron';
import path from 'node:path';
import { IPC_CHANNELS, type AppLocale } from '../../../Common/IPC';
import type { LocalViewPresentation } from '@kawaikara/site-api';
import { DetachableWindowSurface } from '../Window/DetachableWindowSurface';
import { bindAppSurfaceEvents } from '../Window/ViewerWindowEvents';
import { type WindowInputSurface } from '../Window/WindowInput';
import { normalizeVideoDimension } from '../Window/WindowOperations';
import type { LocalDocumentPictureInPictureState } from '../Window/WindowRuntime';
import {
    attachWindowSurface,
    detachWindowSurface,
} from '../Window/WindowSurfaceHost';
import type { LoggingManager } from '../../Manager/LoggingManager';

/** Capabilities used by LocalDocumentController; values are resolved from their owner at dispatch time. */
export interface LocalDocumentHost {
    /** Host-approved preload bridges for the selected local Provider. */
    readonly getViewService?: (
        providerId: string,
    ) => ProviderViewServices | undefined;
    /** Reports an unrecoverable renderer failure to the host-owned failure surface. */
    readonly reportFailure?: (error: Error) => void;
    /** Reads localDocumentPictureInPicture from its owner. */
    readonly localDocumentPictureInPicture:
        | LocalDocumentPictureInPictureState
        | undefined;
    /** Reads isPictureInPictureTransitionPending from its owner. */
    readonly isPictureInPictureTransitionPending: boolean;
    /** Reads appLocale from its owner. */
    readonly appLocale: AppLocale;
    /** Reads systemLocale from its owner. */
    readonly systemLocale: string;
    /** Requests requireViewerWindow from its owner. */
    readonly requireViewerWindow: () => BrowserWindow;
    /** Requests assertViewerRequestsAccepted from its owner. */
    readonly assertViewerRequestsAccepted: () => void;
    /** Reads localDocumentVisible from its owner. */
    localDocumentVisible: boolean;
    /** Reads disposing from its owner. */
    readonly disposing: boolean;
    /** Reads viewerWindow from its owner. */
    readonly viewerWindow: BrowserWindow | undefined;
    /** Reads overlayVisible from its owner. */
    readonly overlayVisible: boolean;
    /** Requests connectWindowInput from its owner. */
    readonly connectWindowInput: (
        contents: WebContents,
        surface: WindowInputSurface,
    ) => () => void;
    /** Reads editingWebContentsIds from its owner. */
    readonly editingWebContentsIds: Set<number>;
    /** Reads logViewer from its owner. */
    readonly logViewer: DetachableWindowSurface;
    /** Requests syncOverlayBounds from its owner. */
    readonly syncOverlayBounds: () => void;
    /** Requests requireSiteView from its owner. */
    readonly requireSiteView: () => WebContentsView;
    /** Reads siteViewAttached from its owner. */
    siteViewAttached: boolean;
    /** Requests focusUnderlyingLogViewer from its owner. */
    readonly focusUnderlyingLogViewer: () => void;
}

/** Owns video state and lifecycle independently of application composition. */
export class LocalDocumentController {
    /** Feature logger. */
    private readonly logger;
    /** Connects only the capabilities used by this owner. */
    constructor(
        /** Cross-feature capabilities. */ private readonly host: LocalDocumentHost,
        /** Renderer logging service. */ private readonly logging: LoggingManager,
    ) {
        this.logger = logging.getLogger('windowManager');
    }

    /** Native playback owns decoding and recovery independently of window state. */
    nativeRuntime: ProviderNativeRuntime = createDocumentRuntime();

    /** Host-validated local document used for view creation and caller authorization. */
    localDocument?: string;
    /** Provider that owns the retained local document. */
    localProviderId?: string;

    /** Presents an installed Provider document, replacing a different local owner safely. */
    async presentLocalDocument(
        document: string,
        providerId: string,
    ): Promise<void> {
        if (
            this.localDocument !== document ||
            this.localProviderId !== providerId
        ) {
            const old = this.localView;
            this.localDocument = undefined;
            this.localProviderId = undefined;
            this.localView = undefined;
            this.localViewLoading = undefined;
            if (old && !old.webContents.isDestroyed()) {
                await this.nativeRuntime.detach(old.webContents.id);
                detachWindowSurface(this.host.viewerWindow, old);
                old.webContents.close();
            }
            await this.nativeRuntime.dispose();
            this.nativeRuntime = createDocumentRuntime();
            const declaration = approvedNativeDeclaration(
                this.host.getViewService?.(providerId),
            );
            this.nativeRuntime = declaration
                ? declaration.create(
                      createNativeRuntimeContext(
                          declaration,
                          {
                              getView: () => this.localView,
                              isPictureInPicture: () =>
                                  Boolean(
                                      this.host.localDocumentPictureInPicture,
                                  ) ||
                                  this.host.isPictureInPictureTransitionPending,
                              replaceView: async (id) => {
                                  const view = this.localView;
                                  return view?.webContents.id === id
                                      ? this.replaceLocalView(view)
                                      : false;
                              },
                          },
                          this.logger,
                          this.host.getViewService?.(providerId)?.resourceRoot,
                      ),
                  )
                : createDocumentRuntime();
            this.localDocument = document;
            this.localProviderId = providerId;
        }
        await this.presentRetainedDocument();
    }

    /** Releases an installed owner's retained surface before its runtime is replaced or removed. */
    async retireProvider(providerId: string): Promise<void> {
        if (this.localProviderId !== providerId) return;
        const view = this.localView;
        this.localView = undefined;
        this.localViewLoading = undefined;
        this.localDocument = undefined;
        this.localProviderId = undefined;
        this.host.localDocumentVisible = false;
        try {
            if (view && !view.webContents.isDestroyed()) {
                try {
                    await this.nativeRuntime.detach(view.webContents.id);
                } finally {
                    detachWindowSurface(this.host.viewerWindow, view);
                    if (!view.webContents.isDestroyed())
                        view.webContents.close();
                }
            }
        } finally {
            try {
                await this.nativeRuntime.dispose();
            } finally {
                this.nativeRuntime = createDocumentRuntime();
            }
        }
    }

    /** The retained internal Video renderer. */
    localView?: WebContentsView;

    /** The in-flight Video renderer load. */
    localViewLoading?: Promise<WebContentsView>;

    /** The internal video presentation value. */
    localDocumentPresentation: LocalViewPresentation = {
        /** Whether the ready option is enabled. */
        ready: false,
        width: 0,
        height: 0,
    };

    /** Returns the video playback capabilities. */
    getNativeCapabilities(): unknown {
        return this.nativeRuntime.getCapabilities();
    }

    /** Performs the recover video playback renderer operation. */
    recoverNativeRenderer(webContentsId: number): Promise<boolean> {
        return this.nativeRuntime.recover(webContentsId);
    }

    /** Records that a Video playback renderer completed initialization. */
    notifyNativeRendererReady(webContentsId: number): void {
        return this.nativeRuntime.markReady(webContentsId);
    }

    /** Warms the persistent Windows Video surface before its first activation. */
    async prepareLocalView(): Promise<void> {
        if (!this.localDocument) return;
        if (this.host.disposing) return;
        const video = await this.ensureLocalView();
        if (this.host.disposing || this.host.localDocumentVisible) return;
        if (video.webContents.isDestroyed() || this.localView !== video) return;
        // Keep the renderer inactive until the Video Provider is selected.
        this.setLocalDocumentSiteVisibility(video, false);
    }

    /** Recreates the Video view with the software renderer. */
    async replaceLocalView(video: WebContentsView): Promise<boolean> {
        this.localDocumentPresentation = { ready: false, width: 0, height: 0 };
        video.setVisible(false);
        await this.nativeRuntime.detach(video.webContents.id);
        if (this.localView === video) this.localView = undefined;
        detachWindowSurface(this.host.viewerWindow, video);
        video.webContents.close();

        if (!this.host.localDocumentVisible || this.host.disposing)
            return false;
        const replacement = await this.ensureLocalView();
        this.syncLocalViewBounds();
        this.setLocalDocumentSiteVisibility(replacement, true);
        replacement.webContents.focus();
        return true;
    }

    /** Sets the internal video presentation. */
    setLocalDocumentPresentation(
        webContentsId: number,
        value: unknown,
    ): boolean {
        const video = this.getActiveLocalView();
        if (!video || video.webContents.id !== webContentsId) return false;
        if (!isObject(value)) return false;
        const candidate = value;
        const width = normalizeVideoDimension(candidate.width);
        const height = normalizeVideoDimension(candidate.height);
        this.localDocumentPresentation = {
            ready: candidate.ready === true,
            width,
            height,
        };
        return true;
    }

    /** Routes physical browser commands to folders, never to video.html history. */
    navigateLocalDocument(direction: 'back' | 'forward'): void {
        const video = this.localView;
        if (
            !this.host.localDocumentVisible ||
            this.host.localDocumentPictureInPicture ||
            this.host.overlayVisible
        )
            return;
        if (!video || video.webContents.isDestroyed()) return;
        video.webContents.send(
            PROVIDER_VIEW_CHANNELS.event,
            'navigationRequested',
            direction,
        );
    }

    /** Sizes the retained Video renderer in its current native host. */
    syncLocalViewBounds(): void {
        const video = this.localView;
        if (!video || video.webContents.isDestroyed()) return;
        const host =
            this.host.localDocumentPictureInPicture?.window ??
            this.host.viewerWindow;
        if (!host || host.isDestroyed()) return;
        const [width, height] = host.getContentSize();
        video.setBounds({ x: 0, y: 0, width, height });
    }

    /** Creates one persistent Video renderer without creating a native window. */
    ensureLocalView(): Promise<WebContentsView> {
        const document = this.localDocument;
        if (!document)
            return Promise.reject(
                new Error('No local Provider document is selected.'),
            );
        const existing = this.localView;
        if (existing && !existing.webContents.isDestroyed())
            return Promise.resolve(existing);
        if (this.localViewLoading) return this.localViewLoading;

        const viewer = this.host.requireViewerWindow();
        const declaration = approvedNativeDeclaration(
            this.host.getViewService?.(this.localProviderId ?? ''),
        );
        const preload = resolveNativePreload(
            declaration,
            this.host.getViewService?.(this.localProviderId ?? '')
                ?.resourceRoot,
        );
        const nativePlayback = Boolean(declaration);
        const video = new WebContentsView({
            webPreferences: {
                preload: path.resolve(
                    __dirname,
                    preload
                        ? '../preload/native-provider.js'
                        : '../preload/provider.js',
                ),
                additionalArguments: preload
                    ? ['--kawaikara-native-preload=' + JSON.stringify(preload)]
                    : [],
                contextIsolation: true,
                nodeIntegration: false,
                backgroundThrottling: false,
                ...(nativePlayback
                    ? this.nativeRuntime.rendererPreferences
                    : {}),
                // Only a granted native module may run its dependency preload.
                sandbox: !nativePlayback,
            },
        });
        video.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
        video.webContents.on('will-navigate', (event) =>
            event.preventDefault(),
        );
        video.webContents.on('will-frame-navigate', (event) =>
            event.preventDefault(),
        );
        video.setBackgroundColor('#050506');
        video.setVisible(false);
        attachWindowSurface(viewer, video);
        this.localView = video;
        this.syncLocalViewBounds();
        this.logging.attachRenderer(video.webContents, 'rendererVideo');
        if (nativePlayback) this.nativeRuntime.attach(video.webContents.id);
        const webContentsId = video.webContents.id;
        video.webContents.on('render-process-gone', (_event, details) => {
            if (this.host.disposing || this.localView !== video) return;
            video.setVisible(false);
            this.localDocumentPresentation = {
                ready: false,
                width: 0,
                height: 0,
            };
            this.localView = undefined;
            this.nativeRuntime.forget(webContentsId);
            detachWindowSurface(this.host.viewerWindow, video);
            void this.nativeRuntime
                .detach(video.webContents.id)
                .finally(() => {
                    if (!video.webContents.isDestroyed())
                        video.webContents.close();
                })
                .catch((error: unknown) =>
                    this.logger.warn('Video renderer cleanup failed.', error),
                );
            if (this.host.localDocumentVisible)
                this.host.reportFailure?.(
                    new Error(
                        'The Provider renderer stopped (' +
                            details.reason +
                            ').',
                    ),
                );
        });

        this.host.connectWindowInput(video.webContents, 'local');
        bindAppSurfaceEvents(video.webContents, {
            loading: () =>
                this.host.editingWebContentsIds.delete(webContentsId),
            destroyed: () => {
                this.nativeRuntime.forget(webContentsId);
                this.host.editingWebContentsIds.delete(webContentsId);
                if (this.localView === video) {
                    this.localView = undefined;
                    this.host.localDocumentVisible = false;
                    this.localDocumentPresentation = {
                        ready: false,
                        width: 0,
                        height: 0,
                    };
                }
            },
        });

        const loading = video.webContents
            .loadFile(document)
            .then(() => {
                if (
                    this.host.disposing ||
                    this.localView !== video ||
                    video.webContents.isDestroyed()
                )
                    throw new Error('Video initialization was superseded.');
                if (nativePlayback)
                    this.nativeRuntime.watch(video.webContents.id);
                return video;
            })
            .catch(async (error: unknown) => {
                if (!video.webContents.isDestroyed()) {
                    await this.nativeRuntime
                        .detach(video.webContents.id)
                        .catch(() => undefined);
                    detachWindowSurface(viewer, video);
                    video.webContents.close();
                }
                if (this.localView === video) this.localView = undefined;
                throw error;
            })
            .finally(() => {
                if (this.localViewLoading === loading)
                    this.localViewLoading = undefined;
            });
        this.localViewLoading = loading;
        return loading;
    }

    /** Sends a Provider-defined event to its retained document, never another local owner. */
    emit(providerId: string, name: string, ...args: unknown[]): boolean {
        const view = this.localView;
        if (
            this.localProviderId !== providerId ||
            !view ||
            view.webContents.isDestroyed()
        )
            return false;
        view.webContents.send(PROVIDER_VIEW_CHANNELS.event, name, ...args);
        return true;
    }

    /** Reads an active surface id only for the matching Provider owner. */
    activeViewId(providerId: string): number | undefined {
        return this.localProviderId === providerId
            ? this.getActiveLocalView()?.webContents.id
            : undefined;
    }

    /** A renderer may publish state only while the retained Video surface is active and alive. */
    private getActiveLocalView(): WebContentsView | undefined {
        if (!this.host.localDocumentVisible) return undefined;
        const video = this.localView;
        if (!video || video.webContents.isDestroyed()) return undefined;
        return video;
    }

    /** Returns the retained Video view. */
    requireLocalView(): WebContentsView {
        const video = this.localView;
        if (!video || video.webContents.isDestroyed()) {
            throw new Error('The Video view has not been created.');
        }
        return video;
    }

    /** Gives keyboard focus back to the persistent internal Video child. */
    focusLocalDocumentView(): void {
        const video = this.localView;
        if (
            !this.host.localDocumentVisible ||
            this.host.overlayVisible ||
            this.host.logViewer.isEmbedded()
        )
            return;
        if (!video || video.webContents.isDestroyed() || !video.getVisible())
            return;
        video.webContents.focus();
    }

    /** Shows the retained Video renderer within the Viewer window. */
    setLocalDocumentSiteVisibility(
        video: WebContentsView,
        visible: boolean,
    ): void {
        video.webContents.send(
            PROVIDER_VIEW_CHANNELS.event,
            'visibilityChanged',
            visible,
        );
        video.setVisible(visible);
        if (visible) {
            attachWindowSurface(this.host.viewerWindow, video);
            this.syncLocalViewBounds();
            this.host.syncOverlayBounds();
        }
    }

    /** Presents the retained video renderer, consuming only an explicit pending request. */
    async presentRetainedDocument(): Promise<void> {
        const viewer = this.host.requireViewerWindow();
        if (this.host.siteViewAttached) {
            detachWindowSurface(viewer, this.host.requireSiteView());
            this.host.siteViewAttached = false;
        }
        this.host.localDocumentVisible = true;
        this.localDocumentPresentation = {
            ready: false,
            width: 0,
            height: 0,
        };
        const existingVideo = Boolean(
            this.localView && !this.localView.webContents.isDestroyed(),
        );
        this.host
            .getViewService?.(this.localProviderId ?? '')
            ?.onPresent?.(existingVideo);
        const video = await this.ensureLocalView();
        if (this.host.disposing || !this.host.localDocumentVisible) return;
        this.syncLocalViewBounds();
        this.setLocalDocumentSiteVisibility(video, true);
        if (this.host.overlayVisible) this.host.syncOverlayBounds();
        if (!this.host.logViewer.focusEmbedded())
            this.host.focusUnderlyingLogViewer();
    }
    /** Rebuilds playback resources after a failed installer launch. */
    async recoverLocalViewAfterFailedUpdate(): Promise<void> {
        if (this.host.disposing) return;
        const existing = this.localView;
        if (existing && !existing.webContents.isDestroyed()) {
            // Detach can fail after removing its ownership listener. Recreate
            // that surface as well instead of leaving its renderer bound to a disposed native service.
            await this.nativeRuntime
                .detach(existing.webContents.id)
                .catch((reason: unknown) => {
                    this.logger.warn(
                        'Could not detach the failed update Video surface.',
                        reason,
                    );
                });
            this.localView = undefined;
            detachWindowSurface(this.host.viewerWindow, existing);
            existing.webContents.close();
        }
        if (this.host.localDocumentVisible) {
            // The new renderer reads its Provider-owned state through the scoped broker;
            // do not enqueue an older local file over the user's current HLS source.
            const video = await this.ensureLocalView();
            this.syncLocalViewBounds();
            this.setLocalDocumentSiteVisibility(video, true);
            if (this.host.overlayVisible) this.host.syncOverlayBounds();
        } else {
            await this.prepareLocalView();
        }
    }
    /** Releases the renderer before native teardown, retaining the current open request for recovery. */
    async releaseLocalViewForUpdate(): Promise<void> {
        const video = this.localView;
        if (video && !video.webContents.isDestroyed()) {
            await this.nativeRuntime.detach(video.webContents.id);
            this.localView = undefined;
            // Unlink first so the destroyed handler does not clear Provider visibility;
            // recovery needs to know which surface the user was interacting with.
            detachWindowSurface(this.host.viewerWindow, video);
            video.webContents.close();
            this.localDocumentPresentation = {
                ready: false,
                width: 0,
                height: 0,
            };
        }
    }
    /** Cancels renderer initialization without changing the selected content. */
    stopNativeInitialization(): void {
        this.nativeRuntime.clearWatchdog();
    }
    /** Releases native playback even when detaching the retained renderer fails. */
    async disposeNativeRuntime(): Promise<void> {
        try {
            await this.releaseLocalViewForUpdate();
        } finally {
            await this.nativeRuntime.dispose();
        }
    }
}
