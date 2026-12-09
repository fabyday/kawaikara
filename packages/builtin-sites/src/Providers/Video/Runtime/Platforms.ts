/** Whether this Provider ships an mpv backend for the current runtime. */
export function hasNativeVideoBackend(): boolean {
    return (
        (process.platform === 'darwin' && process.arch === 'arm64') ||
        (process.platform === 'win32' && process.arch === 'x64')
    );
}

/** Warms the retained Windows playback surface before its first activation. */
export function shouldPrewarmVideoSurface(): boolean {
    return process.platform === 'win32';
}
