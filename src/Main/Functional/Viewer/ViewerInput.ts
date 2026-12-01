import { WebContentsView, type Input, type WebContents } from 'electron';
import { IPC_CHANNELS, type OverlayView } from '../../../Common/IPC';
import {
    bindWindowInput,
    type WindowInputAction,
    type WindowInputSurface,
} from '../Window/WindowInput';
import type { InternalVideoPictureInPictureState } from '../Window/WindowRuntime';
import type { LoggingManager } from '../../Manager/LoggingManager';
/** Capabilities used by ViewerInput; values are resolved from their owner at dispatch time. */
export interface ViewerInputHost {
    /** Reads siteView from its owner. */
    readonly siteView: WebContentsView | undefined;
    /** Reads videoView from its owner. */
    readonly videoView: WebContentsView | undefined;
    /** Reads overlaySurface from its owner. */
    readonly overlaySurface: WebContentsView | undefined;
    /** Requests toggleOverlay from its owner. */
    readonly toggleOverlay: () => void;
    /** Requests areViewerRequestsAccepted from its owner. */
    readonly areViewerRequestsAccepted: () => boolean;
    /** Reads overlayVisible from its owner. */
    readonly overlayVisible: boolean;
    /** Reads overlayView from its owner. */
    readonly overlayView: OverlayView;
    /** Reads closeMenuOnEscape from its owner. */
    readonly closeMenuOnEscape: boolean;
    /** Reads internalVideoVisible from its owner. */
    readonly internalVideoVisible: boolean;
    /** Reads internalVideoPictureInPicture from its owner. */
    readonly internalVideoPictureInPicture:
        | InternalVideoPictureInPictureState
        | undefined;
}

/** Owns input state and lifecycle independently of application composition. */
export class ViewerInput {
    /** Feature logger. */
    private readonly logger;
    /** Connects only the capabilities used by this owner. */
    constructor(
        /** Cross-feature capabilities. */ private readonly host: ViewerInputHost,
        /** Renderer logging service. */ private readonly logging: LoggingManager,
    ) {
        this.logger = logging.getLogger('windowManager');
    }

    /** The editing web contents IDs value. */
    readonly editingWebContentsIds = new Set<number>();

    /** Page controls currently owning Tab traversal, separate from text-editing shortcuts. */
    private readonly tabNavigationStates = new Map<number, boolean>();

    /** Accepts navigation state only from the current remote site surface. */
    setTabNavigationState(webContentsId: number, active: boolean): boolean {
        if (webContentsId !== this.host.siteView?.webContents.id) return false;
        this.tabNavigationStates.set(webContentsId, active);
        return true;
    }

    /** Resolves the active Provider's route policy on every key, including SPA navigation. */
    tabNavigationPolicyResolver?: (url: string) => 'controls' | 'menu';

    /** Captures the current Provider's explicit Space action, independent of page button focus. */
    spaceActionResolver?: (url: string) => (() => Promise<boolean>) | undefined;

    /** Editors always retain traversal; player buttons may yield to the App menu. */
    private resolvePageTabNavigation(
        contents: WebContents,
    ): boolean | undefined {
        if (this.editingWebContentsIds.has(contents.id)) return true;
        if (this.tabNavigationPolicyResolver?.(contents.getURL()) === 'menu')
            return false;
        return this.tabNavigationStates.get(contents.id);
    }

    /** A host renderer may receive keys while an editor in its retained site view owns focus. */
    private isEditingSurface(
        contents: WebContents,
        surface: WindowInputSurface,
    ): boolean {
        if (surface === 'devtools') return true;
        if (this.editingWebContentsIds.has(contents.id)) return true;
        if (surface !== 'viewer') return false;
        const siteId = this.host.siteView?.webContents.id;
        return siteId !== undefined && this.editingWebContentsIds.has(siteId);
    }

    /** Callback used to handle shortcut handler. */
    shortcutHandler?: (input: Input, editing: boolean) => boolean;

    /** Sets the shortcut handler. */
    setShortcutHandler(
        handler: (input: Input, editing: boolean) => boolean,
    ): void {
        this.shortcutHandler = handler;
    }

