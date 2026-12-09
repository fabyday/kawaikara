import type { IpcMainEvent, IpcMainInvokeEvent, WebContents } from 'electron';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/**
 * Checks a renderer against a surface currently owned by the host.
 * @param event - Electron-provided caller identity, never an identity in the payload.
 * @param contents - Current live surface; retired or replaced surfaces are rejected.
 * @param document - Optional exact local document required for privileged app views.
 * @returns Whether the live main frame belongs to the specified host surface.
 */
export function isSurfaceIpcSender(
    event: IpcMainEvent | IpcMainInvokeEvent,
    contents: WebContents | undefined,
    document?: string,
): boolean {
    if (!contents || contents.isDestroyed() || event.sender !== contents)
        return false;
    const frame = event.senderFrame;
    if (!frame || frame !== contents.mainFrame) return false;
    if (!document) return true;
    try {
        return (
            path.resolve(fileURLToPath(frame.url)) === path.resolve(document)
        );
    } catch {
        return false;
    }
}
