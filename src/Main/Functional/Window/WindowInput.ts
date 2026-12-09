import {
    hasNativeKeyboardModifiers,
    isPlainSpaceInput,
    isInitialKeyDown,
} from '../../../Common/KeyboardInput';
import type { OverlayView } from '../../../Common/IPC';
import { ownEventConnections } from './EventConnections';
import type { Input, WebContents } from 'electron';
import { handleNativeEditingShortcut } from './WindowOperations';

/** Window actions interpreted before configurable application shortcuts. */
export type WindowInputAction =
    | 'back'
    | 'toggle-menu'
    | 'toggle-site-playback';
/** Input ownership determines which built-in actions are available. */
export type WindowInputSurface =
    | 'overlay'
    | 'viewer'
    | 'local'
    | 'site'
    | 'devtools';
/** Live window state used to interpret a key without retaining stale UI state. */
export interface WindowInputState {
    /** Surface receiving this input. */
    surface: WindowInputSurface;
    /** Whether this surface currently accepts application input. */
    active: boolean;
    /** Whether focus is inside an editor. */
    editing: boolean;
    /** Whether a remote page control owns Tab traversal; absent on app-owned surfaces. */
    pageTabNavigation?: boolean;
    /** Whether the active Provider claims Space for playback on the current URL. */
    sitePlaybackShortcut?: boolean;
    /** Visible application overlay, if any. */
    overlay?: OverlayView;
    /** Whether Escape may dismiss the menu. */
    closeMenuOnEscape: boolean;
    /** Whether the internal Video provider is active. */
    localDocumentVisible: boolean;
    /** Whether Video is in a host without a menu. */
    localDocumentPictureInPicture: boolean;
}
/** Input disposition, including events deliberately left to the renderer. */
export type WindowInputIntent =
    | WindowInputAction
    | 'consume'
    | 'renderer'
    | 'shortcut';

/** Resolves built-in key policy independently of Electron event registration. */
export function resolveWindowInput(
    input: Input,
    state: WindowInputState,
): WindowInputIntent {
    if (!state.active || state.surface === 'devtools') return 'renderer';
    const down = isInitialKeyDown(input);
    const plain = !hasNativeKeyboardModifiers(input);
    const key = input.key.toLowerCase();
    const isSitePlaybackSurface =
        state.surface === 'site' || state.surface === 'viewer' || state.surface === 'local';
    if (isSitePlaybackSurface && state.sitePlaybackShortcut && !state.overlay) {
        if (!state.editing && isPlainSpaceInput(input)) {
            return down ? 'toggle-site-playback' : 'consume';
        }
    }
    if (state.surface === 'site' && state.pageTabNavigation) {
        if (isPageTabKey(input)) return 'renderer';
        if (down && plain && key === 'escape') return 'renderer';
    }
    switch (state.surface) {
        case 'overlay':
            return resolveOverlayInput(input, state);
        case 'viewer':
        case 'local':
            return resolveLocalDocumentInput(input, state);
        default:
            return 'shortcut';
    }
}

const DIALOG_OVERLAYS: ReadonlySet<OverlayView | undefined> = new Set([
    'preference',
    'update',
    'external-app',
    'external-app-permission',
]);

function resolveOverlayInput(
    input: Input,
    state: WindowInputState,
): WindowInputIntent {
    if (!isInitialKeyDown(input))
        return state.editing ? 'renderer' : 'shortcut';
    const key = input.key.toLowerCase();
    const plain = !hasNativeKeyboardModifiers(input);
    if (DIALOG_OVERLAYS.has(state.overlay)) {
        if (key === 'tab' && state.overlay === 'preference') return 'consume';
        if (!plain) return 'renderer';
        if (key === 'escape') return 'back';
        return key === 'backspace' && !state.editing ? 'back' : 'renderer';
    }
    if (plain && state.overlay === 'menu') {
        if (key === 'tab') return 'toggle-menu';
        if (key === 'escape' && state.closeMenuOnEscape && !state.editing)
            return 'back';
    }
    return state.editing ? 'renderer' : 'shortcut';
}