    /** Sets the editing state. */
    setEditingState(webContentsId: number, editing: boolean): boolean {
        const viewerId = this.host.siteView?.webContents.id;
        const internalViewerId = this.host.videoView?.webContents.id;
        const overlayId = this.host.overlaySurface?.webContents.id;
        if (
            webContentsId !== viewerId &&
            webContentsId !== internalViewerId &&
            webContentsId !== overlayId
        ) {
            return false;
        }
        if (editing) {
            this.editingWebContentsIds.add(webContentsId);
        } else {
            this.editingWebContentsIds.delete(webContentsId);
        }
        return true;
    }

    /** Applies semantic actions after the input adapter has resolved key policy. */
    dispatchWindowInput(
        surface: WindowInputSurface,
        action: WindowInputAction,
    ): void {
        if (surface === 'overlay') {
            const contents = this.host.overlaySurface?.webContents;
            if (contents && !contents.isDestroyed()) {
                if (action === 'toggle-menu')
                    contents.send(IPC_CHANNELS.overlay.requestClose, 'toggle');
                else if (action === 'back')
                    contents.send(IPC_CHANNELS.overlay.requestClose);
            }
            return;
        }
        if (action === 'toggle-menu') this.host.toggleOverlay();
        else if (action === 'toggle-playback') {
            const contents = this.host.videoView?.webContents;
            if (contents && !contents.isDestroyed())
                contents.send(IPC_CHANNELS.video.playbackToggleRequested);
        }
    }

    /** Connects a surface to live state without embedding key interpretation here. */
    connectWindowInput(
        contents: WebContents,
        surface: WindowInputSurface,
    ): () => void {
        /** Clears page ownership without affecting native text editing state. */
        const clearNavigation = () =>
            this.tabNavigationStates.delete(contents.id);
        /** A new top-level document must report its own focus before owning Tab. */
        const onNavigation = (
            _event: Electron.Event,
            _url: string,
            isInPlace: boolean,
            isMainFrame: boolean,
        ) => {
            if (isMainFrame && !isInPlace) clearNavigation();
        };
        if (surface === 'site') {
            contents.on('did-start-navigation', onNavigation);
            contents.once('destroyed', clearNavigation);
        }
        let spaceAction: (() => Promise<boolean>) | undefined;
        const disposeInput = bindWindowInput(contents, {
            /** Reads the current surface and editing state for each input event. */
            getState: () => {
                const siteContents = this.host.siteView?.webContents;
                const isSiteSurface =
                    surface === 'site' || surface === 'viewer';
                spaceAction = undefined;
                if (isSiteSurface && this.spaceActionResolver) {
                    if (siteContents && !siteContents.isDestroyed()) {
                        spaceAction = this.spaceActionResolver(
                            siteContents.getURL(),
                        );
                    }
                }
                return {
                    surface,
                    active:
                        this.host.areViewerRequestsAccepted() &&
                        (surface !== 'site' ||
                            this.host.siteView?.webContents === contents),
                    sitePlaybackShortcut: Boolean(spaceAction),
                    pageTabNavigation:
                        surface === 'site'
                            ? this.resolvePageTabNavigation(contents)
                            : undefined,
                    editing: this.isEditingSurface(contents, surface),
                    overlay: this.host.overlayVisible
                        ? this.host.overlayView
                        : undefined,
                    closeMenuOnEscape: this.host.closeMenuOnEscape,
                    videoVisible: this.host.internalVideoVisible,
                    videoPictureInPicture: Boolean(
                        this.host.internalVideoPictureInPicture,
                    ),
                };
            },
            /** Routes a semantic action to its presentation owner. */
            dispatch: (action) => {
                if (action === 'toggle-site-playback') {
                    void spaceAction?.().catch((error) =>
                        this.logger.warn(
                            'Provider playback action failed.',
                            error,
                        ),
                    );
                    return;
                }
                this.dispatchWindowInput(surface, action);
            },
            /** Defers configurable shortcuts to the application shortcut resolver. */
            shortcut: (input, editing) =>
                this.shortcutHandler?.(input, editing) ?? false,
        });
        return () => {
            disposeInput();
            contents.removeListener('did-start-navigation', onNavigation);
            contents.removeListener('destroyed', clearNavigation);
            clearNavigation();
        };
    }
}
