import type { BrowserWindow, WebContents } from 'electron';

/**
 * Routes an already active PiP host's input to its retained media view.
 * @param window Native PiP host; activation remains under user/platform control.
 * @param contents Retained site or local-video content attached beneath this host.
 * @param isCurrent Whether this PiP session still owns the view.
 * @returns Idempotent disposer, also called when either owner is destroyed.
 * @remarks Repairs focus after native activation settles, including activation of the
 * host's otherwise empty WebContents. Never calls window.focus/show or activates the app.
 * Deferred work rechecks visibility, native focus, session ownership and view attachment.
 */
export function bindPictureInPictureContentFocus(
    window: BrowserWindow,
    contents: WebContents,
    isCurrent: () => boolean,
): () => void {
    const hostContents = window.webContents;
    let disposed = false;
    let pending: ReturnType<typeof setImmediate> | undefined;

    /** Requires both native activation and current ownership before touching renderer focus. */
    const canRestoreContentFocus = (): boolean => {
        if (
            disposed ||
            window.isDestroyed() ||
            contents.isDestroyed() ||
            !isCurrent()
        )
            return false;
        if (!window.isVisible() || !window.isFocused()) return false;
        return window.contentView.children.some(
            (view) => 'webContents' in view && view.webContents === contents,
        );
    };
    /** Cancels a pending repair when activation or ownership has ended. */
    const cancel = () => {
        if (pending !== undefined) clearImmediate(pending);
        pending = undefined;
    };
    /** Coalesces native/renderer focus events until Electron finishes its own focus routing. */
    const schedule = () => {
        if (disposed || pending !== undefined) return;
        pending = setImmediate(() => {
            pending = undefined;
            if (canRestoreContentFocus()) contents.focus();
        });
    };
    /** Releases exactly the listeners and deferred work owned by this session. */
    const dispose = () => {
        if (disposed) return;
        disposed = true;
        cancel();
        window.off('focus', schedule);
        window.off('show', schedule);
        window.off('blur', cancel);
        window.off('closed', dispose);
        hostContents.off('focus', schedule);
        contents.off('blur', schedule);
        contents.off('dom-ready', schedule);
        contents.off('destroyed', dispose);
    };
    window.on('focus', schedule);
    window.on('show', schedule);
    window.on('blur', cancel);
    window.once('closed', dispose);
    hostContents.on('focus', schedule);
    contents.on('blur', schedule);
    contents.on('dom-ready', schedule);
    contents.once('destroyed', dispose);
    schedule();
    return dispose;
}