function resolveLocalDocumentInput(
    input: Input,
    state: WindowInputState,
): WindowInputIntent {
    if (
        !state.localDocumentVisible ||
        !isInitialKeyDown(input) ||
        hasNativeKeyboardModifiers(input)
    )
        return 'shortcut';
    if (input.key.toLowerCase() === 'tab') {
        if (state.editing) return 'renderer';
        return state.localDocumentPictureInPicture ? 'consume' : 'toggle-menu';
    }
    return 'shortcut';
}

/** Converts native browser buttons into directory navigation intent. */
export function resolveBrowserNavigation(
    command: string,
): 'back' | 'forward' | undefined {
    if (command === 'browser-backward') return 'back';
    if (command === 'browser-forward') return 'forward';
    return undefined;
}

/** Supplies state and actions without exposing ViewerRuntime to the adapter. */
export interface WindowInputBindings {
    /** Reads state for each event, including editor focus changes. */
    getState(): WindowInputState;
    /** Applies an interpreted window action. */
    dispatch(action: WindowInputAction): void;
    /** Delegates configurable keys to ShortcutManager's existing handler. */
    shortcut(input: Input, editing: boolean): boolean;
}

/** Binds native editing, built-in actions, and configurable shortcuts in priority order. */
export function bindWindowInput(
    contents: WebContents,
    bindings: WindowInputBindings,
): () => void {
    return ownEventConnections(contents, 'destroyed', () => {
        // Release immediately in Main: the next key may arrive before the preload IPC report.
        let pageNavigationReleased = false;
        contents.on('before-mouse-event', (_event, input) => {
            if (input.type === 'mouseDown') pageNavigationReleased = false;
        });
        contents.on(
            'did-start-navigation',
            (_event, _url, isInPlace, isMainFrame) => {
                if (isMainFrame && !isInPlace) pageNavigationReleased = false;
            },
        );
        contents.on('before-input-event', (event, input) => {
            if (event.defaultPrevented) return;
            const state = { ...bindings.getState() };
            if (!state.active) return;
            if (state.surface === 'site') {
                const navigation = resolvePageNavigationInput(input, state);
                if (navigation === 'release') {
                    pageNavigationReleased = true;
                    return; // The page must also receive Escape to close its own dialog.
                }
                if (navigation === 'reset') pageNavigationReleased = false;
                if (pageNavigationReleased) state.pageTabNavigation = false;
            }
            if (handleNativeEditingShortcut(contents, input, state.editing)) {
                event.preventDefault();
                return;
            }
            const intent = resolveWindowInput(input, state);
            if (intent === 'renderer') return;
            if (intent === 'shortcut') {
                if (
                    bindings.shortcut(
                        input,
                        state.surface === 'site' && isPageTabKey(input)
                            ? (state.pageTabNavigation ?? state.editing)
                            : state.editing,
                    )
                )
                    event.preventDefault();
                return;
            }
            event.preventDefault();
            if (intent !== 'consume') bindings.dispatch(intent);
        });
    });
}

/** Tab and Shift+Tab traverse page controls; Ctrl/Alt/Meta combinations keep their own bindings. */
function isPageTabKey(input: Input): boolean {
    return (
        input.key.toLowerCase() === 'tab' &&
        !input.control &&
        !input.meta &&
        !input.alt
    );
}

function resolvePageNavigationInput(
    input: Input,
    state: WindowInputState,
): 'release' | 'reset' | 'retain' {
    if (input.type !== 'keyDown' || input.isComposing) return 'retain';
    const key = input.key.toLowerCase();
    if (key !== 'tab' && key !== 'escape') return 'reset';
    if (
        key !== 'escape' ||
        hasNativeKeyboardModifiers(input) ||
        input.isAutoRepeat
    )
        return 'retain';
    return state.pageTabNavigation || state.editing ? 'release' : 'retain';
}
